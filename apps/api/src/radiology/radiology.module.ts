import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ImagingModality, ImagingStatus, Prisma, Role } from '@prisma/client';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BillingModule } from '../billing/billing.module';
import { InvoicesService } from '../billing/invoices.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { ADMINS, BILLING, CLINICAL } from '../common/role-groups';

class CreateOrderDto {
  @IsUUID() patientId!: string;
  @IsOptional() @IsUUID() visitId?: string;
  @IsEnum(ImagingModality) modality!: ImagingModality;
  @IsString() @MinLength(2) @MaxLength(160) bodyPart!: string;
  @IsOptional() @IsString() @MaxLength(1000) clinicalNotes?: string;
}

class ReportDto {
  @IsString() @MinLength(3) @MaxLength(4000) report!: string;
}

class StatusDto {
  @IsEnum(ImagingStatus) status!: ImagingStatus;
}

class BillDto {
  @IsOptional() @IsUUID() serviceItemId?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
}

@Controller('radiology')
class RadiologyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly invoices: InvoicesService,
  ) {}

  @Roles(...CLINICAL, Role.LAB_TECHNICIAN, Role.RECEPTIONIST, Role.ACCOUNTANT)
  @Get()
  async list(@CurrentUser() user: AuthUser, @Query('status') status?: string, @Query('modality') modality?: string) {
    const where: Prisma.RadiologyOrderWhereInput = { ...scopeBranch(user) };
    if (status && (Object.values(ImagingStatus) as string[]).includes(status)) where.status = status as ImagingStatus;
    if (modality && (Object.values(ImagingModality) as string[]).includes(modality)) where.modality = modality as ImagingModality;

    const orders = await this.prisma.radiologyOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true, gender: true, dateOfBirth: true } } },
    });

    const invoiceIds = orders.map((o) => o.invoiceId).filter((v): v is string => !!v);
    const invMap = new Map(
      (invoiceIds.length
        ? await this.prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, number: true, status: true, total: true } })
        : []
      ).map((i) => [i.id, i]),
    );

    const allInBranch = await this.prisma.radiologyOrder.findMany({ where: scopeBranch(user), select: { status: true } });
    const counts = {
      ORDERED: allInBranch.filter((o) => o.status === 'ORDERED').length,
      IN_PROGRESS: allInBranch.filter((o) => o.status === 'IN_PROGRESS').length,
      REPORTED: allInBranch.filter((o) => o.status === 'REPORTED').length,
    };

    return {
      orders: orders.map((o) => ({ ...o, invoice: o.invoiceId ? invMap.get(o.invoiceId) ?? null : null })),
      counts,
    };
  }

  @Roles(...ADMINS, Role.DOCTOR)
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    const patient = await this.prisma.patient.findFirst({ where: { id: dto.patientId, isActive: true, ...scopeBranch(user) } });
    if (!patient) throw new NotFoundException('Patient not found.');
    if (dto.visitId) {
      const visit = await this.prisma.visit.findFirst({ where: { id: dto.visitId, patientId: patient.id } });
      if (!visit) throw new BadRequestException('Visit does not belong to this patient.');
    }
    const created = await this.prisma.radiologyOrder.create({
      data: {
        branchId: patient.branchId,
        patientId: patient.id,
        visitId: dto.visitId ?? null,
        modality: dto.modality,
        bodyPart: dto.bodyPart.trim(),
        clinicalNotes: dto.clinicalNotes?.trim() || null,
        createdById: user.id,
      },
      include: { patient: { select: { id: true, mrn: true, fullName: true, fullNameAm: true } } },
    });
    await this.audit.log({
      userId: user.id,
      branchId: patient.branchId,
      action: 'RADIOLOGY_ORDER_CREATED',
      entity: 'RadiologyOrder',
      entityId: created.id,
      ip: null,
      metadata: { modality: created.modality, bodyPart: created.bodyPart },
    });
    return created;
  }

  @Roles(...ADMINS, Role.DOCTOR, Role.LAB_TECHNICIAN)
  @Patch(':id/status')
  async updateStatus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    const order = await this.prisma.radiologyOrder.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!order) throw new NotFoundException('Radiology order not found.');
    if (order.status === 'REPORTED' || order.status === 'CANCELLED') {
      throw new ConflictException('Completed or cancelled orders cannot change status.');
    }
    if (dto.status === 'REPORTED') {
      throw new BadRequestException('Use the report endpoint to complete an order with findings.');
    }
    const updated = await this.prisma.radiologyOrder.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log({ userId: user.id, branchId: order.branchId, action: `RADIOLOGY_${dto.status}`, entity: 'RadiologyOrder', entityId: id, ip: null });
    return updated;
  }

  @Roles(...ADMINS, Role.DOCTOR, Role.LAB_TECHNICIAN)
  @Post(':id/report')
  async report(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReportDto) {
    const order = await this.prisma.radiologyOrder.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!order) throw new NotFoundException('Radiology order not found.');
    if (order.status === 'CANCELLED') throw new ConflictException('Cannot report a cancelled order.');
    if (order.status === 'REPORTED') throw new ConflictException('This order already has a report.');
    const updated = await this.prisma.radiologyOrder.update({
      where: { id },
      data: { status: ImagingStatus.REPORTED, report: dto.report.trim(), reportedBy: user.fullName, reportedAt: new Date() },
    });
    await this.audit.log({ userId: user.id, branchId: order.branchId, action: 'RADIOLOGY_REPORTED', entity: 'RadiologyOrder', entityId: id, ip: null, metadata: { modality: order.modality } });
    return updated;
  }

  @Roles(...BILLING)
  @Post(':id/bill')
  async bill(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BillDto) {
    const order = await this.prisma.radiologyOrder.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!order) throw new NotFoundException('Radiology order not found.');
    if (order.status === 'CANCELLED') throw new ConflictException('Cannot bill a cancelled order.');
    if (order.invoiceId) {
      const existing = await this.prisma.invoice.findUnique({ where: { id: order.invoiceId }, select: { status: true, number: true } });
      if (existing && existing.status !== 'VOID') throw new ConflictException(`This order is already billed on ${existing.number}.`);
    }

    let lines: { serviceItemId?: string; description?: string; quantity: number; unitPrice?: number }[];
    if (dto.serviceItemId) {
      lines = [{ serviceItemId: dto.serviceItemId, quantity: 1 }];
    } else if (dto.amount && dto.amount > 0) {
      if (user.role === Role.RECEPTIONIST) throw new BadRequestException('Select a listed service item to bill.');
      lines = [{ description: `Radiology ${order.modality}: ${order.bodyPart}`, quantity: 1, unitPrice: dto.amount }];
    } else {
      const matched = await this.prisma.serviceItem.findFirst({
        where: { isActive: true, name: { contains: order.modality, mode: 'insensitive' } },
      });
      if (!matched) throw new BadRequestException('Select a service item or enter an imaging fee.');
      lines = [{ serviceItemId: matched.id, quantity: 1 }];
    }

    const invoice = await this.invoices.create(
      user,
      { patientId: order.patientId, visitId: order.visitId ?? undefined, lines, notes: `Imaging: ${order.modality} - ${order.bodyPart}` },
      null,
      true,
    );
    await this.prisma.radiologyOrder.update({ where: { id }, data: { invoiceId: invoice.id } });
    await this.audit.log({ userId: user.id, branchId: order.branchId, action: 'RADIOLOGY_BILLED', entity: 'RadiologyOrder', entityId: id, ip: null, metadata: { invoiceNumber: invoice.number } });
    return { invoiceId: invoice.id, number: invoice.number, total: invoice.total.toString() };
  }
}

@Module({ imports: [BillingModule], controllers: [RadiologyController] })
export class RadiologyModule {}
