import { Controller, Get, Module, Query } from '@nestjs/common';
import { AppointmentStatus, EmergencyStatus, InvoiceStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { addisDateOf, dayRange, todayAddis } from '../common/addis-time';
import { ADMINS } from '../common/role-groups';

function shiftDay(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

const CLOSED_ER: EmergencyStatus[] = [EmergencyStatus.ADMITTED, EmergencyStatus.TRANSFERRED, EmergencyStatus.DISCHARGED];

@Roles(...ADMINS, Role.ACCOUNTANT, Role.HR_OFFICER, Role.DOCTOR)
@Controller('analytics')
class AnalyticsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async overview(@CurrentUser() user: AuthUser, @Query('days') rawDays?: string) {
    const days = Math.min(Math.max(parseInt(rawDays ?? '14', 10) || 14, 7), 90);
    const today = todayAddis();
    const startDate = shiftDay(today, -(days - 1));
    const rangeStart = dayRange(startDate).start;
    const rangeEnd = dayRange(today).end;
    const scope = scopeBranch(user);

    const [
      beds,
      activeAdmissions,
      activeEmergency,
      appointments,
      visits,
      erCases,
      payments,
      expenses,
      unpaidInvoices,
      doctors,
    ] = await Promise.all([
      this.prisma.bed.findMany({ where: scope }),
      this.prisma.admission.findMany({ where: { ...scope, dischargedAt: null }, select: { bedId: true } }),
      this.prisma.emergencyCase.findMany({ where: { ...scope, status: { notIn: CLOSED_ER } }, select: { triageLevel: true } }),
      this.prisma.appointment.findMany({
        where: { ...scope, scheduledAt: { gte: rangeStart, lt: rangeEnd } },
        select: { scheduledAt: true, status: true, doctorId: true },
      }),
      this.prisma.visit.findMany({
        where: { ...scope, createdAt: { gte: rangeStart, lt: rangeEnd } },
        select: { createdAt: true, doctorId: true },
      }),
      this.prisma.emergencyCase.findMany({
        where: { ...scope, arrivedAt: { gte: rangeStart, lt: rangeEnd } },
        select: { arrivedAt: true },
      }),
      this.prisma.payment.findMany({
        where: { createdAt: { gte: rangeStart, lt: rangeEnd }, invoice: { status: { not: InvoiceStatus.VOID }, ...scope } },
        select: { createdAt: true, amount: true, method: true },
      }),
      this.prisma.expense.findMany({
        where: { ...scope, date: { gte: startDate, lte: today } },
        select: { date: true, amount: true },
      }),
      this.prisma.invoice.findMany({
        where: { ...scope, status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } },
        select: { total: true, paidAmount: true },
      }),
      this.prisma.doctorProfile.findMany({
        where: scope,
        select: { id: true, specialty: true, user: { select: { fullName: true, fullNameAm: true } } },
      }),
    ]);

    // Build daily buckets
    const buckets = new Map<string, { date: string; appointments: number; visits: number; emergency: number; revenue: number; expenses: number }>();
    for (let i = 0; i < days; i++) {
      const date = shiftDay(startDate, i);
      buckets.set(date, { date, appointments: 0, visits: 0, emergency: 0, revenue: 0, expenses: 0 });
    }

    const apptStatus = new Map<string, number>();
    const docCompleted = new Map<string, number>();
    for (const a of appointments) {
      apptStatus.set(a.status, (apptStatus.get(a.status) ?? 0) + 1);
      if (a.status !== AppointmentStatus.CANCELLED) {
        const b = buckets.get(addisDateOf(a.scheduledAt));
        if (b) b.appointments++;
      }
      if (a.status === AppointmentStatus.COMPLETED) docCompleted.set(a.doctorId, (docCompleted.get(a.doctorId) ?? 0) + 1);
    }

    const docVisits = new Map<string, number>();
    for (const v of visits) {
      const b = buckets.get(addisDateOf(v.createdAt));
      if (b) b.visits++;
      docVisits.set(v.doctorId, (docVisits.get(v.doctorId) ?? 0) + 1);
    }

    for (const e of erCases) {
      const b = buckets.get(addisDateOf(e.arrivedAt));
      if (b) b.emergency++;
    }

    const methodMap = new Map<string, number>();
    let totalRevenue = 0;
    for (const p of payments) {
      const amt = Number(p.amount);
      totalRevenue += amt;
      const b = buckets.get(addisDateOf(p.createdAt));
      if (b) b.revenue += amt;
      methodMap.set(p.method, (methodMap.get(p.method) ?? 0) + amt);
    }

    let totalExpenses = 0;
    for (const ex of expenses) {
      const amt = Number(ex.amount);
      totalExpenses += amt;
      const b = buckets.get(ex.date);
      if (b) b.expenses += amt;
    }

    // Bed occupancy by ward
    const occupiedSet = new Set(activeAdmissions.map((a) => a.bedId));
    const wardMap = new Map<string, { ward: string; total: number; occupied: number; free: number }>();
    for (const bed of beds) {
      const row = wardMap.get(bed.ward) ?? { ward: bed.ward, total: 0, occupied: 0, free: 0 };
      row.total++;
      if (occupiedSet.has(bed.id)) row.occupied++;
      else row.free++;
      wardMap.set(bed.ward, row);
    }

    const totalBeds = beds.length;
    const occupiedBeds = activeAdmissions.length;
    const freeBeds = Math.max(0, totalBeds - occupiedBeds);
    const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    const outstandingBalance = unpaidInvoices.reduce((s, i) => s + Math.max(0, Number(i.total) - Number(i.paidAmount)), 0);

    const doctorWorkload = doctors
      .map((d) => ({
        id: d.id,
        name: d.user.fullName,
        nameAm: d.user.fullNameAm,
        specialty: d.specialty,
        visits: docVisits.get(d.id) ?? 0,
        completedAppointments: docCompleted.get(d.id) ?? 0,
      }))
      .sort((a, b) => b.visits - a.visits || b.completedAppointments - a.completedAppointments);

    const triage = {
      RED: activeEmergency.filter((e) => e.triageLevel === 'RED').length,
      YELLOW: activeEmergency.filter((e) => e.triageLevel === 'YELLOW').length,
      GREEN: activeEmergency.filter((e) => e.triageLevel === 'GREEN').length,
      totalActive: activeEmergency.length,
    };

    const daily = [...buckets.values()].map((r) => ({
      ...r,
      revenue: Math.round(r.revenue * 100) / 100,
      expenses: Math.round(r.expenses * 100) / 100,
    }));

    return {
      range: { days, from: startDate, to: today },
      kpis: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        netIncome: Math.round((totalRevenue - totalExpenses) * 100) / 100,
        totalVisits: visits.length,
        totalAppointments: appointments.filter((a) => a.status !== AppointmentStatus.CANCELLED).length,
        totalEmergency: erCases.length,
        unpaidInvoices: unpaidInvoices.length,
        outstandingBalance: Math.round(outstandingBalance * 100) / 100,
      },
      occupancy: { totalBeds, occupiedBeds, freeBeds, occupancyRate, byWard: [...wardMap.values()].sort((a, b) => a.ward.localeCompare(b.ward)) },
      triage,
      daily,
      byMethod: [...methodMap.entries()].map(([method, amount]) => ({ method, amount: Math.round(amount * 100) / 100 })),
      appointmentStatus: [...apptStatus.entries()].map(([status, count]) => ({ status, count })),
      doctorWorkload,
    };
  }
}

@Module({ controllers: [AnalyticsController] })
export class AnalyticsModule {}
