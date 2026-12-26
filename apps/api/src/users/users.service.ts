import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { CreateUserDto, UpdateUserDto } from './dto/create-user.dto';

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  fullNameAm: true,
  phone: true,
  role: true,
  language: true,
  isActive: true,
  branchId: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: AuthUser) {
    if (actor.role === Role.BRANCH_ADMIN && !actor.branchId) throw new ForbiddenException();
    return this.prisma.user.findMany({
      where: actor.role === Role.SUPER_ADMIN ? {} : { branchId: actor.branchId },
      select: USER_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async create(actor: AuthUser, dto: CreateUserDto, ip: string | null) {
    let branchId: string | null;

    if (actor.role === Role.BRANCH_ADMIN) {
      if (!actor.branchId) throw new ForbiddenException();
      if (dto.role === Role.SUPER_ADMIN || dto.role === Role.BRANCH_ADMIN) {
        throw new ForbiddenException('You cannot create this role.');
      }
      branchId = actor.branchId;
    } else if (dto.role === Role.SUPER_ADMIN) {
      branchId = null;
    } else {
      if (!dto.branchId) throw new BadRequestException('branchId is required for this role.');
      branchId = dto.branchId;
    }

    if (branchId) {
      const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
      if (!branch) throw new BadRequestException('Branch not found.');
    }

    const email = dto.email.trim().toLowerCase();
    const taken = await this.prisma.user.findUnique({ where: { email } });
    if (taken) throw new ConflictException('A user with this email already exists.');

    const created = await this.prisma.user.create({
      data: {
        email,
        passwordHash: await bcrypt.hash(dto.password, 12),
        fullName: dto.fullName.trim(),
        fullNameAm: dto.fullNameAm?.trim() || null,
        phone: dto.phone?.trim() || null,
        role: dto.role,
        branchId,
      },
      select: USER_SELECT,
    });

    await this.audit.log({
      userId: actor.id,
      branchId,
      action: 'USER_CREATED',
      entity: 'User',
      entityId: created.id,
      ip,
      metadata: { role: created.role, email: created.email },
    });
    return created;
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto, ip: string | null) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found.');

    if (actor.role === Role.BRANCH_ADMIN) {
      if (!actor.branchId || existing.branchId !== actor.branchId) throw new NotFoundException('User not found.');
      if (existing.role === Role.SUPER_ADMIN || existing.role === Role.BRANCH_ADMIN) {
        throw new ForbiddenException('You cannot modify this role.');
      }
      if (dto.role === Role.SUPER_ADMIN || dto.role === Role.BRANCH_ADMIN) {
        throw new ForbiddenException('You cannot assign this role.');
      }
      if (dto.branchId !== undefined && dto.branchId !== actor.branchId) {
        throw new ForbiddenException('You cannot move staff to another branch.');
      }
    }

    if (actor.id === id && dto.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own account.');
    }

    const nextRole = dto.role ?? existing.role;
    let nextBranchId = dto.branchId !== undefined ? dto.branchId : existing.branchId;
    if (nextRole === Role.SUPER_ADMIN) {
      nextBranchId = null;
    } else if (!nextBranchId) {
      throw new BadRequestException('branchId is required for this role.');
    }
    if (dto.branchId !== undefined && nextBranchId) {
      const branch = await this.prisma.branch.findUnique({ where: { id: nextBranchId } });
      if (!branch) throw new BadRequestException('Branch not found.');
    }

    const data: Prisma.UserUncheckedUpdateInput = {};
    if (dto.fullName !== undefined) data.fullName = dto.fullName.trim();
    if (dto.fullNameAm !== undefined) data.fullNameAm = dto.fullNameAm.trim() || null;
    if (dto.phone !== undefined) data.phone = dto.phone.trim() || null;
    if (dto.role !== undefined) data.role = dto.role;
    if (dto.branchId !== undefined || nextRole === Role.SUPER_ADMIN) data.branchId = nextBranchId;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.password) data.passwordHash = await bcrypt.hash(dto.password, 12);

    const updated = await this.prisma.user.update({ where: { id }, data, select: USER_SELECT });
    await this.audit.log({
      userId: actor.id,
      branchId: updated.branchId,
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: updated.id,
      ip,
      metadata: { fields: Object.keys(data).filter((k) => k !== 'passwordHash'), passwordReset: !!dto.password, isActive: updated.isActive },
    });
    return updated;
  }
}