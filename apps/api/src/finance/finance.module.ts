import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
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
  @IsOptional() @IsString() @MaxLength(240) description?: string;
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
    const invs = claims.length
      ? await this.prisma.invoice.findMany({
          where: { id: { in: claims.map((c) => c.invoiceId) } },
          select: { id: true, number: true, patient: { select: { fullName: true, mrn: true } } },
        })
      : [];
    const invMap = new Map(invs.map((i) => [i.id, i]));
    return {
      income,
      spent,
      net: income - spent,
      byMethod,
      expenses,
      claims: claims.map((c) => ({ ...c, number: invMap.get(c.invoiceId)?.number, patient: invMap.get(c.invoiceId)?.patient ?? null })),
    };
  }

  @Post('expenses')
  async expense(@CurrentUser() user: AuthUser, @Body() dto: ExpenseDto) {
    const branchId = targetBranch(user, dto.branchId);
    const row = await this.prisma.expense.create({
      data: { branchId, date: dto.date, category: dto.category.trim(), description: dto.description?.trim() || null, amount: dto.amount },
    });
    await this.audit.log({ userId: user.id, branchId, action: 'EXPENSE_ADDED', entity: 'Expense', entityId: row.id, ip: null, metadata: { category: row.category, amount: row.amount.toString() } });
    return row;
  }

  @Delete('expenses/:id')
  async removeExpense(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const row = await this.prisma.expense.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!row) throw new NotFoundException('Expense not found.');
    if (row.category === 'Payroll') throw new ConflictException('Payroll expenses are managed by HR and cannot be deleted here.');
    await this.prisma.expense.delete({ where: { id } });
    await this.audit.log({ userId: user.id, branchId: row.branchId, action: 'EXPENSE_DELETED', entity: 'Expense', entityId: id, ip: null, metadata: { category: row.category, amount: row.amount.toString() } });
    return { ok: true };
  }

  @Post('claims')
  async claim(@CurrentUser() user: AuthUser, @Body() dto: ClaimDto) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id: dto.invoiceId, status: { not: 'VOID' }, ...scopeBranch(user) } });
    if (!invoice) throw new NotFoundException('Invoice not found.');
    if (dto.amount > Number(invoice.total) - Number(invoice.paidAmount)) throw new BadRequestException('The claim is more than the unpaid balance.');
    if (await this.prisma.claim.findUnique({ where: { invoiceId: invoice.id } })) throw new ConflictException('This invoice already has a claim.');
    const created = await this.prisma.claim.create({ data: { invoiceId: dto.invoiceId, insurer: dto.insurer.trim(), amount: dto.amount, branchId: invoice.branchId } });
    await this.audit.log({ userId: user.id, branchId: invoice.branchId, action: 'CLAIM_CREATED', entity: 'Claim', entityId: created.id, ip: null, metadata: { invoiceNumber: invoice.number, insurer: created.insurer, amount: created.amount.toString() } });
    return created;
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
        await this.invoices.pay(user, claim.invoiceId, { amount: Number(claim.amount), method: 'INSURANCE', reference: claim.insurer }, null);
      } catch (e) {
        await this.prisma.claim.update({ where: { id }, data: { status: from } });
        throw e;
      }
    }
    await this.audit.log({ userId: user.id, branchId: claim.branchId, action: `CLAIM_${dto.status}`, entity: 'Claim', entityId: id, ip: null });
    return { ok: true };
  }
}

@Module({ imports: [BillingModule], controllers: [FinanceController] })
export class FinanceModule {}
