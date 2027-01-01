import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { IsISO8601, IsUUID, Matches } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { addisDateOf, dayRange } from '../common/addis-time';
import { freeSlotsFor } from '../common/scheduling';
import { FRONT_DESK } from '../common/role-groups';

class MoveDto {
  @IsISO8601() scheduledAt!: string;
}
class LeaveDto {
  @IsUUID() doctorId!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
}

@Controller('front-desk')
class FrontDeskController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Roles(...FRONT_DESK, Role.DOCTOR)
  @Get('queue')
  queue(@CurrentUser() user: AuthUser) {
    const { start, end } = dayRange(addisDateOf(new Date()));
    return this.prisma.appointment.findMany({
      where: {
        ...scopeBranch(user), scheduledAt: { gte: start, lt: end }, queueNumber: { not: null }, status: { not: 'CANCELLED' },
        ...(user.role === Role.DOCTOR ? { doctor: { userId: user.id } } : {}),
      },
      orderBy: [{ priority: 'desc' }, { queueNumber: 'asc' }],
      select: {
        id: true, status: true, queueNumber: true, priority: true, scheduledAt: true, checkedInAt: true, reason: true,
        visit: { select: { id: true, status: true, createdAt: true, closedAt: true } },
        patient: { select: { fullName: true, fullNameAm: true, mrn: true, gender: true, dateOfBirth: true, allergies: true, phone: true } },
        doctor: { select: { id: true, specialty: true, user: { select: { fullName: true, fullNameAm: true } } } },
      },
    });
  }

  @Roles(...FRONT_DESK)
  @Post('reschedule/:id')
  async reschedule(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveDto) {
    const appt = await this.prisma.appointment.findFirst({ where: { id, status: 'SCHEDULED', ...scopeBranch(user) }, include: { doctor: true } });
    if (!appt) throw new NotFoundException('Only a scheduled appointment can be moved.');
    const at = new Date(dto.scheduledAt);
    const free = await freeSlotsFor(this.prisma, appt.doctor, addisDateOf(at));
    if (!free.some((f) => f.getTime() === at.getTime())) throw new BadRequestException('That time is not available.');
    try {
      await this.prisma.appointment.update({ where: { id }, data: { scheduledAt: at, slotKey: `${appt.doctorId}|${at.toISOString()}` } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('That time was just taken. Please choose another time.');
      throw e;
    }
    await this.audit.log({ userId: user.id, branchId: appt.branchId, action: 'APPOINTMENT_RESCHEDULED', entity: 'Appointment', entityId: id, ip: null });
    return { ok: true };
  }

  @Roles(...FRONT_DESK)
  @Get('leaves')
  async leaves(@CurrentUser() user: AuthUser) {
    const doctors = await this.prisma.doctorProfile.findMany({ where: scopeBranch(user), include: { user: { select: { fullName: true } } } });
    const leaves = await this.prisma.doctorLeave.findMany({
      where: { doctorId: { in: doctors.map((d) => d.id) }, date: { gte: addisDateOf(new Date()) } }, orderBy: { date: 'asc' },
    });
    return leaves.map((l) => ({ ...l, doctor: doctors.find((d) => d.id === l.doctorId)?.user.fullName }));
  }

  @Roles(...FRONT_DESK)
  @Delete('leave/:id')
  async removeLeave(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const leave = await this.prisma.doctorLeave.findUnique({ where: { id } });
    const doctor = leave && (await this.prisma.doctorProfile.findFirst({ where: { id: leave.doctorId, ...scopeBranch(user) } }));
    if (!doctor) throw new NotFoundException('Leave day not found.');
    await this.prisma.doctorLeave.delete({ where: { id } });
    await this.audit.log({ userId: user.id, branchId: doctor.branchId, action: 'DOCTOR_LEAVE_REMOVED', entity: 'DoctorProfile', entityId: doctor.id, ip: null });
    return { ok: true };
  }

  @Roles(...FRONT_DESK)
  @Post('leave')
  async leave(@CurrentUser() user: AuthUser, @Body() dto: LeaveDto) {
    const doctor = await this.prisma.doctorProfile.findFirst({ where: { id: dto.doctorId, ...scopeBranch(user) } });
    if (!doctor) throw new NotFoundException('Doctor not found.');
    const { start, end } = dayRange(dto.date);
    const booked = await this.prisma.appointment.count({ where: { doctorId: doctor.id, slotKey: { not: null }, scheduledAt: { gte: start, lt: end } } });
    if (booked) throw new ConflictException(`Move or cancel the ${booked} appointment(s) on that day first.`);
    const key = { doctorId: doctor.id, date: dto.date };
    await this.prisma.doctorLeave.upsert({ where: { doctorId_date: key }, create: key, update: {} });
    await this.audit.log({ userId: user.id, branchId: doctor.branchId, action: 'DOCTOR_LEAVE_ADDED', entity: 'DoctorProfile', entityId: doctor.id, ip: null });
    return { ok: true };
  }
}

@Module({ controllers: [FrontDeskController] })
export class FrontDeskModule {}
