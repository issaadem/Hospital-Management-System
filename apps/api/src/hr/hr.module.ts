import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsIn, IsNumber, IsString, IsUUID, Matches, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { ADMINS } from '../common/role-groups';
import { payslip } from './payroll';

class SalaryDto {
  @IsUUID() userId!: string;
  @IsNumber() @Min(1) basic!: number;
  @IsNumber() @Min(0) allowance!: number;
}
class EntryDto {
  @IsUUID() userId!: string;
  @IsIn(['SHIFT', 'LEAVE']) kind!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @MinLength(2) detail!: string;
}
class RunDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
}

@Roles(...ADMINS, Role.HR_OFFICER)
@Controller('hr')
class HrController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private staff(user: AuthUser, includeInactive = false) {
    return this.prisma.user.findMany({
      where: {
        ...(includeInactive ? {} : { isActive: true }),
        role: { not: Role.PATIENT },
        branchId: { not: null },
        AND: scopeBranch(user),
      },
      select: { id: true, fullName: true, role: true, branchId: true, isActive: true },
      orderBy: { fullName: 'asc' },
    });
  }

  private async member(user: AuthUser, id: string) {
    const found = (await this.staff(user, false)).find((s) => s.id === id);
    if (!found) throw new NotFoundException('Active staff member not found.');
    return found;
  }

  @Get()
  async overview(@CurrentUser() user: AuthUser, @Query('month') month: string) {
    const [activeStaff, allStaff] = await Promise.all([this.staff(user, false), this.staff(user, true)]);
    const allIds = allStaff.map((s) => s.id);
    const where = { userId: { in: allIds } };
    const [salaries, payslips, entries] = await Promise.all([
      this.prisma.salary.findMany({ where }),
      this.prisma.payslip.findMany({ where: { ...where, month: month ?? '' } }),
      this.prisma.staffEntry.findMany({ where, orderBy: { date: 'desc' }, take: 100 }),
    ]);
    return { staff: activeStaff, allStaff, salaries, payslips, entries };
  }

  @Post('salary')
  async salary(@CurrentUser() user: AuthUser, @Body() dto: SalaryDto) {
    const m = await this.member(user, dto.userId);
    await this.prisma.salary.upsert({ where: { userId: dto.userId }, create: dto, update: dto });
    await this.audit.log({ userId: user.id, branchId: m.branchId, action: 'SALARY_SET', entity: 'User', entityId: m.id, ip: null });
    return { ok: true };
  }

  @Post('entries')
  async entry(@CurrentUser() user: AuthUser, @Body() dto: EntryDto) {
    const m = await this.member(user, dto.userId);
    return this.prisma.staffEntry.create({ data: { ...dto, detail: dto.detail.trim(), branchId: m.branchId!, status: dto.kind === 'LEAVE' ? 'PENDING' : 'SET' } });
  }

  @Post('entries/:id/:decision')
  async decide(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('decision') decision: string) {
    if (decision !== 'APPROVED' && decision !== 'REJECTED') throw new BadRequestException('Unknown decision.');
    const existing = await this.prisma.staffEntry.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Entry not found.');
    const res = await this.prisma.staffEntry.updateMany({ where: { id, status: 'PENDING' }, data: { status: decision } });
    if (!res.count) throw new ConflictException('This request was already decided.');
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: `STAFF_LEAVE_${decision}`, entity: 'StaffEntry', entityId: id, ip: null });
    return { ok: true };
  }

  @Delete('entries/:id')
  async removeEntry(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const existing = await this.prisma.staffEntry.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Entry not found.');
    if (existing.status === 'APPROVED') throw new ConflictException('Approved leave cannot be deleted.');
    await this.prisma.staffEntry.delete({ where: { id } });
    return { ok: true };
  }

  // Creates each missing payslip once and records its cost as a labeled finance expense.
  @Post('payroll')
  async run(@CurrentUser() user: AuthUser, @Body() dto: RunDto) {
    const staff = await this.staff(user, false);
    const salaries = await this.prisma.salary.findMany({ where: { userId: { in: staff.map((s) => s.id) } } });
    let count = 0;
    for (const s of salaries) {
      const member = staff.find((m) => m.id === s.userId)!;
      const branchId = member.branchId!;
      const slip = payslip(Number(s.basic), Number(s.allowance));
      await this.prisma.$transaction(async (tx) => {
        const made = await tx.payslip.createMany({ data: [{ userId: s.userId, branchId, month: dto.month, ...slip }], skipDuplicates: true });
        if (!made.count) return;
        await tx.expense.create({
          data: { branchId, date: `${dto.month}-28`, category: 'Payroll', description: `Payroll ${dto.month} - ${member.fullName}`, amount: slip.gross + slip.employerPension },
        });
        count++;
      });
    }
    if (!count) throw new BadRequestException('No new payslips. Set salaries first, or this month is already done.');
    await this.audit.log({ userId: user.id, branchId: user.branchId, action: 'PAYROLL_RUN', entity: 'Payslip', ip: null, metadata: { month: dto.month, count } });
    return { count };
  }
}

@Module({ controllers: [HrController] })
export class HrModule {}
