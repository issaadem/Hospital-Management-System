import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AppointmentStatus, Prisma, Role } from '@prisma/client';
import { IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { addisDateOf, isValidDate } from '../common/addis-time';
import { freeSlotsFor } from '../common/scheduling';
import { ADMINS } from '../common/role-groups';

class BookDto {
  @IsUUID() doctorId!: string;
  @IsISO8601() scheduledAt!: string;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

class LinkDto {
  @IsUUID() userId!: string;
  @IsUUID() patientId!: string;
}

@Controller('portal')
class PortalController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private async myPatient(user: AuthUser) {
    const patient = await this.prisma.patient.findFirst({
      where: { userId: user.id, isActive: true },
      include: { branch: { select: { id: true, code: true, name: true, nameAm: true, phone: true } } },
    });
    if (!patient) throw new NotFoundException('No patient record is linked to this account yet. Ask reception or admin to link your MRN.');
    return patient;
  }

  // ---------- Patient-scoped endpoints ----------
  @Roles(Role.PATIENT)
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const patient = await this.myPatient(user);
    const [appointments, visits, radiology, invoices] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { patientId: patient.id },
        orderBy: { scheduledAt: 'desc' },
        take: 30,
        select: {
          id: true, scheduledAt: true, durationMin: true, status: true, reason: true, queueNumber: true,
          doctor: { select: { specialty: true, user: { select: { fullName: true, fullNameAm: true } } } },
        },
      }),
      this.prisma.visit.findMany({
        where: { patientId: patient.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true, createdAt: true, status: true, chiefComplaint: true, diagnosis: true, plan: true, followUpDate: true,
          doctor: { select: { specialty: true, user: { select: { fullName: true, fullNameAm: true } } } },
          prescriptions: { select: { id: true, drugName: true, dosage: true, frequency: true, duration: true, instructions: true } },
          labOrders: { select: { id: true, testName: true, result: true, resultAt: true } },
        },
      }),
      this.prisma.radiologyOrder.findMany({
        where: { patientId: patient.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: { id: true, modality: true, bodyPart: true, status: true, report: true, reportedAt: true, createdAt: true },
      }),
      this.prisma.invoice.findMany({
        where: { patientId: patient.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true, number: true, status: true, total: true, paidAmount: true, createdAt: true,
          lines: { select: { id: true, description: true, quantity: true, lineTotal: true } },
          payments: { select: { id: true, amount: true, method: true, createdAt: true } },
        },
      }),
    ]);

    return {
      patient: {
        id: patient.id,
        mrn: patient.mrn,
        fullName: patient.fullName,
        fullNameAm: patient.fullNameAm,
        gender: patient.gender,
        dateOfBirth: patient.dateOfBirth,
        phone: patient.phone,
        bloodGroup: patient.bloodGroup,
        allergies: patient.allergies,
        insuranceProvider: patient.insuranceProvider,
        branch: patient.branch,
      },
      appointments,
      visits,
      radiology,
      invoices,
    };
  }

  @Roles(Role.PATIENT)
  @Get('doctors')
  async doctors(@CurrentUser() user: AuthUser) {
    const patient = await this.myPatient(user);
    return this.prisma.doctorProfile.findMany({
      where: { branchId: patient.branchId, isActive: true },
      select: {
        id: true, specialty: true, consultationFee: true, slotMinutes: true,
        user: { select: { fullName: true, fullNameAm: true } },
      },
      orderBy: { user: { fullName: 'asc' } },
    });
  }

  @Roles(Role.PATIENT)
  @Get('doctors/:id/slots')
  async slots(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query('date') date: string) {
    if (!isValidDate(date ?? '')) throw new BadRequestException('date must be YYYY-MM-DD.');
    const patient = await this.myPatient(user);
    const doctor = await this.prisma.doctorProfile.findFirst({ where: { id, branchId: patient.branchId, isActive: true } });
    if (!doctor) throw new NotFoundException('Doctor not found.');
    const slots = await freeSlotsFor(this.prisma, doctor, date);
    return { date, doctorId: id, slotMinutes: doctor.slotMinutes, slots };
  }

  @Roles(Role.PATIENT)
  @Post('appointments')
  async book(@CurrentUser() user: AuthUser, @Body() dto: BookDto) {
    const patient = await this.myPatient(user);
    const doctor = await this.prisma.doctorProfile.findFirst({ where: { id: dto.doctorId, branchId: patient.branchId, isActive: true } });
    if (!doctor) throw new NotFoundException('Doctor not found.');
    const at = new Date(dto.scheduledAt);
    const free = await freeSlotsFor(this.prisma, doctor, addisDateOf(at));
    if (!free.some((f) => f.getTime() === at.getTime())) throw new BadRequestException('That time is not available.');
    try {
      const created = await this.prisma.appointment.create({
        data: {
          branchId: patient.branchId,
          patientId: patient.id,
          doctorId: doctor.id,
          scheduledAt: at,
          durationMin: doctor.slotMinutes,
          reason: dto.reason?.trim() || null,
          slotKey: `${doctor.id}|${at.toISOString()}`,
          createdById: user.id,
        },
      });
      await this.audit.log({ userId: user.id, branchId: patient.branchId, action: 'PORTAL_APPOINTMENT_BOOKED', entity: 'Appointment', entityId: created.id, ip: null });
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('That time was just taken. Please choose another slot.');
      }
      throw e;
    }
  }

  @Roles(Role.PATIENT)
  @Post('appointments/:id/cancel')
  async cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const patient = await this.myPatient(user);
    const appt = await this.prisma.appointment.findFirst({ where: { id, patientId: patient.id } });
    if (!appt) throw new NotFoundException('Appointment not found.');
    if (appt.status !== AppointmentStatus.SCHEDULED) throw new ConflictException('Only scheduled appointments can be cancelled online.');
    await this.prisma.appointment.update({ where: { id }, data: { status: AppointmentStatus.CANCELLED, slotKey: null } });
    await this.audit.log({ userId: user.id, branchId: patient.branchId, action: 'PORTAL_APPOINTMENT_CANCELLED', entity: 'Appointment', entityId: id, ip: null });
    return { ok: true };
  }

  // ---------- Admin account-linking endpoints ----------
  @Roles(...ADMINS)
  @Get('links')
  async listLinks(@CurrentUser() user: AuthUser) {
    const [portalUsers, linkedPatients] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: Role.PATIENT, ...(user.role === Role.SUPER_ADMIN ? {} : { branchId: user.branchId }) },
        select: { id: true, email: true, fullName: true, isActive: true, branchId: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.patient.findMany({
        where: { userId: { not: null }, ...scopeBranch(user) },
        select: { id: true, mrn: true, fullName: true, fullNameAm: true, userId: true },
      }),
    ]);
    return { portalUsers, linkedPatients };
  }

  @Roles(...ADMINS)
  @Post('link')
  async link(@CurrentUser() user: AuthUser, @Body() dto: LinkDto) {
    const targetUser = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!targetUser || targetUser.role !== Role.PATIENT) throw new BadRequestException('Selected user must have the PATIENT role.');
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, isActive: true, ...scopeBranch(user) } });
    if (!patient) throw new NotFoundException('Patient record not found.');
    if (user.role !== Role.SUPER_ADMIN && targetUser.branchId && targetUser.branchId !== patient.branchId) {
      throw new BadRequestException('User and patient belong to different branches.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.patient.updateMany({ where: { userId: targetUser.id }, data: { userId: null } });
      await tx.patient.update({ where: { id: patient.id }, data: { userId: targetUser.id } });
    });
    await this.audit.log({ userId: user.id, branchId: patient.branchId, action: 'PORTAL_ACCOUNT_LINKED', entity: 'Patient', entityId: patient.id, ip: null, metadata: { email: targetUser.email } });
    return { ok: true };
  }

  @Roles(...ADMINS)
  @Delete('link/:patientId')
  async unlink(@CurrentUser() user: AuthUser, @Param('patientId', ParseUUIDPipe) patientId: string) {
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, ...scopeBranch(user) } });
    if (!patient) throw new NotFoundException('Patient record not found.');
    await this.prisma.patient.update({ where: { id: patientId }, data: { userId: null } });
    await this.audit.log({ userId: user.id, branchId: patient.branchId, action: 'PORTAL_ACCOUNT_UNLINKED', entity: 'Patient', entityId: patientId, ip: null });
    return { ok: true };
  }
}

@Module({ controllers: [PortalController] })
export class PortalModule {}
