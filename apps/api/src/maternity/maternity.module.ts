import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { DeliveryType, Gender, MaternityStatus, Role } from '@prisma/client';
import { IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { BILLING, CLINICAL } from '../common/role-groups';

class CreateMaternityDto {
  @IsUUID() patientId!: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) gravida?: number;
  @IsOptional() @IsInt() @Min(0) @Max(20) para?: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) edd?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

class AncDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @MinLength(2) @MaxLength(500) note!: string;
}

class DeliverDto {
  @IsEnum(DeliveryType) deliveryType!: DeliveryType;
  @IsString() @MinLength(2) @MaxLength(500) outcome!: string;
  @IsOptional() @IsString() @MaxLength(120) newbornName?: string;
  @IsOptional() @IsEnum(Gender) newbornGender?: Gender;
  @IsOptional() @IsNumber() @Min(0.3) @Max(8) birthWeightKg?: number;
  @IsOptional() @IsString() @MaxLength(40) apgarScore?: string;
}

class ImmunizationDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @MinLength(2) @MaxLength(120) vaccine!: string;
}

class BillDto {
  @IsOptional() @IsUUID() serviceItemId?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
}

@Controller('maternity')
class MaternityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly invoices: InvoicesService,
  ) {}

  @Roles(...CLINICAL, Role.ACCOUNTANT)
  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const cases = await this.prisma.maternityCase.findMany({
      where: scopeBranch(user),
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, bloodGroup: true, phone: true } } },
    });
    const invoiceIds = cases.map((c) => c.invoiceId).filter((v): v is string => !!v);
    const invMap = new Map(
      (invoiceIds.length
        ? await this.prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, number: true, status: true, total: true } })
        : []
      ).map((i) => [i.id, i]),
    );
    return {
      cases: cases.map((c) => ({ ...c, invoice: c.invoiceId ? invMap.get(c.invoiceId) ?? null : null })),
    };
  }

  @Roles(...CLINICAL)
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateMaternityDto) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, isActive: true, ...scopeBranch(user) } });
    if (!patient) throw new NotFoundException('Patient not found.');
    const created = await this.prisma.maternityCase.create({
      data: {
        branchId: patient.branchId,
        patientId: patient.id,
        gravida: dto.gravida ?? 1,
        para: dto.para ?? 0,
        edd: dto.edd ?? null,
        notes: dto.notes?.trim() || null,
        createdById: user.id,
      },
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true } } },
    });
    await this.audit.log({ userId: user.id, branchId: patient.branchId, action: 'MATERNITY_CASE_CREATED', entity: 'MaternityCase', entityId: created.id, ip: null });
    return created;
  }

  @Roles(...CLINICAL)
  @Post(':id/anc')
  async addAnc(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AncDto) {
    const c = await this.prisma.maternityCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!c) throw new NotFoundException('Maternity case not found.');
    const entry = `${dto.date}|${user.fullName.replaceAll('|', '/')}|${dto.note.trim().replaceAll('|', '/')}`;
    await this.prisma.maternityCase.update({ where: { id }, data: { ancVisits: { push: entry } } });
    await this.audit.log({ userId: user.id, branchId: c.branchId, action: 'ANC_VISIT_ADDED', entity: 'MaternityCase', entityId: id, ip: null });
    return { ok: true };
  }

  @Roles(...CLINICAL)
  @Post(':id/deliver')
  async deliver(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeliverDto) {
    const c = await this.prisma.maternityCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!c) throw new NotFoundException('Maternity case not found.');
    if (c.status !== 'ANC') throw new ConflictException('Delivery has already been recorded for this case.');
    const updated = await this.prisma.maternityCase.update({
      where: { id },
      data: {
        status: MaternityStatus.DELIVERED,
        deliveryDate: new Date(),
        deliveryType: dto.deliveryType,
        outcome: dto.outcome.trim(),
        newbornName: dto.newbornName?.trim() || null,
        newbornGender: dto.newbornGender ?? null,
        birthWeightKg: dto.birthWeightKg ?? null,
        apgarScore: dto.apgarScore?.trim() || null,
      },
    });
    await this.audit.log({ userId: user.id, branchId: c.branchId, action: 'DELIVERY_RECORDED', entity: 'MaternityCase', entityId: id, ip: null, metadata: { deliveryType: dto.deliveryType } });
    return updated;
  }

  @Roles(...CLINICAL)
  @Post(':id/immunization')
  async addImmunization(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ImmunizationDto) {
    const c = await this.prisma.maternityCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!c) throw new NotFoundException('Maternity case not found.');
    const entry = `${dto.date}|${dto.vaccine.trim().replaceAll('|', '/')}`;
    await this.prisma.maternityCase.update({
      where: { id },
      data: {
        immunizations: { push: entry },
        ...(c.status === 'DELIVERED' ? { status: MaternityStatus.POSTNATAL } : {}),
      },
    });
    await this.audit.log({ userId: user.id, branchId: c.branchId, action: 'IMMUNIZATION_RECORDED', entity: 'MaternityCase', entityId: id, ip: null, metadata: { vaccine: dto.vaccine } });
    return { ok: true };
  }

  @Roles(...BILLING)
  @Post(':id/bill')
  async bill(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BillDto) {
    const c = await this.prisma.maternityCase.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!c) throw new NotFoundException('Maternity case not found.');
    if (c.invoiceId) {
      const existing = await this.prisma.invoice.findUnique({ where: { id: c.invoiceId }, select: { status: true, number: true } });
      if (existing && existing.status !== 'VOID') throw new ConflictException(`This maternity case is already billed on ${existing.number}.`);
    }

    let lines: { serviceItemId?: string; description?: string; quantity: number; unitPrice?: number }[];
    if (dto.serviceItemId) {
      lines = [{ serviceItemId: dto.serviceItemId, quantity: 1 }];
    } else if (dto.amount && dto.amount > 0) {
      if (user.role === Role.RECEPTIONIST) throw new BadRequestException('Select a listed service item to bill.');
      lines = [{ description: `Maternity care (${c.deliveryType ?? c.status})`, quantity: 1, unitPrice: dto.amount }];
    } else {
      throw new BadRequestException('Select a service item or enter a maternity fee.');
    }

    const invoice = await this.invoices.create(
      user,
      { patientId: c.patientId, lines, notes: `Maternity G${c.gravida}P${c.para}` },
      null,
      true,
    );
    await this.prisma.maternityCase.update({ where: { id }, data: { invoiceId: invoice.id } });
    await this.audit.log({ userId: user.id, branchId: c.branchId, action: 'MATERNITY_BILLED', entity: 'MaternityCase', entityId: id, ip: null, metadata: { invoiceNumber: invoice.number } });
    return { invoiceId: invoice.id, number: invoice.number, total: invoice.total.toString() };
  }
}

@Module({ imports: [BillingModule], controllers: [MaternityController] })
export class MaternityModule {}
