import { Body, ConflictException, Controller, Get, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { scopeBranch } from '../common/scope';
import { ADMINS, CLINICAL } from '../common/role-groups';

class OrderDto {
  @IsUUID() visitId!: string;
  @IsString() @MinLength(2) @MaxLength(120) testName!: string;
}
class ResultDto {
  @IsString() @MinLength(1) @MaxLength(2000) result!: string;
}

@Controller('lab')
class LabController {
  constructor(private readonly prisma: PrismaService) {}

  @Roles(...CLINICAL, Role.LAB_TECHNICIAN)
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.prisma.labOrder.findMany({
      where: { visit: scopeBranch(user) }, orderBy: { createdAt: 'desc' }, take: 100,
      include: { visit: { select: { patient: { select: { mrn: true, fullName: true } } } } },
    });
  }

  @Roles(...ADMINS, Role.DOCTOR)
  @Post()
  async order(@CurrentUser() user: AuthUser, @Body() dto: OrderDto) {
    const visit = await this.prisma.visit.findFirst({ where: { id: dto.visitId, ...scopeBranch(user) } });
    if (!visit) throw new NotFoundException('Visit not found.');
    return this.prisma.labOrder.create({ data: { visitId: visit.id, testName: dto.testName.trim() } });
  }

  @Roles(...ADMINS, Role.LAB_TECHNICIAN)
  @Post(':id/result')
  async result(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResultDto) {
    const done = await this.prisma.labOrder.updateMany({
      where: { id, result: null, visit: scopeBranch(user) }, data: { result: dto.result.trim(), resultAt: new Date() },
    });
    if (!done.count) throw new ConflictException('Order not found or already has a result.');
    return { ok: true };
  }
}

@Module({ controllers: [LabController] })
export class LabModule {}
