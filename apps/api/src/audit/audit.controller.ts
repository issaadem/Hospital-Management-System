import { Controller, ForbiddenException, Get, Query } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Roles(Role.SUPER_ADMIN, Role.BRANCH_ADMIN)
  @Get()
  async list(@CurrentUser() user: AuthUser, @Query('limit') limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '50', 10) || 50, 1), 200);
    if (user.role === Role.BRANCH_ADMIN && !user.branchId) throw new ForbiddenException();
    return this.prisma.auditLog.findMany({
      where: user.role === Role.SUPER_ADMIN ? {} : { branchId: user.branchId },
      orderBy: { createdAt: 'desc' },
      take,
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        metadata: true,
        ipAddress: true,
        createdAt: true,
        user: { select: { fullName: true, email: true } },
        branch: { select: { code: true } },
      },
    });
  }
}