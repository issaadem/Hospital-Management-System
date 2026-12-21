import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { CreateBranchDto } from './dto/create-branch.dto';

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
}