import { Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { EquipmentStatus, MaintenanceStatus, Prisma, Role } from '@prisma/client';
import { IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { todayAddis } from '../common/addis-time';
import { ADMINS, STAFF } from '../common/role-groups';

class CreateEquipmentDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsString() @MinLength(2) @MaxLength(40) assetTag!: string;
  @IsString() @MinLength(2) @MaxLength(140) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @MinLength(2) @MaxLength(80) department!: string;
  @IsOptional() @IsString() @MaxLength(80) serialNumber?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) warrantyUntil?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) lastServiceAt?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) nextServiceAt?: string;
  @IsOptional() @IsEnum(EquipmentStatus) status?: EquipmentStatus;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

class UpdateEquipmentDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(140) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) department?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) warrantyUntil?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) lastServiceAt?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) nextServiceAt?: string;
  @IsOptional() @IsEnum(EquipmentStatus) status?: EquipmentStatus;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

class CreateTicketDto {
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) priority?: string;
  @IsOptional() @IsString() @MaxLength(120) assignedTo?: string;
}

class UpdateTicketDto {
  @IsOptional() @IsEnum(MaintenanceStatus) status?: MaintenanceStatus;
  @IsOptional() @IsString() @MaxLength(120) assignedTo?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) cost?: number;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

@Controller('equipment')
class EquipmentController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Roles(...STAFF)
  @Get()
  async list(@CurrentUser() user: AuthUser, @Query('status') status?: string, @Query('q') q?: string) {
    const where: Prisma.EquipmentWhereInput = { ...scopeBranch(user) };
    if (status && (Object.values(EquipmentStatus) as string[]).includes(status)) where.status = status as EquipmentStatus;
    const term = q?.trim();
    if (term) {
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { assetTag: { contains: term, mode: 'insensitive' } },
        { department: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
      ];
    }
    const items = await this.prisma.equipment.findMany({
      where,
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      include: { tickets: { orderBy: { reportedAt: 'desc' }, take: 5 } },
    });
    const all = await this.prisma.equipment.findMany({ where: scopeBranch(user), select: { status: true, nextServiceAt: true } });
    const today = todayAddis();
    const soonDate = new Date(Date.now() + 33 * 86_400_000).toISOString().slice(0, 10);
    const openTickets = await this.prisma.maintenanceTicket.count({ where: { status: { not: 'RESOLVED' }, equipment: scopeBranch(user) } });
    const counts = {
      total: all.length,
      operational: all.filter((e) => e.status === 'OPERATIONAL').length,
      maintenance: all.filter((e) => e.status === 'MAINTENANCE' || e.status === 'OUT_OF_SERVICE').length,
      serviceDue: all.filter((e) => e.nextServiceAt && e.nextServiceAt <= soonDate && e.status !== 'RETIRED').length,
      overdue: all.filter((e) => e.nextServiceAt && e.nextServiceAt < today && e.status !== 'RETIRED').length,
      openTickets,
    };
    return { items, counts };
  }

  @Roles(...ADMINS, Role.ACCOUNTANT, Role.LAB_TECHNICIAN, Role.PHARMACIST)
  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateEquipmentDto) {
    const branchId = targetBranch(user, dto.branchId);
    try {
      const created = await this.prisma.equipment.create({
        data: {
          branchId,
          assetTag: dto.assetTag.trim().toUpperCase(),
          name: dto.name.trim(),
          category: dto.category.trim(),
          department: dto.department.trim(),
          serialNumber: dto.serialNumber?.trim() || null,
          warrantyUntil: dto.warrantyUntil ?? null,
          lastServiceAt: dto.lastServiceAt ?? null,
          nextServiceAt: dto.nextServiceAt ?? null,
          status: dto.status ?? EquipmentStatus.OPERATIONAL,
          notes: dto.notes?.trim() || null,
        },
        include: { tickets: true },
      });
      await this.audit.log({ userId: user.id, branchId, action: 'EQUIPMENT_CREATED', entity: 'Equipment', entityId: created.id, ip: null, metadata: { assetTag: created.assetTag } });
      return created;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('An asset with this tag already exists.');
      }
      throw e;
    }
  }

  @Roles(...ADMINS, Role.ACCOUNTANT, Role.LAB_TECHNICIAN, Role.PHARMACIST)
  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEquipmentDto) {
    const existing = await this.prisma.equipment.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Equipment not found.');
    const data: Prisma.EquipmentUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.department !== undefined) data.department = dto.department.trim();
    if (dto.warrantyUntil !== undefined) data.warrantyUntil = dto.warrantyUntil;
    if (dto.lastServiceAt !== undefined) data.lastServiceAt = dto.lastServiceAt;
    if (dto.nextServiceAt !== undefined) data.nextServiceAt = dto.nextServiceAt;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.notes !== undefined) data.notes = dto.notes.trim() || null;
    const updated = await this.prisma.equipment.update({ where: { id }, data });
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: 'EQUIPMENT_UPDATED', entity: 'Equipment', entityId: id, ip: null, metadata: { status: updated.status } });
    return updated;
  }

  @Roles(...STAFF)
  @Post(':id/tickets')
  async addTicket(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateTicketDto) {
    const eq = await this.prisma.equipment.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!eq) throw new NotFoundException('Equipment not found.');
    const ticket = await this.prisma.$transaction(async (tx) => {
      const t = await tx.maintenanceTicket.create({
        data: {
          equipmentId: id,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          priority: dto.priority ?? 'MEDIUM',
          assignedTo: dto.assignedTo?.trim() || null,
        },
      });
      if (eq.status === 'OPERATIONAL' && (dto.priority === 'HIGH' || dto.priority === 'CRITICAL')) {
        await tx.equipment.update({ where: { id }, data: { status: EquipmentStatus.MAINTENANCE } });
      }
      return t;
    });
    await this.audit.log({ userId: user.id, branchId: eq.branchId, action: 'MAINTENANCE_TICKET_OPENED', entity: 'MaintenanceTicket', entityId: ticket.id, ip: null, metadata: { assetTag: eq.assetTag, priority: ticket.priority } });
    return ticket;
  }

  @Roles(...ADMINS, Role.ACCOUNTANT, Role.LAB_TECHNICIAN, Role.PHARMACIST)
  @Patch('tickets/:ticketId')
  async updateTicket(@CurrentUser() user: AuthUser, @Param('ticketId', ParseUUIDPipe) ticketId: string, @Body() dto: UpdateTicketDto) {
    const ticket = await this.prisma.maintenanceTicket.findFirst({ where: { id: ticketId, equipment: scopeBranch(user) }, include: { equipment: true } });
    if (!ticket) throw new NotFoundException('Maintenance ticket not found.');
    const data: Prisma.MaintenanceTicketUpdateInput = {};
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'RESOLVED' && !ticket.resolvedAt) data.resolvedAt = new Date();
    }
    if (dto.assignedTo !== undefined) data.assignedTo = dto.assignedTo.trim() || null;
    if (dto.cost !== undefined) data.cost = new Prisma.Decimal(dto.cost);
    if (dto.description !== undefined) data.description = dto.description.trim() || null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const t = await tx.maintenanceTicket.update({ where: { id: ticketId }, data });
      if (dto.status === 'RESOLVED') {
        const remaining = await tx.maintenanceTicket.count({ where: { equipmentId: ticket.equipmentId, status: { not: 'RESOLVED' } } });
        if (remaining === 0 && ticket.equipment.status === 'MAINTENANCE') {
          await tx.equipment.update({ where: { id: ticket.equipmentId }, data: { status: EquipmentStatus.OPERATIONAL, lastServiceAt: todayAddis() } });
        }
      }
      return t;
    });
    await this.audit.log({ userId: user.id, branchId: ticket.equipment.branchId, action: 'MAINTENANCE_TICKET_UPDATED', entity: 'MaintenanceTicket', entityId: ticketId, ip: null, metadata: { status: updated.status } });
    return updated;
  }
}

@Module({ controllers: [EquipmentController] })
export class EquipmentModule {}
