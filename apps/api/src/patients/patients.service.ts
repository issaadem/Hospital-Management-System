import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma, Role } from '@prisma/client';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { normalizePhone } from '../common/phone';
import { dayRange, isValidDate, todayAddis } from '../common/addis-time';
import { CLINICAL } from '../common/role-groups';
import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';

const LIST_SELECT = {
  id: true, mrn: true, fullName: true, fullNameAm: true, gender: true, dateOfBirth: true,
  phone: true, branchId: true, createdAt: true, branch: { select: { code: true } },
} satisfies Prisma.PatientSelect;

const listSelect = (role: Role) => ({
  ...LIST_SELECT,
  city: true,
  bloodGroup: true,
  allergies: true,
  appointments: {
    where: { status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.CHECKED_IN] }, scheduledAt: { gte: dayRange(todayAddis()).start } },
    orderBy: { scheduledAt: 'asc' },
    take: 1,
    select: { scheduledAt: true },
  },
  ...(CLINICAL.includes(role) ? { visits: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } } } : {}),
}) satisfies Prisma.PatientSelect;

const DOCTOR_REF = {
  specialty: true,
  user: { select: { fullName: true, fullNameAm: true } },
} satisfies Prisma.DoctorProfileSelect;

const opt = (value?: string | null): string | null => value?.trim() || null;

const EXTRA_FIELDS = [
  'email', 'maritalStatus', 'occupation', 'preferredLanguage', 'city', 'subCity', 'woreda', 'houseNumber', 'emergencyContactRelation',
] as const;
const HISTORY_FIELDS = ['chronicConditions', 'currentMedications', 'pastSurgeries', 'familyHistory'] as const;

function forRole<T extends Record<string, unknown>>(role: Role, patient: T): T {
  if (CLINICAL.includes(role)) return patient;
  const copy: Record<string, unknown> = { ...patient };
  for (const key of HISTORY_FIELDS) delete copy[key];
  return copy as T;
}

function parseDob(value: string): Date {
  if (!isValidDate(value) || value > todayAddis() || value < '1900-01-01') throw new BadRequestException('Date of birth is not valid.');
  return new Date(value);
}

@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async create(actor: AuthUser, dto: CreatePatientDto, ip: string | null) {
    const branchId = targetBranch(actor, dto.branchId);
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch || !branch.isActive) throw new BadRequestException('Branch not found.');
    const dateOfBirth = parseDob(dto.dateOfBirth);
    const phone = normalizePhone(dto.phone);
    const emergencyContactPhone = normalizePhone(dto.emergencyContactPhone);
    const extra: Partial<Record<(typeof EXTRA_FIELDS)[number] | (typeof HISTORY_FIELDS)[number], string | null>> = {};
    for (const key of EXTRA_FIELDS) extra[key] = opt(dto[key]);
    if (CLINICAL.includes(actor.role)) for (const key of HISTORY_FIELDS) extra[key] = opt(dto[key]);

    // The counter lives on the branch row, so every branch numbers its own patients: MAIN-1, MAIN-2, BOLE-1 ...
    const patient = await this.prisma.$transaction(async (tx) => {
      const b = await tx.branch.update({ where: { id: branchId }, data: { patientSeq: { increment: 1 } }, select: { code: true, patientSeq: true } });
      return tx.patient.create({
        data: {
          mrn: `${b.code}-${b.patientSeq}`, branchId, fullName: dto.fullName.trim(), fullNameAm: opt(dto.fullNameAm),
          gender: dto.gender, dateOfBirth, phone, nationalId: opt(dto.nationalId), address: opt(dto.address),
          emergencyContactName: opt(dto.emergencyContactName), emergencyContactPhone, bloodGroup: dto.bloodGroup ?? null,
          allergies: opt(dto.allergies), insuranceProvider: opt(dto.insuranceProvider), insuranceNumber: opt(dto.insuranceNumber),
          createdById: actor.id, ...extra,
        },
      });
    });
    await this.audit.log({ userId: actor.id, branchId, action: 'PATIENT_CREATED', entity: 'Patient', entityId: patient.id, ip, metadata: { mrn: patient.mrn } });
    return forRole(actor.role, patient);
  }

  async list(actor: AuthUser, q?: string, branchId?: string, limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '30', 10) || 30, 1), 100);
    const where: Prisma.PatientWhereInput = { ...scopeBranch(actor), isActive: true };
    if (actor.role === Role.SUPER_ADMIN && branchId) {
      if (!isUUID(branchId)) throw new BadRequestException('branchId is not valid.');
      where.branchId = branchId;
    }
    const term = q?.trim();
    if (term) {
      const digits = term.replace(/\D/g, '').replace(/^0+/, '');
      where.OR = [
        { fullName: { contains: term, mode: 'insensitive' } },
        { fullNameAm: { contains: term } },
        { mrn: { contains: term, mode: 'insensitive' } },
        ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
      ];
    }
    return this.prisma.patient.findMany({ where, orderBy: { createdAt: 'desc' }, take, select: listSelect(actor.role) });
  }

  async duplicates(actor: AuthUser, fullName?: string, dob?: string, phone?: string) {
    const conditions: Prisma.PatientWhereInput[] = [];
    if (fullName?.trim() && dob && isValidDate(dob)) {
      conditions.push({ fullName: { equals: fullName.trim(), mode: 'insensitive' }, dateOfBirth: new Date(dob) });
    }
    let normalized: string | null = null;
    try { normalized = normalizePhone(phone); } catch { normalized = null; }
    if (normalized) conditions.push({ phone: normalized });
    if (conditions.length === 0) return [];
    return this.prisma.patient.findMany({ where: { ...scopeBranch(actor), isActive: true, OR: conditions }, take: 5, select: LIST_SELECT });
  }

  async get(actor: AuthUser, id: string, ip: string | null) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, ...scopeBranch(actor) },
      include: { branch: { select: { code: true, name: true } } },
    });
    if (!patient) throw new NotFoundException();
    const [appointments, visits] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { patientId: id }, orderBy: { scheduledAt: 'desc' }, take: 10,
        select: {
          id: true, scheduledAt: true, status: true, reason: true, durationMin: true, queueNumber: true, checkedInAt: true,
          doctor: { select: DOCTOR_REF },
          ...(CLINICAL.includes(actor.role) ? { visit: { select: { id: true, diagnosis: true } } } : {}),
        },
      }),
      CLINICAL.includes(actor.role)
        ? this.prisma.visit.findMany({
            where: { patientId: id }, orderBy: { createdAt: 'desc' }, take: 10,
            select: {
              id: true, createdAt: true, closedAt: true, status: true, chiefComplaint: true, diagnosis: true, icdCode: true, plan: true, followUpDate: true,
              temperatureC: true, pulse: true, systolic: true, diastolic: true, respiratoryRate: true, spo2: true, weightKg: true, heightCm: true,
              visitType: true, symptomDuration: true, painScore: true, bloodSugar: true, reviewOfSystems: true, secondaryDiagnosis: true, proceduresDone: true, patientAdvice: true, referredTo: true, referralReason: true,
              doctor: { select: DOCTOR_REF },
              prescriptions: { orderBy: { createdAt: 'asc' }, select: { id: true, drugName: true, dosage: true, frequency: true, duration: true } },
              labOrders: { orderBy: { createdAt: 'asc' }, select: { id: true, testName: true, result: true } },
            },
          })
        : Promise.resolve(undefined),
    ]);
    await this.audit.log({ userId: actor.id, branchId: patient.branchId, action: 'PATIENT_VIEWED', entity: 'Patient', entityId: patient.id, ip });
    return { ...forRole(actor.role, patient), appointments, visits };
  }

  async update(actor: AuthUser, id: string, dto: UpdatePatientDto, ip: string | null) {
    const existing = await this.prisma.patient.findFirst({ where: { id, ...scopeBranch(actor) } });
    if (!existing) throw new NotFoundException();
    const data: Prisma.PatientUncheckedUpdateInput = {};
    if (dto.fullName !== undefined) data.fullName = dto.fullName.trim();
    if (dto.fullNameAm !== undefined) data.fullNameAm = opt(dto.fullNameAm);
    if (dto.gender !== undefined) data.gender = dto.gender;
    if (dto.dateOfBirth !== undefined) data.dateOfBirth = parseDob(dto.dateOfBirth);
    if (dto.phone !== undefined) data.phone = normalizePhone(dto.phone);
    if (dto.nationalId !== undefined) data.nationalId = opt(dto.nationalId);
    if (dto.address !== undefined) data.address = opt(dto.address);
    if (dto.emergencyContactName !== undefined) data.emergencyContactName = opt(dto.emergencyContactName);
    if (dto.emergencyContactPhone !== undefined) data.emergencyContactPhone = normalizePhone(dto.emergencyContactPhone);
    if (dto.bloodGroup !== undefined) data.bloodGroup = dto.bloodGroup;
    if (dto.allergies !== undefined) data.allergies = opt(dto.allergies);
    if (dto.insuranceProvider !== undefined) data.insuranceProvider = opt(dto.insuranceProvider);
    if (dto.insuranceNumber !== undefined) data.insuranceNumber = opt(dto.insuranceNumber);
    for (const key of EXTRA_FIELDS) if (dto[key] !== undefined) data[key] = opt(dto[key]);
    if (CLINICAL.includes(actor.role)) for (const key of HISTORY_FIELDS) if (dto[key] !== undefined) data[key] = opt(dto[key]);
    const updated = await this.prisma.patient.update({ where: { id }, data });
    await this.audit.log({ userId: actor.id, branchId: existing.branchId, action: 'PATIENT_UPDATED', entity: 'Patient', entityId: id, ip, metadata: { fields: Object.keys(data) } });
    return forRole(actor.role, updated);
  }
}