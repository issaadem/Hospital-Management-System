import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Prisma, Role, SurgeryStatus } from '@prisma/client';
import { IsArray, IsEnum, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { ADMINS, BILLING, CLINICAL } from '../common/role-groups';

class CreateSurgeryDto {
  @IsUUID() patientId!: string;
  @IsString() @MinLength(1) @MaxLength(60) theatreRoom!: string;
  @IsString() @MinLength(2) @MaxLength(160) procedureName!: string;
  @IsString() @MinLength(2) @MaxLength(120) surgeonName!: string;
  @IsOptional() @IsString() @MaxLength(120) anesthetistName?: string;
  @IsOptional() @IsString() @MaxLength(500) teamNotes?: string;
  @IsISO8601() scheduledAt!: string;
}

class UpdateSurgeryDto {
  @IsOptional() @IsEnum(SurgeryStatus) status?: SurgeryStatus;
  @IsOptional() @IsArray() @IsString({ each: true }) preOpChecklist?: string[];
  @IsOptional() @IsString() @MaxLength(120) anesthesiaType?: string;
  @IsOptional() @IsString() @MaxLength(2000) anesthesiaNotes?: string;
  @IsOptional() @IsString() @MaxLength(4000) operativeNotes?: string;
  @IsOptional() @IsString() @MaxLength(1000) consumables?: string;
}

class BillDto {
  @IsOptional() @IsUUID() serviceItemId?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
}

@Controller('ot')
class OtController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly invoices: InvoicesService,
  ) {}

  @Roles(...CLINICAL, Role.ACCOUNTANT)
  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const surgeries = await this.prisma.surgery.findMany({
      where: scopeBranch(user),
      orderBy: [{ scheduledAt: 'desc' }],
      take: 100,
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, bloodGroup: true, allergies: true } } },
    });
    const invoiceIds = surgeries.map((s) => s.invoiceId).filter((v): v is string => !!v);
    const invMap = new Map(
      (invoiceIds.length
        ? await this.prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, number: true, status: true, total: true } })
        : []
      ).map((i) => [i.id, i]),
    );
    const active = surgeries
      .filter((s) => s.status !== 'COMPLETED' && s.status !== 'CANCELLED')
      .map((s) => ({ ...s, invoice: s.invoiceId ? invMap.get(s.invoiceId) ?? null : null }));
    const history = surgeries
      .filter((s) => s.status === 'COMPLETED' || s.status === 'CANCELLED')
      .map((s) => ({ ...s, invoice: s.invoiceId ? invMap.get(s.invoiceId) ?? null : null }));
    return { active, history };
  }

  @Roles(...ADMINS, Role.DOCTOR)
  @Post()
  async schedule(@CurrentUser() user: AuthUser, @Body() dto: CreateSurgeryDto) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, isActive: true, ...scopeBranch(user) } });
    if (!patient) throw new NotFoundException('Patient not found.');
    const created = await this.prisma.surgery.create({
      data: {
        branchId: patient.branchId,
        patientId: patient.id,
        theatreRoom: dto.theatreRoom.trim(),
        procedureName: dto.procedureName.trim(),
        surgeonName: dto.surgeonName.trim(),
        anesthetistName: dto.anesthetistName?.trim() || null,
        teamNotes: dto.teamNotes?.trim() || null,
        scheduledAt: new Date(dto.scheduledAt),
        createdById: user.id,
      },
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true } } },
    });
    await this.audit.log({ userId: user.id, branchId: patient.branchId, action: 'SURGERY_SCHEDULED', entity: 'Surgery', entityId: created.id, ip: null, metadata: { procedure: created.procedureName, room: created.theatreRoom } });
    return created;
  }

  @Roles(...CLINICAL)
  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSurgeryDto) {
    const existing = await this.prisma.surgery.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Surgery record not found.');
    if (existing.status === 'CANCELLED') throw new ConflictException('Cancelled surgeries cannot be modified.');
    if (dto.status && (dto.status === 'COMPLETED' || dto.status === 'CANCELLED') && user.role === Role.NURSE) {
      throw new BadRequestException('Only a doctor or admin can complete or cancel a surgery.');
    }

    const data: Prisma.SurgeryUpdateInput = {};
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'COMPLETED' && !existing.completedAt) data.completedAt = new Date();
    }
    if (dto.preOpChecklist !== undefined) data.preOpChecklist = dto.preOpChecklist.map((s) => s.trim()).filter(Boolean);
    if (dto.anesthesiaType !== undefined) data.anesthesiaType = dto.anesthesiaType.trim() || null;
    if (dto.anesthesiaNotes !== undefined) data.anesthesiaNotes = dto.anesthesiaNotes.trim() || null;
    if (dto.operativeNotes !== undefined) data.operativeNotes = dto.operativeNotes.trim() || null;
    if (dto.consumables !== undefined) data.consumables = dto.consumables.trim() || null;

    const updated = await this.prisma.surgery.update({ where: { id }, data });
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: 'SURGERY_UPDATED', entity: 'Surgery', entityId: id, ip: null, metadata: { status: updated.status } });
    return updated;
  }

  @Roles(...BILLING)
  @Post(':id/bill')
  async bill(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BillDto) {
    const s = await this.prisma.surgery.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!s) throw new NotFoundException('Surgery not found.');
    if (s.status === 'CANCELLED') throw new ConflictException('Cannot bill a cancelled surgery.');
    if (s.invoiceId) {
      const existing = await this.prisma.invoice.findUnique({ where: { id: s.invoiceId }, select: { status: true, number: true } });
      if (existing && existing.status !== 'VOID') throw new ConflictException(`This surgery is already billed on ${existing.number}.`);
    }

    let lines: { serviceItemId?: string; description?: string; quantity: number; unitPrice?: number }[];
    if (dto.serviceItemId) {
      lines = [{ serviceItemId: dto.serviceItemId, quantity: 1 }];
    } else if (dto.amount && dto.amount > 0) {
      if (user.role === Role.RECEPTIONIST) throw new BadRequestException('Select a listed service item to bill.');
      lines = [{ description: `OT procedure: ${s.procedureName}`, quantity: 1, unitPrice: dto.amount }];
    } else {
      throw new BadRequestException('Select a service item or enter a surgery fee.');
    }

    const invoice = await this.invoices.create(
      user,
      { patientId: s.patientId, lines, notes: `Operating Theatre (${s.theatreRoom}): ${s.procedureName}` },
      null,
      true,
    );
    await this.prisma.surgery.update({ where: { id }, data: { invoiceId: invoice.id } });
    await this.audit.log({ userId: user.id, branchId: s.branchId, action: 'SURGERY_BILLED', entity: 'Surgery', entityId: id, ip: null, metadata: { invoiceNumber: invoice.number } });
    return { invoiceId: invoice.id, number: invoice.number, total: invoice.total.toString() };
  }
}

@Module({ imports: [BillingModule], controllers: [OtController] })
export class OtModule {}
