import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { CreateBranchDto, UpdateBranchDto } from './dto/create-branch.dto';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: AuthUser) {
    if (actor.role !== Role.SUPER_ADMIN && !actor.branchId) throw new ForbiddenException();
    return this.prisma.branch.findMany({
      where: actor.role === Role.SUPER_ADMIN ? {} : { id: actor.branchId! },
      orderBy: { name: 'asc' },
    });
  }

  async create(actor: AuthUser, dto: CreateBranchDto, ip: string | null) {
    const exists = await this.prisma.branch.findUnique({ where: { code: dto.code } });
    if (exists) throw new ConflictException('A branch with this code already exists.');
    const branch = await this.prisma.branch.create({
      data: {
        code: dto.code,
        name: dto.name.trim(),
        nameAm: dto.nameAm?.trim() || null,
        city: dto.city?.trim() || null,
        address: dto.address?.trim() || null,
        phone: dto.phone?.trim() || null,
      },
    });
    await this.audit.log({
      userId: actor.id,
      branchId: branch.id,
      action: 'BRANCH_CREATED',
      entity: 'Branch',
      entityId: branch.id,
      ip,
      metadata: { code: branch.code },
    });
    return branch;
  }

  async update(actor: AuthUser, id: string, dto: UpdateBranchDto, ip: string | null) {
    const existing = await this.prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Branch not found.');
    const data: Prisma.BranchUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.nameAm !== undefined) data.nameAm = dto.nameAm.trim() || null;
    if (dto.city !== undefined) data.city = dto.city.trim() || null;
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    const updated = await this.prisma.branch.update({ where: { id }, data });
    await this.audit.log({
      userId: actor.id,
      branchId: updated.id,
      action: 'BRANCH_UPDATED',
      entity: 'Branch',
      entityId: updated.id,
      ip,
      metadata: { fields: Object.keys(data), isActive: updated.isActive },
    });
    return updated;
  }
}