import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma, Role } from '@prisma/client';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { addisDateOf, dayRange, isValidDate } from '../common/addis-time';
import { freeSlotsFor } from '../common/scheduling';
import { CreateAppointmentDto } from './dto/appointment.dto';

const APPT_SELECT = {
  id: true, scheduledAt: true, durationMin: true, status: true, reason: true, queueNumber: true, checkedInAt: true, branchId: true, priority: true, createdAt: true,
  patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, phone: true, gender: true, dateOfBirth: true, allergies: true, bloodGroup: true } },
  doctor: { select: { id: true, specialty: true, user: { select: { fullName: true, fullNameAm: true } } } },
  visit: { select: { id: true, status: true, createdAt: true, closedAt: true } },
} satisfies Prisma.AppointmentSelect;

type Action = 'check-in' | 'cancel' | 'no-show';

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async list(actor: AuthUser, q: { date?: string; doctorId?: string; patientId?: string; status?: string }) {
    const where: Prisma.AppointmentWhereInput = { ...scopeBranch(actor) };
    if (q.date) {
      if (!isValidDate(q.date)) throw new BadRequestException('date must be YYYY-MM-DD.');
      const r = dayRange(q.date);
      where.scheduledAt = { gte: r.start, lt: r.end };
    }
    if (q.patientId) {
      if (!isUUID(q.patientId)) throw new BadRequestException('patientId is not valid.');
      where.patientId = q.patientId;
    }
    if (actor.role === Role.DOCTOR) {
      const me = await this.prisma.doctorProfile.findUnique({ where: { userId: actor.id } });
      if (!me) return [];
      where.doctorId = me.id;
    } else if (q.doctorId) {
      if (!isUUID(q.doctorId)) throw new BadRequestException('doctorId is not valid.');
      where.doctorId = q.doctorId;
    }
    if (q.status && (Object.values(AppointmentStatus) as string[]).includes(q.status)) where.status = q.status as AppointmentStatus;
    return this.prisma.appointment.findMany({ where, orderBy: { scheduledAt: 'asc' }, take: 200, select: APPT_SELECT });
  }

  async create(actor: AuthUser, dto: CreateAppointmentDto, ip: string | null) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, isActive: true, ...scopeBranch(actor) } });
    if (!patient) throw new NotFoundException('Patient not found.');
    const doctor = await this.prisma.doctorProfile.findFirst({ where: { id: dto.doctorId, isActive: true, ...scopeBranch(actor) } });
    if (!doctor) throw new NotFoundException('Doctor not found.');
    if (doctor.branchId !== patient.branchId) throw new BadRequestException('The patient and the doctor belong to different branches.');
    const at = new Date(dto.scheduledAt);
    const free = await freeSlotsFor(this.prisma, doctor, addisDateOf(at));
    if (!free.some((f) => f.getTime() === at.getTime())) throw new BadRequestException('That time is not available.');
    try {
      const created = await this.prisma.appointment.create({
        data: {
          branchId: doctor.branchId, patientId: patient.id, doctorId: doctor.id, scheduledAt: at, durationMin: doctor.slotMinutes,
          reason: dto.reason?.trim() || null, priority: dto.priority ?? false, slotKey: `${doctor.id}|${at.toISOString()}`, createdById: actor.id,
        },
        select: APPT_SELECT,
      });
      await this.audit.log({ userId: actor.id, branchId: doctor.branchId, action: 'APPOINTMENT_CREATED', entity: 'Appointment', entityId: created.id, ip });
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('That time was just taken. Please choose another time.');
      throw e;
    }
  }

  // Priority patients move to the front of the waiting line. Queue numbers stay as they were.
  private async setPriority(actor: AuthUser, id: string, priority: boolean, ip: string | null) {
    const appt = await this.prisma.appointment.findFirst({ where: { id, ...scopeBranch(actor) } });
    if (!appt) throw new NotFoundException();
    if (appt.status !== AppointmentStatus.SCHEDULED && appt.status !== AppointmentStatus.CHECKED_IN) {
      throw new ConflictException('Priority can only change while the patient is still waiting.');
    }
    const updated = await this.prisma.appointment.update({ where: { id }, data: { priority }, select: APPT_SELECT });
    await this.audit.log({ userId: actor.id, branchId: appt.branchId, action: priority ? 'APPOINTMENT_PRIORITY' : 'APPOINTMENT_NORMAL', entity: 'Appointment', entityId: id, ip });
    return updated;
  }

  async transition(actor: AuthUser, id: string, action: string, ip: string | null) {
    if (action === 'priority' || action === 'normal') return this.setPriority(actor, id, action === 'priority', ip);
    if (action !== 'check-in' && action !== 'cancel' && action !== 'no-show') throw new BadRequestException('Unknown action.');
    const act: Action = action;
    const result = await this.prisma.$transaction(async (tx) => {
      const appt = await tx.appointment.findFirst({ where: { id, ...scopeBranch(actor) } });
      if (!appt) throw new NotFoundException();
      if (act === 'check-in') {
        if (appt.status !== AppointmentStatus.SCHEDULED) throw new ConflictException('Only a scheduled appointment can be checked in.');
        const { start, end } = dayRange(addisDateOf(appt.scheduledAt));
        const agg = await tx.appointment.aggregate({
          where: { doctorId: appt.doctorId, scheduledAt: { gte: start, lt: end }, queueNumber: { not: null } },
          _max: { queueNumber: true },
        });
        return tx.appointment.update({
          where: { id },
          data: { status: AppointmentStatus.CHECKED_IN, checkedInAt: new Date(), queueNumber: (agg._max.queueNumber ?? 0) + 1 },
          select: APPT_SELECT,
        });
      }
      if (act === 'cancel') {
        if (appt.status !== AppointmentStatus.SCHEDULED && appt.status !== AppointmentStatus.CHECKED_IN) throw new ConflictException('This appointment can no longer be cancelled.');
        return tx.appointment.update({ where: { id }, data: { status: AppointmentStatus.CANCELLED, slotKey: null }, select: APPT_SELECT });
      }
      if (appt.status !== AppointmentStatus.SCHEDULED) throw new ConflictException('Only a scheduled appointment can be marked as no-show.');
      return tx.appointment.update({ where: { id }, data: { status: AppointmentStatus.NO_SHOW, slotKey: null }, select: APPT_SELECT });
    });
    await this.audit.log({
      userId: actor.id, branchId: result.branchId, action: `APPOINTMENT_${act.toUpperCase().replace('-', '_')}`, entity: 'Appointment', entityId: id, ip,
    });
    return result;
  }
}