import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { isValidDate } from '../common/addis-time';
import { freeSlotsFor } from '../common/scheduling';
import { CreateDoctorDto, SetScheduleDto, UpdateDoctorDto } from './dto/doctor.dto';

const DOCTOR_SELECT = {
  id: true, userId: true, branchId: true, specialty: true, licenseNumber: true, consultationFee: true, slotMinutes: true, isActive: true,
  user: { select: { fullName: true, fullNameAm: true, isActive: true } },
  schedules: { select: { id: true, weekday: true, startTime: true, endTime: true }, orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }] },
} satisfies Prisma.DoctorProfileSelect;

@Injectable()
export class DoctorsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(actor: AuthUser, branchId?: string, includeInactive?: boolean) {
    const where: Prisma.DoctorProfileWhereInput = { ...scopeBranch(actor) };
    if (!includeInactive) where.isActive = true;
    if (actor.role === Role.SUPER_ADMIN && branchId && isUUID(branchId)) where.branchId = branchId;
    return this.prisma.doctorProfile.findMany({ where, select: DOCTOR_SELECT, orderBy: { user: { fullName: 'asc' } } });
  }

  private async findScoped(actor: AuthUser, id: string, includeInactive = false) {
    const doctor = await this.prisma.doctorProfile.findFirst({ where: { id, ...(includeInactive ? {} : { isActive: true }), ...scopeBranch(actor) } });
    if (!doctor) throw new NotFoundException();
    return doctor;
  }

  async create(actor: AuthUser, dto: CreateDoctorDto, ip: string | null) {
    const target = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!target || target.role !== Role.DOCTOR || !target.branchId) throw new BadRequestException('The user must be a doctor assigned to a branch.');
    if (actor.role !== Role.SUPER_ADMIN && target.branchId !== actor.branchId) throw new NotFoundException();
    if (await this.prisma.doctorProfile.findUnique({ where: { userId: target.id } })) throw new ConflictException('This doctor already has a profile.');
    const created = await this.prisma.doctorProfile.create({
      data: {
        userId: target.id, branchId: target.branchId, specialty: dto.specialty.trim(), licenseNumber: dto.licenseNumber?.trim() || null,
        consultationFee: new Prisma.Decimal(dto.consultationFee), slotMinutes: dto.slotMinutes ?? 20,
      },
      select: DOCTOR_SELECT,
    });
    await this.audit.log({ userId: actor.id, branchId: created.branchId, action: 'DOCTOR_PROFILE_CREATED', entity: 'DoctorProfile', entityId: created.id, ip });
    return created;
  }

  async update(actor: AuthUser, id: string, dto: UpdateDoctorDto, ip: string | null) {
    const doctor = await this.findScoped(actor, id, true);
    const data: Prisma.DoctorProfileUpdateInput = {};
    if (dto.specialty !== undefined) data.specialty = dto.specialty.trim();
    if (dto.licenseNumber !== undefined) data.licenseNumber = dto.licenseNumber.trim() || null;
    if (dto.consultationFee !== undefined) data.consultationFee = new Prisma.Decimal(dto.consultationFee);
    if (dto.slotMinutes !== undefined) data.slotMinutes = dto.slotMinutes;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    const updated = await this.prisma.doctorProfile.update({ where: { id }, data, select: DOCTOR_SELECT });
    await this.audit.log({ userId: actor.id, branchId: doctor.branchId, action: 'DOCTOR_PROFILE_UPDATED', entity: 'DoctorProfile', entityId: id, ip, metadata: { fields: Object.keys(data), isActive: updated.isActive } });
    return updated;
  }

  async setSchedule(actor: AuthUser, id: string, dto: SetScheduleDto, ip: string | null) {
    const doctor = await this.findScoped(actor, id);
    for (const s of dto.slots) if (s.startTime >= s.endTime) throw new BadRequestException('Each window must end after it starts.');
    await this.prisma.$transaction([
      this.prisma.doctorSchedule.deleteMany({ where: { doctorId: id } }),
      this.prisma.doctorSchedule.createMany({ data: dto.slots.map((s) => ({ doctorId: id, weekday: s.weekday, startTime: s.startTime, endTime: s.endTime })) }),
    ]);
    await this.audit.log({ userId: actor.id, branchId: doctor.branchId, action: 'DOCTOR_SCHEDULE_SET', entity: 'DoctorProfile', entityId: id, ip, metadata: { windows: dto.slots.length } });
    return this.prisma.doctorProfile.findUniqueOrThrow({ where: { id }, select: DOCTOR_SELECT });
  }

  async freeSlots(actor: AuthUser, id: string, date: string) {
    if (!isValidDate(date)) throw new BadRequestException('date must be YYYY-MM-DD.');
    const doctor = await this.findScoped(actor, id);
    const slots = await freeSlotsFor(this.prisma, doctor, date);
    return { date, doctorId: id, slotMinutes: doctor.slotMinutes, slots };
  }
}