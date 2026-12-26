import { Controller, Get, Module } from '@nestjs/common';
import { AppointmentStatus, InvoiceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { dayRange, todayAddis } from '../common/addis-time';
import { BILLING, STAFF } from '../common/role-groups';

@Controller('stats')
export class StatsController {
  constructor(private readonly prisma: PrismaService) {}

  @Roles(...STAFF)
  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const scope = scopeBranch(user);
    const { start, end } = dayRange(todayAddis());
    const today = { gte: start, lt: end };
    const [patientsTotal, appointmentsToday, waitingNow, unpaidInvoices] = await Promise.all([
      this.prisma.patient.count({ where: { ...scope, isActive: true } }),
      this.prisma.appointment.count({ where: { ...scope, scheduledAt: today, status: { not: AppointmentStatus.CANCELLED } } }),
      this.prisma.appointment.count({ where: { ...scope, scheduledAt: today, status: AppointmentStatus.CHECKED_IN } }),
      this.prisma.invoice.count({ where: { ...scope, status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID] } } }),
    ]);
    let collectedToday: string | null = null;
    if (BILLING.includes(user.role)) {
      const agg = await this.prisma.payment.aggregate({ where: { createdAt: today, invoice: { status: { not: InvoiceStatus.VOID }, ...scope } }, _sum: { amount: true } });
      collectedToday = (agg._sum.amount ?? 0).toString();
    }
    return { patientsTotal, appointmentsToday, waitingNow, unpaidInvoices, collectedToday };
  }
}

@Module({ controllers: [StatsController] })
export class StatsModule {}