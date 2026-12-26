import { Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { ADMINS, CLINICAL } from '../common/role-groups';

class BedDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsString() @MinLength(1) ward!: string;
  @IsString() @MinLength(1) code!: string;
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

const taken = (e: unknown): never => {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Already in use: the bed is occupied, the patient is admitted, or the bed exists.');
  throw e;
};

@Controller('inpatient')
class InpatientController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private log(user: AuthUser, branchId: string, action: string, entityId: string) {
    return this.audit.log({ userId: user.id, branchId, action, entity: 'Admission', entityId, ip: null });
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

  @Roles(...CLINICAL)
  @Get()
  async board(@CurrentUser() user: AuthUser) {
    const beds = await this.prisma.bed.findMany({ where: scopeBranch(user), orderBy: [{ ward: 'asc' }, { code: 'asc' }] });
    const admissions = await this.prisma.admission.findMany({ where: { dischargedAt: null, ...scopeBranch(user) } });
    const patients = await this.prisma.patient.findMany({ where: { id: { in: admissions.map((a) => a.patientId) } }, select: { id: true, fullName: true, mrn: true } });
    return { beds, admissions: admissions.map((a) => ({ ...a, patient: patients.find((p) => p.id === a.patientId) })) };
  }

  @Roles(...ADMINS)
  @Post('beds')
  addBed(@CurrentUser() user: AuthUser, @Body() dto: BedDto) {
    return this.prisma.bed.create({ data: { branchId: targetBranch(user, dto.branchId), ward: dto.ward.trim(), code: dto.code.trim() } }).catch(taken);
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
    await this.prisma.admission.update({ where: { id }, data: { notes: { push: `${new Date().toISOString()}|${dto.text.trim()}` } } });
    await this.log(user, admission.branchId, 'NURSING_NOTE_ADDED', id);
    return { ok: true };
  }

  @Roles(...ADMINS, Role.DOCTOR)
  @Post(':id/discharge')
  async discharge(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const admission = await this.active(user, id);
    await this.prisma.admission.update({ where: { id }, data: { dischargedAt: new Date(), activeBed: null, activePatient: null } });
    await this.log(user, admission.branchId, 'PATIENT_DISCHARGED', id);
    return { ok: true };
  }
}

@Module({ controllers: [InpatientController] })
export class InpatientModule {}
