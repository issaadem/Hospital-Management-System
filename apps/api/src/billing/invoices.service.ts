import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, Prisma, Role } from '@prisma/client';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { CreateInvoiceDto, PayDto } from './dto/billing.dto';

const LIST_SELECT = {
  id: true, number: true, status: true, total: true, paidAmount: true, createdAt: true, branchId: true,
  patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true } },
} satisfies Prisma.InvoiceSelect;

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async list(actor: AuthUser, status?: string, patientId?: string, limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '50', 10) || 50, 1), 200);
    const where: Prisma.InvoiceWhereInput = { ...scopeBranch(actor) };
    if (status && (Object.values(InvoiceStatus) as string[]).includes(status)) where.status = status as InvoiceStatus;
    if (patientId) {
      if (!isUUID(patientId)) throw new BadRequestException('patientId is not valid.');
      where.patientId = patientId;
    }
    return this.prisma.invoice.findMany({ where, orderBy: { createdAt: 'desc' }, take, select: LIST_SELECT });
  }

  async get(actor: AuthUser, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, ...scopeBranch(actor) },
      include: { lines: true, payments: { orderBy: { createdAt: 'asc' } }, patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true } } },
    });
    if (!invoice) throw new NotFoundException();
    return invoice;
  }

  async create(actor: AuthUser, dto: CreateInvoiceDto, ip: string | null, trustedPricing = false) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, ...scopeBranch(actor) } });
    if (!patient) throw new NotFoundException('Patient not found.');
    if (dto.visitId && !(await this.prisma.visit.findFirst({ where: { id: dto.visitId, patientId: patient.id } }))) {
      throw new BadRequestException('That visit does not belong to this patient.');
    }
    // Receptionists may only bill catalogue services at the listed price, with no discount.
    const privileged = trustedPricing || actor.role !== Role.RECEPTIONIST;
    if (!privileged && (dto.discount ?? 0) > 0) throw new ForbiddenException('Only an accountant or admin can give a discount.');

    const ids = dto.lines.map((l) => l.serviceItemId).filter((v): v is string => !!v);
    const items = await this.prisma.serviceItem.findMany({ where: { id: { in: ids }, isActive: true } });
    const byId = new Map(items.map((i) => [i.id, i]));
    let subtotal = new Prisma.Decimal(0);
    const lines = dto.lines.map((l) => {
      let description: string;
      let unit: Prisma.Decimal;
      if (l.serviceItemId) {
        const item = byId.get(l.serviceItemId);
        if (!item) throw new BadRequestException('Unknown service.');
        description = l.description?.trim() || item.name;
        unit = item.price;
      } else {
        if (!privileged) throw new ForbiddenException('Only an accountant or admin can add custom lines.');
        if (!l.description?.trim() || l.unitPrice === undefined) throw new BadRequestException('Custom lines need a description and a price.');
        description = l.description.trim();
        unit = new Prisma.Decimal(l.unitPrice);
      }
      const lineTotal = unit.mul(l.quantity);
      subtotal = subtotal.plus(lineTotal);
      return { serviceItemId: l.serviceItemId ?? null, description, quantity: l.quantity, unitPrice: unit, lineTotal };
    });
    const discount = new Prisma.Decimal(dto.discount ?? 0);
    if (discount.gt(subtotal)) throw new BadRequestException('The discount is more than the subtotal.');
    const total = subtotal.minus(discount);

    const invoice = await this.prisma.$transaction(async (tx) => {
      const b = await tx.branch.update({ where: { id: patient.branchId }, data: { invoiceSeq: { increment: 1 } }, select: { code: true, invoiceSeq: true } });
      return tx.invoice.create({
        data: {
          number: `INV-${b.code}-${b.invoiceSeq}`, branchId: patient.branchId, patientId: patient.id, visitId: dto.visitId ?? null,
          subtotal, discount, total, status: total.isZero() ? InvoiceStatus.PAID : InvoiceStatus.ISSUED,
          notes: dto.notes?.trim() || null, createdById: actor.id, lines: { create: lines },
        },
        include: { lines: true },
      });
    });
    await this.audit.log({ userId: actor.id, branchId: patient.branchId, action: 'INVOICE_CREATED', entity: 'Invoice', entityId: invoice.id, ip, metadata: { number: invoice.number, total: invoice.total.toString() } });
    return invoice;
  }

  async pay(actor: AuthUser, id: string, dto: PayDto, ip: string | null) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findFirst({ where: { id, ...scopeBranch(actor) } });
      if (!inv) throw new NotFoundException();
      if (inv.status === InvoiceStatus.VOID || inv.status === InvoiceStatus.PAID) throw new ConflictException('This invoice cannot take more payments.');
      const amount = new Prisma.Decimal(dto.amount);
      if (amount.gt(inv.total.minus(inv.paidAmount))) throw new BadRequestException('The amount is more than the balance.');
      await tx.payment.create({ data: { invoiceId: inv.id, amount, method: dto.method, reference: dto.reference?.trim() || null, receivedById: actor.id } });
      const paid = inv.paidAmount.plus(amount);
      return tx.invoice.update({
        where: { id: inv.id },
        data: { paidAmount: paid, status: paid.gte(inv.total) ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID },
        include: { lines: true, payments: true },
      });
    });
    await this.audit.log({ userId: actor.id, branchId: updated.branchId, action: 'PAYMENT_RECEIVED', entity: 'Invoice', entityId: id, ip, metadata: { number: updated.number, amount: dto.amount, method: dto.method } });
    return updated;
  }

  async voidInvoice(actor: AuthUser, id: string, ip: string | null) {
    const inv = await this.prisma.invoice.findFirst({ where: { id, ...scopeBranch(actor) } });
    if (!inv) throw new NotFoundException();
    if (inv.status === InvoiceStatus.VOID) throw new ConflictException('This invoice is already void.');
    if (!inv.paidAmount.isZero()) throw new BadRequestException('An invoice with payments cannot be voided.');
    const updated = await this.prisma.invoice.update({ where: { id }, data: { status: InvoiceStatus.VOID } });
    await this.audit.log({ userId: actor.id, branchId: inv.branchId, action: 'INVOICE_VOIDED', entity: 'Invoice', entityId: id, ip, metadata: { number: inv.number } });
    return updated;
  }
}