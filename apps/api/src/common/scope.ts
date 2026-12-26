import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthUser } from './auth-user';

// Branch users only ever see rows of their own branch. Super admins see every branch.
export function scopeBranch(user: AuthUser): { branchId?: string } {
  if (user.role === Role.SUPER_ADMIN) return {};
  if (!user.branchId) throw new ForbiddenException();
  return { branchId: user.branchId };
}

export function targetBranch(user: AuthUser, requested?: string | null): string {
  if (user.role === Role.SUPER_ADMIN) {
    if (!requested) throw new BadRequestException('branchId is required.');
    return requested;
  }
  if (!user.branchId) throw new ForbiddenException();
  return user.branchId;
}