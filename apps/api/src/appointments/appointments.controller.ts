import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/appointment.dto';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { FRONT_DESK } from '../common/role-groups';

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Roles(...FRONT_DESK, Role.DOCTOR)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('date') date?: string, @Query('doctorId') doctorId?: string, @Query('patientId') patientId?: string, @Query('status') status?: string) {
    return this.appointments.list(user, { date, doctorId, patientId, status });
  }

  @Roles(...FRONT_DESK)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAppointmentDto, @Req() req: Request) {
    return this.appointments.create(user, dto, req.ip ?? null);
  }

  @Roles(...FRONT_DESK)
  @Post(':id/:action')
  transition(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('action') action: string, @Req() req: Request) {
    return this.appointments.transition(user, id, action, req.ip ?? null);
  }
}