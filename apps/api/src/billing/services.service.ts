import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth-user';
import { CreateServiceDto } from './dto/billing.dto';

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() {
    return this.prisma.serviceItem.findMany({ where: { isActive: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  }

  async create(actor: AuthUser, dto: CreateServiceDto, ip: string | null) {
    if (await this.prisma.serviceItem.findUnique({ where: { code: dto.code } })) throw new ConflictException('A service with this code already exists.');
    const item = await this.prisma.serviceItem.create({
      data: { code: dto.code, name: dto.name.trim(), nameAm: dto.nameAm?.trim() || null, category: dto.category, price: new Prisma.Decimal(dto.price) },
    });
    await this.audit.log({ userId: actor.id, branchId: actor.branchId, action: 'SERVICE_CREATED', entity: 'ServiceItem', entityId: item.id, ip, metadata: { code: item.code } });
    return item;
  }
}