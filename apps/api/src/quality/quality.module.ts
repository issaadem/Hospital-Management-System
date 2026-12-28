import { Body, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IncidentSeverity, IncidentStatus, Prisma, Role } from '@prisma/client';
import { IsEnum, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch, targetBranch } from '../common/scope';
import { ADMINS, STAFF } from '../common/role-groups';

class CreateIncidentDto {
  @IsOptional() @IsUUID() branchId?: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @IsString() @MinLength(5) @MaxLength(2000) description!: string;
  @IsOptional() @IsEnum(IncidentSeverity) severity?: IncidentSeverity;
  @IsOptional() @IsString() @MaxLength(120) location?: string;
  @IsOptional() @IsISO8601() occurredAt?: string;
}

class UpdateIncidentDto {
  @IsOptional() @IsEnum(IncidentStatus) status?: IncidentStatus;
  @IsOptional() @IsEnum(IncidentSeverity) severity?: IncidentSeverity;
  @IsOptional() @IsString() @MaxLength(2000) actionTaken?: string;
}

@Controller('quality')
class QualityController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Roles(...STAFF)
  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('q') q?: string,
  ) {
    const where: Prisma.QualityIncidentWhereInput = { ...scopeBranch(user) };
    if (status && (Object.values(IncidentStatus) as string[]).includes(status)) where.status = status as IncidentStatus;
    if (severity && (Object.values(IncidentSeverity) as string[]).includes(severity)) where.severity = severity as IncidentSeverity;
    const term = q?.trim();
    if (term) {
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { location: { contains: term, mode: 'insensitive' } },
      ];
    }
    const [incidents, all] = await Promise.all([
      this.prisma.qualityIncident.findMany({ where, orderBy: { occurredAt: 'desc' }, take: 150 }),
      this.prisma.qualityIncident.findMany({ where: scopeBranch(user), select: { status: true, severity: true } }),
    ]);
    const counts = {
      total: all.length,
      open: all.filter((i) => i.status === 'OPEN').length,
      underReview: all.filter((i) => i.status === 'UNDER_REVIEW').length,
      resolved: all.filter((i) => i.status === 'RESOLVED').length,
      criticalOpen: all.filter((i) => i.severity === 'CRITICAL' && i.status !== 'RESOLVED').length,
    };
    return { incidents, counts };
  }

  @Roles(...STAFF)
  @Post()
  async report(@CurrentUser() user: AuthUser, @Body() dto: CreateIncidentDto) {
    const branchId = targetBranch(user, dto.branchId);
    const created = await this.prisma.qualityIncident.create({
      data: {
        branchId,
        category: dto.category.trim(),
        title: dto.title.trim(),
        description: dto.description.trim(),
        severity: dto.severity ?? IncidentSeverity.MEDIUM,
        location: dto.location?.trim() || null,
        reportedBy: user.fullName,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
      },
    });
    await this.audit.log({ userId: user.id, branchId, action: 'QUALITY_INCIDENT_REPORTED', entity: 'QualityIncident', entityId: created.id, ip: null, metadata: { severity: created.severity, category: created.category } });
    return created;
  }

  @Roles(...ADMINS, Role.DOCTOR, Role.HR_OFFICER)
  @Patch(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateIncidentDto) {
    const existing = await this.prisma.qualityIncident.findFirst({ where: { id, ...scopeBranch(user) } });
    if (!existing) throw new NotFoundException('Incident not found.');
    const data: Prisma.QualityIncidentUpdateInput = {};
    if (dto.status !== undefined) {
      data.status = dto.status;
      if (dto.status === 'RESOLVED' && !existing.resolvedAt) data.resolvedAt = new Date();
    }
    if (dto.severity !== undefined) data.severity = dto.severity;
    if (dto.actionTaken !== undefined) data.actionTaken = dto.actionTaken.trim() || null;
    const updated = await this.prisma.qualityIncident.update({ where: { id }, data });
    await this.audit.log({ userId: user.id, branchId: existing.branchId, action: 'QUALITY_INCIDENT_UPDATED', entity: 'QualityIncident', entityId: id, ip: null, metadata: { status: updated.status } });
    return updated;
  }
}

@Module({ controllers: [QualityController] })
export class QualityModule {}
