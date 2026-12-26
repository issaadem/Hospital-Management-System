import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { InvoicesService } from './invoices.service';
import { ServicesService } from './services.service';
import { CreateInvoiceDto, CreateServiceDto, PayDto } from './dto/billing.dto';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { ADMINS, BILLING, STAFF } from '../common/role-groups';

@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Roles(...STAFF)
  @Get()
  list() {
    return this.services.list();
  }

  @Roles(...ADMINS, Role.ACCOUNTANT)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceDto, @Req() req: Request) {
    return this.services.create(user, dto, req.ip ?? null);
  }
}

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Roles(...BILLING)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('status') status?: string, @Query('patientId') patientId?: string, @Query('limit') limit?: string) {
    return this.invoices.list(user, status, patientId, limit);
  }

  @Roles(...BILLING)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInvoiceDto, @Req() req: Request) {
    return this.invoices.create(user, dto, req.ip ?? null);
  }

  @Roles(...BILLING)
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.get(user, id);
  }

  @Roles(...BILLING)
  @Post(':id/payments')
  pay(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PayDto, @Req() req: Request) {
    return this.invoices.pay(user, id, dto, req.ip ?? null);
  }

  @Roles(...ADMINS, Role.ACCOUNTANT)
  @Post(':id/void')
  voidInvoice(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.invoices.voidInvoice(user, id, req.ip ?? null);
  }
}