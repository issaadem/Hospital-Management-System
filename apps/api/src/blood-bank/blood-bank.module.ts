import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { BloodComponent, BloodUnitStatus, Gender, Prisma, Role } from '@prisma/client';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { normalizePhone } from '../common/phone';
import { isValidDate, todayAddis } from '../common/addis-time';
import { ADMINS, CLINICAL } from '../common/role-groups';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

class CreateDonorDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsString() @MinLength(2) @MaxLength(120) fullName!: string;
  @IsOptional() @IsString() @MaxLength(120) fullNameAm?: string;
  @IsIn(BLOOD_GROUPS) bloodGroup!: string;
  @IsEnum(Gender) gender!: Gender;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) dateOfBirth!: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
}

class CollectUnitDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() donorId?: string;
  @IsString() @MinLength(2) @MaxLength(40) unitCode!: string;
  @IsIn(BLOOD_GROUPS) bloodGroup!: string;
  @IsOptional() @IsEnum(BloodComponent) component?: BloodComponent;
  @IsOptional() @IsInt() @Min(100) @Max(600) volumeMl?: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) collectedAt!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) expiresAt!: string;
  @IsOptional() @IsBoolean() screened?: boolean;
}

class ScreenUnitDto {
  @IsBoolean() screened!: boolean;
}

class IssueUnitDto {
  @IsUUID() patientId!: string;
  @IsEnum(['RESERVED', 'ISSUED']) status!: 'RESERVED' | 'ISSUED';
  @IsOptional() @IsString() @MaxLength(500) crossMatchNote?: string;
  @IsOptional() @IsString() @MaxLength(1000) transfusionNote?: string;
}

@Roles(...CLINICAL, Role.LAB_TECHNICIAN)
@Controller('blood-bank')
class BloodBankController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  async overview(@CurrentUser() user: AuthUser) {
    const scope = scopeBranch(user);
    const today = todayAddis();
    const [donors, units] = await Promise.all([
      this.prisma.bloodDonor.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 100 }),
      this.prisma.bloodUnit.findMany({
        where: scope,
        orderBy: [{ status: 'asc' }, { expiresAt: 'asc' }],
        take: 200,
        include: {
          donor: { select: { id: true, fullName: true } },
          patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, bloodGroup: true } },
        },
      }),
    ]);

    const inventory = BLOOD_GROUPS.map((group) => {
      const groupUnits = units.filter((u) => u.bloodGroup === group);
      const available = groupUnits.filter((u) => u.status === 'AVAILABLE' && u.expiresAt > today);
      return {
        bloodGroup: group,
        available: available.length,
        screened: available.filter((u) => u.screened).length,
        reserved: groupUnits.filter((u) => u.status === 'RESERVED').length,
        expired: groupUnits.filter((u) => u.status === 'AVAILABLE' && u.expiresAt <= today).length,
      };
    });

    return { inventory, donors, units };
  }

  @Roles(...ADMINS, Role.LAB_TECHNICIAN, Role.NURSE, Role.DOCTOR)
  @Post('donors')
  async createDonor(@CurrentUser() user: AuthUser, @Body() dto: CreateDonorDto) {
    const branchId = targetBranch(user, dto.branchId);
    if (!isValidDate(dto.dateOfBirth) || dto.dateOfBirth > todayAddis() || dto.dateOfBirth < '1900-01-01') {
      throw new BadRequestException('Date of birth is not valid.');
    }
    const donor = await this.prisma.bloodDonor.create({
      data: {
        branchId,
        fullName: dto.fullName.trim(),
        fullNameAm: dto.fullNameAm?.trim() || null,
        bloodGroup: dto.bloodGroup,
        gender: dto.gender,
        dateOfBirth: new Date(dto.dateOfBirth),
        phone: normalizePhone(dto.phone),
      },
    });
    await this.audit.log({ userId: user.id, branchId, action: 'BLOOD_DONOR_CREATED', entity: 'BloodDonor', entityId: donor.id, ip: null, metadata: { bloodGroup: donor.bloodGroup } });
    return donor;
  }

  @Roles(...ADMINS, Role.LAB_TECHNICIAN, Role.NURSE)
  @Post('units')
  async collect(@CurrentUser() user: AuthUser, @Body() dto: CollectUnitDto) {
    const branchId = targetBranch(user, dto.branchId);
    if (dto.expiresAt <= dto.collectedAt) {
      throw new BadRequestException('Expiry date must be after the collection date.');
    }
    if (dto.donorId) {
      const donor = await this.prisma.bloodDonor.findFirst({ where: { id: dto.donorId, ...scopeBranch(user) } });
      if (!donor) throw new NotFoundException('Donor not found.');
    }
    try {
      const unit = await this.prisma.$transaction(async (tx) => {
        const created = await tx.bloodUnit.create({
          data: {
            branchId,
            donorId: dto.donorId ?? null,
            unitCode: dto.unitCode.trim().toUpperCase(),
            bloodGroup: dto.bloodGroup,
            component: dto.component ?? BloodComponent.WHOLE_BLOOD,
            volumeMl: dto.volumeMl ?? 450,
            collectedAt: dto.collectedAt,
            expiresAt: dto.expiresAt,
            screened: dto.screened ?? false,
          },
        });
        if (dto.donorId) {
          await tx.bloodDonor.update({ where: { id: dto.donorId }, data: { lastDonatedAt: dto.collectedAt } });
        }
        return created;
      });
      await this.audit.log({ userId: user.id, branchId, action: 'BLOOD_UNIT_COLLECTED', entity: 'BloodUnit', entityId: unit.id, ip: null, metadata: { unitCode: unit.unitCode, bloodGroup: unit.bloodGroup } });
      return unit;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('A blood unit with this code already exists.');
      }
      throw e;
    }
  }

  @Roles(...ADMINS, Role.LAB_TECHNICIAN)
  @Patch('units/:id/screen')
  async screen(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ScreenUnitDto) {
    const unit = await this.prisma.bloodUnit.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!unit) throw new NotFoundException('Blood unit not found.');
    if (unit.status === 'ISSUED' || unit.status === 'DISCARDED') throw new ConflictException('This unit can no longer be updated.');
    const updated = await this.prisma.bloodUnit.update({ where: { id }, data: { screened: dto.screened } });
    await this.audit.log({ userId: user.id, branchId: unit.branchId, action: 'BLOOD_UNIT_SCREENED', entity: 'BloodUnit', entityId: id, ip: null, metadata: { screened: dto.screened } });
    return updated;
  }

  @Roles(...ADMINS, Role.DOCTOR, Role.LAB_TECHNICIAN)
  @Post('units/:id/issue')
  async issue(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IssueUnitDto) {
    const unit = await this.prisma.bloodUnit.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!unit) throw new NotFoundException('Blood unit not found.');
    if (unit.status === 'ISSUED' || unit.status === 'DISCARDED') throw new ConflictException('This blood unit is no longer available.');
    if (unit.expiresAt <= todayAddis()) throw new ConflictException('Cannot reserve or issue an expired blood unit.');
    if (!unit.screened) throw new ConflictException('This blood unit must pass screening before it can be reserved or issued.');

    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, branchId: unit.branchId, isActive: true } });
    if (!patient) throw new NotFoundException('Patient not found in this branch.');

    const updated = await this.prisma.bloodUnit.update({
      where: { id },
      data: {
        status: dto.status === 'ISSUED' ? BloodUnitStatus.ISSUED : BloodUnitStatus.RESERVED,
        patientId: patient.id,
        crossMatchNote: dto.crossMatchNote?.trim() || unit.crossMatchNote,
        transfusionNote: dto.transfusionNote?.trim() || unit.transfusionNote,
        issuedAt: dto.status === 'ISSUED' ? new Date() : null,
      },
    });
    await this.audit.log({
      userId: user.id,
      branchId: unit.branchId,
      action: dto.status === 'ISSUED' ? 'BLOOD_UNIT_ISSUED' : 'BLOOD_UNIT_RESERVED',
      entity: 'BloodUnit',
      entityId: id,
      ip: null,
      metadata: { unitCode: unit.unitCode, patientMrn: patient.mrn },
    });
    return updated;
  }

  @Roles(...ADMINS, Role.LAB_TECHNICIAN)
  @Post('units/:id/discard')
  async discard(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const unit = await this.prisma.bloodUnit.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!unit) throw new NotFoundException('Blood unit not found.');
    if (unit.status === 'ISSUED') throw new ConflictException('An issued unit cannot be discarded.');
    const updated = await this.prisma.bloodUnit.update({ where: { id }, data: { status: BloodUnitStatus.DISCARDED } });
    await this.audit.log({ userId: user.id, branchId: unit.branchId, action: 'BLOOD_UNIT_DISCARDED', entity: 'BloodUnit', entityId: id, ip: null, metadata: { unitCode: unit.unitCode } });
    return updated;
  }
}

@Module({ controllers: [BloodBankController] })
export class BloodBankModule {}
