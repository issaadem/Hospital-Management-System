import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ArrivalMode, EmergencyStatus, Gender, Prisma, Role, TriageLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { normalizePhone } from '../common/phone';
import { isValidDate, todayAddis } from '../common/addis-time';
import { ADMINS, BILLING, CLINICAL } from '../common/role-groups';

class QuickPatientDto {
  @IsString() @MinLength(2) @MaxLength(120) fullName!: string;
  @IsOptional() @IsString() @MaxLength(120) fullNameAm?: string;
  @IsEnum(Gender) gender!: Gender;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) dateOfBirth!: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
}

class CreateEmergencyDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() patientId?: string;
  @IsOptional() @ValidateNested() @Type(() => QuickPatientDto) quickPatient?: QuickPatientDto;
  @IsEnum(TriageLevel) triageLevel!: TriageLevel;
  @IsOptional() @IsEnum(ArrivalMode) arrivalMode?: ArrivalMode;
  @IsString() @MinLength(2) @MaxLength(500) chiefComplaint!: string;
  @IsOptional() @IsString() @MaxLength(300) vitals?: string;
}

class UpdateEmergencyStatusDto {
  @IsOptional() @IsEnum(EmergencyStatus) status?: EmergencyStatus;
  @IsOptional() @IsEnum(TriageLevel) triageLevel?: TriageLevel;
  @IsOptional() @IsString() @MaxLength(300) vitals?: string;
  @IsOptional() @IsString() @MaxLength(1000) disposition?: string;
}

class NoteDto {
  @IsString() @MinLength(2) @MaxLength(2000) text!: string;
}

class BillEmergencyDto {
  @IsOptional() @IsUUID() serviceItemId?: string;
  @IsOptional() @IsString() @MaxLength(200) description?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
}

const CLOSED: EmergencyStatus[] = [EmergencyStatus.ADMITTED, EmergencyStatus.TRANSFERRED, EmergencyStatus.DISCHARGED];
const PRIORITY_RANK: Record<TriageLevel, number> = { RED: 0, YELLOW: 1, GREEN: 2 };

@Controller('emergency')
class EmergencyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly invoices: InvoicesService,
  ) {}

  @Roles(...CLINICAL, Role.RECEPTIONIST, Role.ACCOUNTANT)
  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const scope = scopeBranch(user);
    const [activeRows, historyRows] = await Promise.all([
      this.prisma.emergencyCase.findMany({
        where: { ...scope, status: { notIn: CLOSED } },
        orderBy: { arrivedAt: 'asc' },
        include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, phone: true, bloodGroup: true, allergies: true } } },
      }),
      this.prisma.emergencyCase.findMany({
        where: { ...scope, status: { in: CLOSED } },
        orderBy: { closedAt: 'desc' },
        take: 50,
        include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, phone: true, bloodGroup: true, allergies: true } } },
      }),
    ]);

    const invoiceIds = [...activeRows, ...historyRows].map((r) => r.invoiceId).filter((v): v is string => !!v);
    const invoiceMap = new Map(
      (invoiceIds.length
        ? await this.prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, number: true, status: true, total: true } })
        : []
      ).map((i) => [i.id, i]),
    );

    const active = activeRows
      .sort((a, b) => PRIORITY_RANK[a.triageLevel] - PRIORITY_RANK[b.triageLevel] || a.arrivedAt.getTime() - b.arrivedAt.getTime())
      .map((c) => ({ ...c, invoice: c.invoiceId ? invoiceMap.get(c.invoiceId) ?? null : null }));
    const history = historyRows.map((c) => ({ ...c, invoice: c.invoiceId ? invoiceMap.get(c.invoiceId) ?? null : null }));

    const counts = {
      RED: active.filter((c) => c.triageLevel === 'RED').length,
      YELLOW: active.filter((c) => c.triageLevel === 'YELLOW').length,
      GREEN: active.filter((c) => c.triageLevel === 'GREEN').length,
      waiting: active.filter((c) => c.status === 'WAITING').length,
      inTreatment: active.filter((c) => c.status === 'IN_TREATMENT').length,
    };

    return { active, history, counts };
  }

  @Roles(...CLINICAL, Role.RECEPTIONIST)
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateEmergencyDto) {
    let patientId: string;
    let branchId: string;

    if (dto.patientId) {
      const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, isActive: true, ...scopeBranch(user) } });
      if (!patient) throw new NotFoundException('Patient not found.');
      patientId = patient.id;
      branchId = patient.branchId;
    } else if (dto.quickPatient) {
      branchId = targetBranch(user, dto.branchId);
      const qp = dto.quickPatient;
      if (!isValidDate(qp.dateOfBirth) || qp.dateOfBirth > todayAddis() || qp.dateOfBirth < '1900-01-01') {
        throw new BadRequestException('Date of birth is not valid.');
      }
      const phone = normalizePhone(qp.phone);
      const createdPatient = await this.prisma.$transaction(async (tx) => {
        const b = await tx.branch.update({ where: { id: branchId }, data: { patientSeq: { increment: 1 } }, select: { code: true, patientSeq: true } });
        return tx.patient.create({
          data: {
            mrn: `${b.code}-${b.patientSeq}`,
            branchId,
            fullName: qp.fullName.trim(),
            fullNameAm: qp.fullNameAm?.trim() || null,
            gender: qp.gender,
            dateOfBirth: new Date(qp.dateOfBirth),
            phone,
            createdById: user.id,
          },
        });
      });
      patientId = createdPatient.id;
      await this.audit.log({ userId: user.id, branchId, action: 'PATIENT_CREATED', entity: 'Patient', entityId: patientId, ip: null, metadata: { mrn: createdPatient.mrn, source: 'EMERGENCY' } });
    } else {
      throw new BadRequestException('Select an existing patient or provide quick registration details.');
    }

    const created = await this.prisma.emergencyCase.create({
      data: {
        branchId,
        patientId,
        triageLevel: dto.triageLevel,
        arrivalMode: dto.arrivalMode ?? ArrivalMode.WALK_IN,
        chiefComplaint: dto.chiefComplaint.trim(),
        vitals: dto.vitals?.trim() || null,
        createdById: user.id,
      },
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true } } },
    });
    await this.audit.log({ userId: user.id, branchId, action: 'EMERGENCY_CASE_CREATED', entity: 'EmergencyCase', entityId: created.id, ip: null, metadata: { triageLevel: created.triageLevel, arrivalMode: created.arrivalMode } });
    return created;
  }

  @Roles(...CLINICAL)
  @Patch(':id/status')
  async updateStatus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEmergencyStatusDto) {
    const existing = await this.prisma.emergencyCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Emergency case not found.');
    if (CLOSED.includes(existing.status)) throw new ConflictException('This emergency case is already closed.');

    if (dto.status && CLOSED.includes(dto.status) && user.role === Role.NURSE) {
      throw new BadRequestException('Only a doctor or admin can close, admit, transfer, or discharge an ER case.');
    }

    const data: Prisma.EmergencyCaseUpdateInput = {};
    if (dto.triageLevel !== undefined) data.triageLevel = dto.triageLevel;
    if (dto.vitals !== undefined) data.vitals = dto.vitals.trim() || null;
    if (dto.disposition !== undefined) data.disposition = dto.disposition.trim() || null;
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === EmergencyStatus.IN_TREATMENT && !existing.seenAt) data.seenAt = new Date();
      if (CLOSED.includes(dto.status)) data.closedAt = new Date();
    }

    const updated = await this.prisma.emergencyCase.update({ where: { id }, data });
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: 'EMERGENCY_STATUS_UPDATED', entity: 'EmergencyCase', entityId: id, ip: null, metadata: { status: updated.status, triageLevel: updated.triageLevel } });
    return updated;
  }

  @Roles(...CLINICAL)
  @Post(':id/note')
  async addNote(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    const existing = await this.prisma.emergencyCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Emergency case not found.');
    const safeAuthor = user.fullName.replaceAll('|', '/');
    const safeText = dto.text.trim().replaceAll('|', '/');
    await this.prisma.emergencyCase.update({
      where: { id },
      data: { notes: { push: `${new Date().toISOString()}|${safeAuthor}|${safeText}` } },
    });
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: 'EMERGENCY_NOTE_ADDED', entity: 'EmergencyCase', entityId: id, ip: null });
    return { ok: true };
  }

  // Treat-first, pay-later emergency billing.
  @Roles(...BILLING)
  @Post(':id/bill')
  async bill(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BillEmergencyDto) {
    const c = await this.prisma.emergencyCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!c) throw new NotFoundException('Emergency case not found.');
    if (c.invoiceId) {
      const existing = await this.prisma.invoice.findUnique({ where: { id: c.invoiceId }, select: { status: true, number: true } });
      if (existing && existing.status !== 'VOID') throw new ConflictException(`This emergency case is already billed on ${existing.number}.`);
    }

    let lines: { serviceItemId?: string; description?: string; quantity: number; unitPrice?: number }[];
    if (dto.serviceItemId) {
      lines = [{ serviceItemId: dto.serviceItemId, quantity: 1 }];
    } else if (dto.amount && dto.amount > 0) {
      if (user.role === Role.RECEPTIONIST) throw new BadRequestException('Select a listed service item to bill.');
      lines = [{ description: dto.description?.trim() || `Emergency care (${c.triageLevel})`, quantity: 1, unitPrice: dto.amount }];
    } else {
      const fallback = await this.prisma.serviceItem.findFirst({
        where: { isActive: true, OR: [{ code: 'EMG-TRIAGE' }, { name: { contains: 'emergency', mode: 'insensitive' } }] },
      });
      if (!fallback) throw new BadRequestException('Choose a service item or enter an emergency charge amount.');
      lines = [{ serviceItemId: fallback.id, quantity: 1 }];
    }

    const invoice = await this.invoices.create(
      user,
      {
        patientId: c.patientId,
        lines,
        notes: `Emergency ${c.triageLevel} - ${c.chiefComplaint.slice(0, 80)}`,
      },
      null,
      true,
    );
    await this.prisma.emergencyCase.update({ where: { id }, data: { invoiceId: invoice.id } });
    await this.audit.log({ userId: user.id, branchId: c.branchId, action: 'EMERGENCY_BILLED', entity: 'EmergencyCase', entityId: id, ip: null, metadata: { invoiceNumber: invoice.number, total: invoice.total.toString() } });
    return { invoiceId: invoice.id, number: invoice.number, total: invoice.total.toString() };
  }
}

@Module({ imports: [BillingModule], controllers: [EmergencyController] })
export class EmergencyModule {}
