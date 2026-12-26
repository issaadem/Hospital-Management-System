import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { ADMINS, BILLING, CLINICAL } from '../common/role-groups';

class BedDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsString() @MinLength(1) ward!: string;
  @IsString() @MinLength(1) code!: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) dailyRate?: number;
}
class UpdateBedDto {
  @IsOptional() @IsString() @MinLength(1) ward?: string;
  @IsOptional() @IsString() @MinLength(1) code?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) dailyRate?: number;
}
class AdmitDto {
  @IsUUID() patientId!: string;
  @IsUUID() bedId!: string;
  @IsString() @MinLength(3) reason!: string;
}
class TransferDto {
  @IsUUID() bedId!: string;
}
class NoteDto {
  @IsString() @MinLength(2) @MaxLength(2000) text!: string;
}
class DischargeDto {
  @IsOptional() @IsString() @MaxLength(2000) dischargeNote?: string;
}
class BillStayDto {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) dailyRate?: number;
}

const taken = (e: unknown): never => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Already in use: the bed is occupied, the patient is admitted, or the bed exists.');
  throw e;
};

const stayDays = (admittedAt: Date, dischargedAt: Date | null) =>
  Math.max(1, Math.ceil(((dischargedAt ?? new Date()).getTime() - admittedAt.getTime()) / 86_400_000));

@Controller('inpatient')
class InpatientController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly invoices: InvoicesService) {}

  private log(user: AuthUser, branchId: string, action: string, entityId: string, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({ userId: user.id, branchId, action, entity: 'Admission', entityId, ip: null, metadata });
  }

  private async bed(user: AuthUser, id: string) {
    const bed = await this.prisma.bed.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!bed) throw new NotFoundException('Bed not found.');
    return bed;
  }

  private async active(user: AuthUser, id: string) {
    const admission = await this.prisma.admission.findFirst({ where: { id, dischargedAt: null, ...scopeBranch(user) } });
    if (!admission) throw new NotFoundException('Active admission not found.');
    return admission;
  }

  @Roles(...CLINICAL, Role.ACCOUNTANT)
  @Get()
  async board(@CurrentUser() user: AuthUser) {
    const scope = scopeBranch(user);
    const [beds, activeRows, pastRows] = await Promise.all([
      this.prisma.bed.findMany({ where: scope, orderBy: [{ ward: 'asc' }, { code: 'asc' }] }),
      this.prisma.admission.findMany({ where: { dischargedAt: null, ...scope }, orderBy: { admittedAt: 'desc' } }),
      this.prisma.admission.findMany({ where: { dischargedAt: { not: null }, ...scope }, orderBy: { dischargedAt: 'desc' }, take: 50 }),
    ]);
    const allRows = [...activeRows, ...pastRows];
    const patientIds = [...new Set(allRows.map((a) => a.patientId))];
    const invoiceIds = allRows.map((a) => a.invoiceId).filter((v): v is string => !!v);
    const [patients, invoices] = await Promise.all([
      patientIds.length ? this.prisma.patient.findMany({ where: { id: { in: patientIds } }, select: { id: true, fullName: true, fullNameAm: true, mrn: true } }) : [],
      invoiceIds.length ? this.prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, number: true, status: true, total: true } }) : [],
    ]);
    const bedMap = new Map(beds.map((b) => [b.id, b]));
    const patientMap = new Map(patients.map((p) => [p.id, p]));
    const invoiceMap = new Map(invoices.map((i) => [i.id, i]));
    const enrich = (a: typeof activeRows[number]) => {
      const b = bedMap.get(a.bedId);
      const days = stayDays(a.admittedAt, a.dischargedAt);
      const rate = Number(b?.dailyRate ?? 0);
      return {
        ...a,
        days,
        estimatedCharge: days * rate,
        bed: b ? { id: b.id, ward: b.ward, code: b.code, dailyRate: b.dailyRate } : null,
        patient: patientMap.get(a.patientId) ?? null,
        invoice: a.invoiceId ? invoiceMap.get(a.invoiceId) ?? null : null,
      };
    };
    return { beds, admissions: activeRows.map(enrich), pastAdmissions: pastRows.map(enrich) };
  }

  @Roles(...ADMINS)
  @Post('beds')
  addBed(@CurrentUser() user: AuthUser, @Body() dto: BedDto) {
    return this.prisma.bed
      .create({
        data: {
          branchId: targetBranch(user, dto.branchId),
          ward: dto.ward.trim(),
          code: dto.code.trim(),
          dailyRate: new Prisma.Decimal(dto.dailyRate ?? 0),
        },
      })
      .catch(taken);
  }

  @Roles(...ADMINS)
  @Patch('beds/:id')
  async updateBed(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBedDto) {
    await this.bed(user, id);
    const data: Prisma.BedUpdateInput = {};
    if (dto.ward !== undefined) data.ward = dto.ward.trim();
    if (dto.code !== undefined) data.code = dto.code.trim();
    if (dto.dailyRate !== undefined) data.dailyRate = new Prisma.Decimal(dto.dailyRate);
    return this.prisma.bed.update({ where: { id }, data }).catch(taken);
  }

  @Roles(...CLINICAL)
  @Post('admit')
  async admit(@CurrentUser() user: AuthUser, @Body() dto: AdmitDto) {
    const bed = await this.bed(user, dto.bedId);
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, branchId: bed.branchId, isActive: true } });
    if (!patient) throw new NotFoundException('Patient not found in this branch.');
    const admission = await this.prisma.admission
      .create({ data: { branchId: bed.branchId, patientId: patient.id, bedId: bed.id, reason: dto.reason.trim(), activeBed: bed.id, activePatient: patient.id } })
      .catch(taken);
    await this.log(user, bed.branchId, 'PATIENT_ADMITTED', admission.id);
    return admission;
  }

  @Roles(...CLINICAL)
  @Post(':id/transfer')
  async transfer(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferDto) {
    const admission = await this.active(user, id);
    const bed = await this.bed(user, dto.bedId);
    if (bed.branchId !== admission.branchId) throw new ConflictException('That bed is in another branch.');
    await this.prisma.admission.update({ where: { id }, data: { bedId: bed.id, activeBed: bed.id } }).catch(taken);
    await this.log(user, bed.branchId, 'PATIENT_TRANSFERRED', id);
    return { ok: true };
  }

  @Roles(...CLINICAL)
  @Post(':id/note')
  async note(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    const admission = await this.active(user, id);
    const safeAuthor = user.fullName.replaceAll('|', '/');
    const safeText = dto.text.trim().replaceAll('|', '/');
    await this.prisma.admission.update({ where: { id }, data: { notes: { push: `${new Date().toISOString()}|${safeAuthor}|${safeText}` } } });
    await this.log(user, admission.branchId, 'NURSING_NOTE_ADDED', id);
    return { ok: true };
  }

  @Roles(...ADMINS, Role.DOCTOR)
  @Post(':id/discharge')
  async discharge(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DischargeDto) {
    const admission = await this.active(user, id);
    await this.prisma.admission.update({
      where: { id },
      data: {
        dischargedAt: new Date(),
        dischargeNote: dto.dischargeNote?.trim() || null,
        activeBed: null,
        activePatient: null,
      },
    });
    await this.log(user, admission.branchId, 'PATIENT_DISCHARGED', id);
    return { ok: true };
  }

  @Roles(...BILLING)
  @Post(':id/bill')
  async billStay(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BillStayDto) {
    const admission = await this.prisma.admission.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!admission) throw new NotFoundException('Admission not found.');
    if (admission.invoiceId) {
      const existing = await this.prisma.invoice.findUnique({ where: { id: admission.invoiceId }, select: { status: true, number: true } });
      if (existing && existing.status !== 'VOID') throw new ConflictException(`This admission is already billed on ${existing.number}.`);
    }
    const bed = await this.prisma.bed.findUnique({ where: { id: admission.bedId } });
    const rate = user.role !== Role.RECEPTIONIST && dto.dailyRate !== undefined ? dto.dailyRate : Number(bed?.dailyRate ?? 0);
    if (rate <= 0) throw new BadRequestException('Set a daily bed rate on the bed or ask an admin/accountant to enter a rate to bill.');
    const days = stayDays(admission.admittedAt, admission.dischargedAt);
    const label = bed ? `Inpatient bed: ${bed.ward} - ${bed.code}` : 'Inpatient bed stay';
    const invoice = await this.invoices.create(
      user,
      {
        patientId: admission.patientId,
        lines: [{ description: `${label} (${days} ${days === 1 ? 'day' : 'days'})`, quantity: days, unitPrice: rate }],
        notes: admission.dischargedAt ? `Admission ${admission.admittedAt.toISOString().slice(0, 10)} to ${admission.dischargedAt.toISOString().slice(0, 10)}` : `Admission from ${admission.admittedAt.toISOString().slice(0, 10)}`,
      },
      null,
      true,
    );
    await this.prisma.admission.update({ where: { id }, data: { invoiceId: invoice.id } });
    await this.log(user, admission.branchId, 'ADMISSION_BILLED', id, { invoiceNumber: invoice.number, days, rate });
    return { invoiceId: invoice.id, number: invoice.number, days, total: invoice.total.toString() };
  }
}

@Module({ imports: [BillingModule], controllers: [InpatientController] })
export class InpatientModule {}
