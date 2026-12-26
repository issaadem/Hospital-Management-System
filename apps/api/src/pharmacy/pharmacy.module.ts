import { Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { addisDateOf } from '../common/addis-time';
import { ADMINS } from '../common/role-groups';

class ReceiveDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsString() @MinLength(2) drugName!: string;
  @IsString() @MinLength(1) batchNo!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) expiry!: string;
  @IsInt() @Min(1) @Max(1000000) quantity!: number;
  @IsInt() @Min(0) reorderLevel!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) unitPrice?: number;
}
class UpdateBatchDto {
  @IsOptional() @IsInt() @Min(0) reorderLevel?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) unitPrice?: number;
}
class DispenseDto {
  @IsUUID() prescriptionItemId!: string;
  @IsString() @MinLength(2) drugName!: string;
  @IsInt() @Min(1) @Max(10000) quantity!: number;
}

@Roles(...ADMINS, Role.PHARMACIST)
@Controller('pharmacy')
class PharmacyController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  async overview(@CurrentUser() user: AuthUser) {
    const scope = scopeBranch(user);
    const batches = await this.prisma.stockBatch.findMany({ where: { ...scope, quantity: { gt: 0 } }, orderBy: { expiry: 'asc' } });
    const done = await this.prisma.dispense.findMany({
      where: user.role === Role.SUPER_ADMIN ? {} : { OR: [{ branchId: user.branchId }, { branchId: null }] },
      select: { prescriptionItemId: true },
    });
    const pending = await this.prisma.prescriptionItem.findMany({
      where: { id: { notIn: done.map((d) => d.prescriptionItemId) }, visit: scope },
      orderBy: { createdAt: 'desc' }, take: 100,
      include: { visit: { select: { branchId: true, patient: { select: { fullName: true, fullNameAm: true, mrn: true } } } } },
    });
    const recentRaw = await this.prisma.dispense.findMany({
      where: user.role === Role.SUPER_ADMIN ? {} : { OR: [{ branchId: user.branchId }, { branchId: null }] },
      orderBy: { createdAt: 'desc' }, take: 50,
    });
    const rxMap = new Map(
      (await this.prisma.prescriptionItem.findMany({
        where: { id: { in: recentRaw.map((d) => d.prescriptionItemId) }, visit: scope },
        select: { id: true, visit: { select: { patient: { select: { fullName: true, fullNameAm: true, mrn: true } } } } },
      })).map((r) => [r.id, r.visit.patient]),
    );
    const invIds = recentRaw.map((d) => d.invoiceId).filter((v): v is string => !!v);
    const invMap = new Map(
      (invIds.length ? await this.prisma.invoice.findMany({ where: { id: { in: invIds } }, select: { id: true, number: true, status: true } }) : []).map((i) => [i.id, i]),
    );
    const dispensed = recentRaw
      .filter((d) => rxMap.has(d.prescriptionItemId))
      .map((d) => ({
        ...d,
        patient: rxMap.get(d.prescriptionItemId)!,
        invoice: d.invoiceId ? invMap.get(d.invoiceId) ?? null : null,
      }));
    return { batches, pending, dispensed };
  }

  @Post('receive')
  async receive(@CurrentUser() user: AuthUser, @Body() dto: ReceiveDto) {
    const branchId = targetBranch(user, dto.branchId);
    const batch = await this.prisma.stockBatch.create({
      data: {
        branchId,
        drugName: dto.drugName.trim(),
        batchNo: dto.batchNo.trim(),
        expiry: dto.expiry,
        quantity: dto.quantity,
        reorderLevel: dto.reorderLevel,
        unitPrice: new Prisma.Decimal(dto.unitPrice ?? 0),
      },
    });
    await this.audit.log({ userId: user.id, branchId, action: 'STOCK_RECEIVED', entity: 'StockBatch', entityId: batch.id, ip: null, metadata: { drugName: batch.drugName, quantity: batch.quantity, unitPrice: batch.unitPrice.toString() } });
    return batch;
  }

  @Patch('batches/:id')
  async updateBatch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBatchDto) {
    const existing = await this.prisma.stockBatch.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Stock batch not found.');
    const data: Prisma.StockBatchUpdateInput = {};
    if (dto.reorderLevel !== undefined) data.reorderLevel = dto.reorderLevel;
    if (dto.unitPrice !== undefined) data.unitPrice = new Prisma.Decimal(dto.unitPrice);
    const updated = await this.prisma.stockBatch.update({ where: { id }, data });
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: 'STOCK_BATCH_UPDATED', entity: 'StockBatch', entityId: id, ip: null });
    return updated;
  }

  // Takes from the batch that expires first (FEFO). Expired stock is never used.
  // Captures weighted-average unit price so billing can invoice the exact dispensed amount.
  @Post('dispense')
  async dispense(@CurrentUser() user: AuthUser, @Body() dto: DispenseDto) {
    const rx = await this.prisma.prescriptionItem.findFirst({ where: { id: dto.prescriptionItemId, visit: scopeBranch(user) }, include: { visit: true } });
    if (!rx) throw new NotFoundException('Prescription not found.');
    const matchName = dto.drugName.trim();
    const dispensed = await this.prisma.$transaction(async (tx) => {
      const exists = await tx.dispense.findUnique({ where: { prescriptionItemId: rx.id } });
      if (exists) throw new ConflictException('This prescription was already dispensed.');
      const batches = await tx.stockBatch.findMany({
        where: {
          branchId: rx.visit.branchId,
          drugName: { equals: matchName, mode: 'insensitive' },
          quantity: { gt: 0 },
          expiry: { gt: addisDateOf(new Date()) },
        },
        orderBy: { expiry: 'asc' },
      });
      let left = dto.quantity;
      let costSum = new Prisma.Decimal(0);
      let takenTotal = 0;
      for (const b of batches) {
        const take = Math.min(left, b.quantity);
        if (!take) break;
        const res = await tx.stockBatch.updateMany({ where: { id: b.id, quantity: { gte: take } }, data: { quantity: { decrement: take } } });
        if (res.count) {
          left -= take;
          takenTotal += take;
          costSum = costSum.plus(b.unitPrice.mul(take));
        }
      }
      if (left > 0) throw new ConflictException('Not enough unexpired stock.');
      const unitPrice = takenTotal > 0 ? costSum.div(takenTotal).toDecimalPlaces(2) : new Prisma.Decimal(0);
      return tx.dispense.create({
        data: {
          prescriptionItemId: rx.id,
          branchId: rx.visit.branchId,
          drugName: batches[0]?.drugName ?? matchName,
          quantity: dto.quantity,
          unitPrice,
        },
      });
    });
    await this.audit.log({ userId: user.id, branchId: rx.visit.branchId, action: 'PRESCRIPTION_DISPENSED', entity: 'PrescriptionItem', entityId: rx.id, ip: null, metadata: { drugName: dispensed.drugName, quantity: dispensed.quantity, unitPrice: dispensed.unitPrice.toString() } });
    return dispensed;
  }
}

@Module({ controllers: [PharmacyController] })
export class PharmacyModule {}
