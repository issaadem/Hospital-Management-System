import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { CreateUserDto } from './dto/create-user.dto';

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
}