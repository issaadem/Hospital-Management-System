import { Body, ConflictException, Controller, Get, Module, NotFoundException, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min, MinLength } from 'class-validator';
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
    const batches = await this.prisma.stockBatch.findMany({ where: { ...scopeBranch(user), quantity: { gt: 0 } }, orderBy: { expiry: 'asc' } });
    const done = await this.prisma.dispense.findMany({ select: { prescriptionItemId: true } });
    const pending = await this.prisma.prescriptionItem.findMany({
      where: { id: { notIn: done.map((d) => d.prescriptionItemId) }, visit: scopeBranch(user) },
      orderBy: { createdAt: 'desc' }, take: 100,
      include: { visit: { select: { branchId: true, patient: { select: { fullName: true, mrn: true } } } } },
    });
    return { batches, pending };
  }

  @Post('receive')
  async receive(@CurrentUser() user: AuthUser, @Body() dto: ReceiveDto) {
    const branchId = targetBranch(user, dto.branchId);
    const batch = await this.prisma.stockBatch.create({ data: { ...dto, branchId, drugName: dto.drugName.trim() } });
    await this.audit.log({ userId: user.id, branchId, action: 'STOCK_RECEIVED', entity: 'StockBatch', entityId: batch.id, ip: null });
    return batch;
  }

  // Takes from the batch that expires first. Expired stock is never used.
  @Post('dispense')
  async dispense(@CurrentUser() user: AuthUser, @Body() dto: DispenseDto) {
    const rx = await this.prisma.prescriptionItem.findFirst({ where: { id: dto.prescriptionItemId, visit: scopeBranch(user) }, include: { visit: true } });
    if (!rx) throw new NotFoundException('Prescription not found.');
    await this.prisma.$transaction(async (tx) => {
      await tx.dispense.create({ data: { prescriptionItemId: rx.id, drugName: dto.drugName, quantity: dto.quantity } });
      const batches = await tx.stockBatch.findMany({
        where: { branchId: rx.visit.branchId, drugName: dto.drugName, quantity: { gt: 0 }, expiry: { gt: addisDateOf(new Date()) } },
        orderBy: { expiry: 'asc' },
      });
      let left = dto.quantity;
      for (const b of batches) {
        const take = Math.min(left, b.quantity);
        if (!take) break;
        const res = await tx.stockBatch.updateMany({ where: { id: b.id, quantity: { gte: take } }, data: { quantity: { decrement: take } } });
        if (res.count) left -= take;
      }
      if (left > 0) throw new ConflictException('Not enough unexpired stock.');
    });
    await this.audit.log({ userId: user.id, branchId: rx.visit.branchId, action: 'PRESCRIPTION_DISPENSED', entity: 'PrescriptionItem', entityId: rx.id, ip: null });
    return { ok: true };
  }
}

@Module({ controllers: [PharmacyController] })
export class PharmacyModule {}
