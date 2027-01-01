import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma, Role, VisitStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { PrescriptionDto, StartVisitDto, UpdateVisitDto } from './dto/visit.dto';

const VISIT_INCLUDE = {
  patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, phone: true, gender: true, dateOfBirth: true, allergies: true, bloodGroup: true, chronicConditions: true, currentMedications: true, pastSurgeries: true, familyHistory: true } },
  doctor: { select: { id: true, specialty: true, user: { select: { fullName: true, fullNameAm: true } } } },
  prescriptions: { orderBy: { createdAt: 'asc' } },
  labOrders: { orderBy: { createdAt: 'asc' }, select: { id: true, testName: true, result: true } },
} satisfies Prisma.VisitInclude;

const NURSE_FIELDS = ['chiefComplaint', 'temperatureC', 'pulse', 'systolic', 'diastolic', 'respiratoryRate', 'spo2', 'weightKg', 'heightCm', 'visitType', 'symptomDuration', 'painScore', 'bloodSugar'];

@Injectable()
export class VisitsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private async findScoped(actor: AuthUser, id: string) {
    const visit = await this.prisma.visit.findFirst({ where: { id, ...scopeBranch(actor) }, include: VISIT_INCLUDE });
    if (!visit) throw new NotFoundException();
    return visit;
  }

  private async assertDoctorOwns(actor: AuthUser, doctorId: string) {
    if (actor.role !== Role.DOCTOR) return;
    const me = await this.prisma.doctorProfile.findUnique({ where: { userId: actor.id } });
    if (me?.id !== doctorId) throw new ForbiddenException('This visit belongs to another doctor.');
  }

  async start(actor: AuthUser, dto: StartVisitDto, ip: string | null) {
    const appt = await this.prisma.appointment.findFirst({ where: { id: dto.appointmentId, ...scopeBranch(actor) }, include: { visit: true } });
    if (!appt) throw new NotFoundException();
    await this.assertDoctorOwns(actor, appt.doctorId);
    if (appt.visit) return this.findScoped(actor, appt.visit.id);
    if (appt.status !== AppointmentStatus.CHECKED_IN) throw new BadRequestException('The patient must be checked in first.');
    const visit = await this.prisma.$transaction(async (tx) => {
      const v = await tx.visit.create({
        data: {
          branchId: appt.branchId, patientId: appt.patientId, doctorId: appt.doctorId, appointmentId: appt.id,
          chiefComplaint: appt.reason?.trim() || 'Not recorded', createdById: actor.id,
        },
        include: VISIT_INCLUDE,
      });
      await tx.appointment.update({ where: { id: appt.id }, data: { status: AppointmentStatus.IN_PROGRESS } });
      return v;
    });
    await this.audit.log({ userId: actor.id, branchId: appt.branchId, action: 'VISIT_STARTED', entity: 'Visit', entityId: visit.id, ip });
    return visit;
  }

  async get(actor: AuthUser, id: string, ip: string | null) {
    const visit = await this.findScoped(actor, id);
    await this.audit.log({ userId: actor.id, branchId: visit.branchId, action: 'VISIT_VIEWED', entity: 'Visit', entityId: id, ip });
    return visit;
  }

  async update(actor: AuthUser, id: string, dto: UpdateVisitDto, ip: string | null) {
    const visit = await this.findScoped(actor, id);
    if (visit.status !== VisitStatus.OPEN) throw new ConflictException('This visit is already closed.');
    await this.assertDoctorOwns(actor, visit.doctorId);
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      if (actor.role === Role.NURSE && !NURSE_FIELDS.includes(key)) continue;
      if (key === 'followUpDate') data[key] = new Date(value as string);
      else data[key] = typeof value === 'string' ? value.trim() : value;
    }
    const updated = await this.prisma.visit.update({ where: { id }, data: data as unknown as Prisma.VisitUpdateInput, include: VISIT_INCLUDE });
    await this.audit.log({ userId: actor.id, branchId: visit.branchId, action: 'VISIT_UPDATED', entity: 'Visit', entityId: id, ip, metadata: { fields: Object.keys(data) } });
    return updated;
  }

  async addPrescription(actor: AuthUser, id: string, dto: PrescriptionDto, ip: string | null) {
    const visit = await this.findScoped(actor, id);
    if (visit.status !== VisitStatus.OPEN) throw new ConflictException('This visit is already closed.');
    await this.assertDoctorOwns(actor, visit.doctorId);
    const item = await this.prisma.prescriptionItem.create({
      data: { visitId: id, drugName: dto.drugName.trim(), dosage: dto.dosage.trim(), frequency: dto.frequency.trim(), duration: dto.duration.trim(), instructions: dto.instructions?.trim() || null },
    });
    await this.audit.log({ userId: actor.id, branchId: visit.branchId, action: 'PRESCRIPTION_ADDED', entity: 'Visit', entityId: id, ip });
    return item;
  }

  async removePrescription(actor: AuthUser, id: string, itemId: string) {
    const visit = await this.findScoped(actor, id);
    if (visit.status !== VisitStatus.OPEN) throw new ConflictException('This visit is already closed.');
    await this.assertDoctorOwns(actor, visit.doctorId);
    await this.prisma.prescriptionItem.deleteMany({ where: { id: itemId, visitId: id } });
    return { ok: true };
  }

  async close(actor: AuthUser, id: string, ip: string | null) {
    const visit = await this.findScoped(actor, id);
    if (visit.status !== VisitStatus.OPEN) throw new ConflictException('This visit is already closed.');
    await this.assertDoctorOwns(actor, visit.doctorId);
    if (!visit.diagnosis?.trim()) throw new BadRequestException('Add a diagnosis before closing the visit.');
    const closed = await this.prisma.$transaction(async (tx) => {
      const v = await tx.visit.update({ where: { id }, data: { status: VisitStatus.CLOSED, closedAt: new Date() }, include: VISIT_INCLUDE });
      if (visit.appointmentId) await tx.appointment.update({ where: { id: visit.appointmentId }, data: { status: AppointmentStatus.COMPLETED } });
      return v;
    });
    await this.audit.log({ userId: actor.id, branchId: visit.branchId, action: 'VISIT_CLOSED', entity: 'Visit', entityId: id, ip });
    return closed;
  }
}