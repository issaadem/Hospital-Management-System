import { BadRequestException, Controller, Get, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { BILLING, CLINICAL, STAFF } from '../common/role-groups';

@Controller('records')
class RecordsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly invoices: InvoicesService) {}

  @Roles(...STAFF)
  @Get('tests')
  tests() {
    return this.prisma.serviceItem.findMany({ where: { isActive: true }, select: { id: true, name: true, category: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  }

  @Roles(...CLINICAL)
  @Get('history/:patientId')
  async history(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    const visits = await this.prisma.visit.findMany({
      where: { patientId, ...scopeBranch(user) }, orderBy: { createdAt: 'desc' }, take: 50,
      include: {
        prescriptions: true,
        labOrders: true,
        doctor: { select: { specialty: true, user: { select: { fullName: true, fullNameAm: true } } } },
        patient: { select: { fullName: true, fullNameAm: true, mrn: true } },
        branch: { select: { name: true, nameAm: true } },
      },
    });
    const rxIds = visits.flatMap((v) => v.prescriptions.map((p) => p.id));
    const dispensed = rxIds.length
      ? await this.prisma.dispense.findMany({ where: { prescriptionItemId: { in: rxIds } }, select: { prescriptionItemId: true, quantity: true, unitPrice: true, invoiceId: true } })
      : [];
    const dispMap = new Map(dispensed.map((d) => [d.prescriptionItemId, d]));
    await this.audit.log({ userId: user.id, branchId: user.branchId, action: 'HISTORY_VIEWED', entity: 'Patient', entityId: patientId, ip: null });
    return visits.map((v) => ({
      ...v,
      prescriptions: v.prescriptions.map((p) => ({ ...p, dispensed: dispMap.get(p.id) ?? null })),
    }));
  }

  @Roles(...CLINICAL)
  @Get('emergency/:patientId')
  emergency(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.prisma.emergencyCase.findMany({
      where: { patientId, ...scopeBranch(user) }, orderBy: { arrivedAt: 'desc' }, take: 50,
      select: { id: true, arrivedAt: true, closedAt: true, triageLevel: true, status: true, chiefComplaint: true, vitals: true, disposition: true },
    });
  }

  @Roles(...BILLING)
  @Get('receipts/:patientId')
  receipts(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.prisma.invoice.findMany({
      where: { patientId, ...scopeBranch(user) }, orderBy: { createdAt: 'desc' }, take: 50,
      include: { lines: true, payments: true, patient: { select: { fullName: true, fullNameAm: true, mrn: true } }, branch: { select: { name: true, nameAm: true } } },
    });
  }

  // Bills the ordered tests that match a price list item (case-insensitive) and are not on an active invoice yet.
  @Roles(...BILLING)
  @Post('bill-lab/:patientId')
  async billLab(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    const visits = await this.prisma.visit.findMany({
      where: { patientId, ...scopeBranch(user) },
      include: { labOrders: true, invoices: { where: { status: { not: 'VOID' } }, include: { lines: true } } },
    });
    const items = await this.prisma.serviceItem.findMany({ where: { isActive: true } });
    const byName = new Map(items.map((s) => [s.name.trim().toLowerCase(), s]));
    let count = 0;
    const invoiceNumbers: string[] = [];
    for (const v of visits) {
      const billed = v.invoices.flatMap((i) => i.lines.map((l) => l.serviceItemId));
      const lines = v.labOrders.flatMap((o) => {
        const item = byName.get(o.testName.trim().toLowerCase());
        if (!item) return [];
        const at = billed.indexOf(item.id);
        if (at >= 0) { billed.splice(at, 1); return []; }
        return [{ serviceItemId: item.id, quantity: 1 }];
      });
      if (!lines.length) continue;
      const inv = await this.invoices.create(user, { patientId, visitId: v.id, lines }, null);
      invoiceNumbers.push(inv.number);
      count += lines.length;
    }
    if (!count) throw new BadRequestException('No unbilled lab tests with a listed price.');
    return { count, invoiceNumbers };
  }

  // Bills all unbilled dispensed prescriptions for a patient using the unit price recorded at dispensing
  // (or falling back to a matching active service price list item).
  @Roles(...BILLING)
  @Post('bill-meds/:patientId')
  async billMeds(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    const visits = await this.prisma.visit.findMany({
      where: { patientId, ...scopeBranch(user) },
      include: { prescriptions: { select: { id: true } } },
    });
    const rxIds = visits.flatMap((v) => v.prescriptions.map((p) => p.id));
    if (!rxIds.length) throw new BadRequestException('No unbilled dispensed medicines with a price.');
    const dispenses = await this.prisma.dispense.findMany({ where: { prescriptionItemId: { in: rxIds } } });
    const activeInvoiceIds = dispenses.map((d) => d.invoiceId).filter((v): v is string => !!v);
    const voidIds = new Set(
      (activeInvoiceIds.length
        ? await this.prisma.invoice.findMany({ where: { id: { in: activeInvoiceIds }, status: 'VOID' }, select: { id: true } })
        : []
      ).map((i) => i.id),
    );
    const unbilled = dispenses.filter((d) => !d.invoiceId || voidIds.has(d.invoiceId));
    if (!unbilled.length) throw new BadRequestException('No unbilled dispensed medicines.');

    const items = await this.prisma.serviceItem.findMany({ where: { isActive: true } });
    const byName = new Map(items.map((s) => [s.name.trim().toLowerCase(), s]));
    const priced: { dispenseId: string; description: string; quantity: number; unitPrice: number; serviceItemId?: string }[] = [];
    for (const d of unbilled) {
      const recordedPrice = Number(d.unitPrice);
      const matched = byName.get(d.drugName.trim().toLowerCase());
      if (recordedPrice > 0) {
        priced.push({ dispenseId: d.id, description: `Medicine: ${d.drugName}`, quantity: d.quantity, unitPrice: recordedPrice });
      } else if (matched) {
        priced.push({ dispenseId: d.id, description: `Medicine: ${d.drugName}`, quantity: d.quantity, unitPrice: Number(matched.price), serviceItemId: matched.id });
      }
    }
    if (!priced.length) throw new BadRequestException('No unbilled dispensed medicines have a price set. Set a unit price on stock batches or add the medicine to the price list.');

    const inv = await this.invoices.create(
      user,
      {
        patientId,
        lines: priced.map((p) => (p.serviceItemId ? { serviceItemId: p.serviceItemId, description: p.description, quantity: p.quantity } : { description: p.description, quantity: p.quantity, unitPrice: p.unitPrice })),
        notes: 'Pharmacy dispensed medicines',
      },
      null,
      true,
    );
    await this.prisma.dispense.updateMany({ where: { id: { in: priced.map((p) => p.dispenseId) } }, data: { invoiceId: inv.id } });
    return { count: priced.length, invoiceNumbers: [inv.number], total: new Prisma.Decimal(inv.total).toString() };
  }
}

@Module({ imports: [BillingModule], controllers: [RecordsController] })
export class RecordsModule {}
