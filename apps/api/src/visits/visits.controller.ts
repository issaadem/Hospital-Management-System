import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { VisitsService } from './visits.service';
import { PrescriptionDto, StartVisitDto, UpdateVisitDto } from './dto/visit.dto';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { CLINICAL } from '../common/role-groups';

@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Roles(...CLINICAL)
  @Post()
  start(@CurrentUser() user: AuthUser, @Body() dto: StartVisitDto, @Req() req: Request) {
    return this.visits.start(user, dto, req.ip ?? null);
  }

  @Roles(...CLINICAL)
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.visits.get(user, id, req.ip ?? null);
  }

  @Roles(...CLINICAL)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVisitDto, @Req() req: Request) {
    return this.visits.update(user, id, dto, req.ip ?? null);
  }

  @Roles(Role.DOCTOR)
  @Post(':id/prescriptions')
  addPrescription(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PrescriptionDto, @Req() req: Request) {
    return this.visits.addPrescription(user, id, dto, req.ip ?? null);
  }

  @Roles(Role.DOCTOR)
  @Delete(':id/prescriptions/:itemId')
  removePrescription(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string) {
    return this.visits.removePrescription(user, id, itemId);
  }

  @Roles(Role.DOCTOR)
  @Post(':id/close')
  close(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.visits.close(user, id, req.ip ?? null);
  }
}