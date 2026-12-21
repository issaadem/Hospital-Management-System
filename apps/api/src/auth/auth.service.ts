import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

// Compared against when the email is unknown, so timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(rawEmail: string, password: string, ip: string | null) {
    const email = rawEmail.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

    if (!user || !user.isActive || !valid) {
      await this.audit.log({
        userId: user?.id ?? null,
        branchId: user?.branchId ?? null,
        action: 'LOGIN_FAILED',
        entity: 'User',
        entityId: user?.id ?? null,
        ip,
        metadata: { email },
      });
      throw new UnauthorizedException('Invalid email or password.');
    }

    const token = await this.jwt.signAsync({ sub: user.id, role: user.role });
    await this.audit.log({
      userId: user.id,
      branchId: user.branchId,
      action: 'LOGIN_SUCCESS',
      entity: 'User',
      entityId: user.id,
      ip,
    });
    return { token, user: await this.profile(user.id) };
  }

  profile(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        fullNameAm: true,
        phone: true,
        role: true,
        language: true,
        branchId: true,
        branch: { select: { id: true, code: true, name: true, nameAm: true } },
      },
    });
  }
}