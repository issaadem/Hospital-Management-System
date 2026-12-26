import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { dayRange, isValidDate } from '../common/addis-time';
import { ADMINS } from '../common/role-groups';

class ExpenseDto {
  @IsOptional() @IsUUID() branchId?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @MinLength(2) category!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
}
class ClaimDto {
  @IsUUID() invoiceId!: string;
  @IsString() @MinLength(2) insurer!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
}
class StatusDto {
  @IsIn(['APPROVED', 'REJECTED', 'PAID']) status!: string;
}

@Roles(...ADMINS, Role.ACCOUNTANT)
@Controller('finance')
class FinanceController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly invoices: InvoicesService) {}

  @Get()
  async summary(@CurrentUser() user: AuthUser, @Query('from') from: string, @Query('to') to: string) {
    if (!isValidDate(from ?? '') || !isValidDate(to ?? '')) throw new BadRequestException('from and to must be YYYY-MM-DD.');
    const payments = await this.prisma.payment.findMany({
      where: { createdAt: { gte: dayRange(from).start, lt: dayRange(to).end }, invoice: { status: { not: 'VOID' }, ...scopeBranch(user) } },
    });
    const expenses = await this.prisma.expense.findMany({ where: { date: { gte: from, lte: to }, ...scopeBranch(user) }, orderBy: { date: 'desc' } });
    const byMethod: Record<string, number> = {};
    for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + Number(p.amount);
    const income = payments.reduce((n, p) => n + Number(p.amount), 0);
    const spent = expenses.reduce((n, e) => n + Number(e.amount), 0);
    const claims = await this.prisma.claim.findMany({ where: scopeBranch(user) });
    const numbers = await this.prisma.invoice.findMany({ where: { id: { in: claims.map((c) => c.invoiceId) } }, select: { id: true, number: true } });
    return { income, spent, net: income - spent, byMethod, expenses, claims: claims.map((c) => ({ ...c, number: numbers.find((i) => i.id === c.invoiceId)?.number })) };
  }

  @Post('expenses')
  async expense(@CurrentUser() user: AuthUser, @Body() dto: ExpenseDto) {
    const branchId = targetBranch(user, dto.branchId);
    const row = await this.prisma.expense.create({ data: { ...dto, branchId } });
    await this.audit.log({ userId: user.id, branchId, action: 'EXPENSE_ADDED', entity: 'Expense', entityId: row.id, ip: null });
    return row;
  }

  @Post('claims')
  async claim(@CurrentUser() user: AuthUser, @Body() dto: ClaimDto) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id: dto.invoiceId, status: { not: 'VOID' }, ...scopeBranch(user) } });
    if (!invoice) throw new NotFoundException('Invoice not found.');
    if (dto.amount > Number(invoice.total) - Number(invoice.paidAmount)) throw new BadRequestException('The claim is more than the unpaid balance.');
    if (await this.prisma.claim.findUnique({ where: { invoiceId: invoice.id } })) throw new ConflictException('This invoice already has a claim.');
    return this.prisma.claim.create({ data: { ...dto, branchId: invoice.branchId } });
  }

  // Marking a claim PAID also records an insurance payment on the invoice.
  @Post('claims/:id')
  async status(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    const claim = await this.prisma.claim.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!claim) throw new NotFoundException('Claim not found.');
    const from = dto.status === 'PAID' ? 'APPROVED' : 'SUBMITTED';
    const moved = await this.prisma.claim.updateMany({ where: { id, status: from }, data: { status: dto.status } });
    if (!moved.count) throw new ConflictException(`Only a ${from.toLowerCase()} claim can be changed to ${dto.status.toLowerCase()}.`);
    if (dto.status === 'PAID') {
      try {
        await this.invoices.pay(user, claim.invoiceId, { amount: Number(claim.amount), method: 'INSURANCE' }, null);
      } catch (e) {
        await this.prisma.claim.update({ where: { id }, data: { status: from } });
        throw e;
      }
    }
    return { ok: true };
  }
}

@Module({ controllers: [FinanceController], providers: [InvoicesService] })
export class FinanceModule {}
