import { BadRequestException, Controller, Get, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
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
    return this.prisma.serviceItem.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  @Roles(...CLINICAL)
  @Get('history/:patientId')
  async history(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    const visits = await this.prisma.visit.findMany({
      where: { patientId, ...scopeBranch(user) }, orderBy: { createdAt: 'desc' }, take: 50,
      include: { prescriptions: true, labOrders: true, patient: { select: { fullName: true, mrn: true } }, branch: { select: { name: true } } },
    });
    await this.audit.log({ userId: user.id, branchId: user.branchId, action: 'HISTORY_VIEWED', entity: 'Patient', entityId: patientId, ip: null });
    return visits;
  }

  @Roles(...BILLING)
  @Get('receipts/:patientId')
  receipts(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.prisma.invoice.findMany({
      where: { patientId, ...scopeBranch(user) }, orderBy: { createdAt: 'desc' }, take: 50,
      include: { lines: true, patient: { select: { fullName: true, mrn: true } }, branch: { select: { name: true } } },
    });
  }

  // Bills the ordered tests that match a price list item and are not on an active invoice yet.
  @Roles(...BILLING)
  @Post('bill-lab/:patientId')
  async billLab(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    const visits = await this.prisma.visit.findMany({
      where: { patientId, ...scopeBranch(user) },
      include: { labOrders: true, invoices: { where: { status: { not: 'VOID' } }, include: { lines: true } } },
    });
    const items = await this.prisma.serviceItem.findMany({ where: { isActive: true } });
    let count = 0;
    for (const v of visits) {
      const billed = v.invoices.flatMap((i) => i.lines.map((l) => l.serviceItemId));
      const lines = v.labOrders.flatMap((o) => {
        const item = items.find((s) => s.name === o.testName);
        if (!item) return [];
        const at = billed.indexOf(item.id);
        if (at >= 0) { billed.splice(at, 1); return []; }
        return [{ serviceItemId: item.id, quantity: 1 }];
      });
      if (!lines.length) continue;
      await this.invoices.create(user, { patientId, visitId: v.id, lines }, null);
      count += lines.length;
    }
    if (!count) throw new BadRequestException('No unbilled lab tests with a listed price.');
    return { count };
  }
}

@Module({ controllers: [RecordsController], providers: [InvoicesService] })
export class RecordsModule {}
