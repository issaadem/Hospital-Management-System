import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { DoctorsService } from './doctors.service';
import { CreateDoctorDto, SetScheduleDto, UpdateDoctorDto } from './dto/doctor.dto';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { ADMINS, STAFF } from '../common/role-groups';

@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  @Roles(...STAFF)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('branchId') branchId?: string, @Query('includeInactive') includeInactive?: string) {
    return this.doctors.list(user, branchId, includeInactive === 'true' && (user.role === 'SUPER_ADMIN' || user.role === 'BRANCH_ADMIN'));
  }

  @Roles(...ADMINS)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateDoctorDto, @Req() req: Request) {
    return this.doctors.create(user, dto, req.ip ?? null);
  }

  @Roles(...ADMINS)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDoctorDto, @Req() req: Request) {
    return this.doctors.update(user, id, dto, req.ip ?? null);
  }

  @Roles(...ADMINS)
  @Put(':id/schedule')
  setSchedule(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetScheduleDto, @Req() req: Request) {
    return this.doctors.setSchedule(user, id, dto, req.ip ?? null);
  }

  @Roles(...STAFF)
  @Get(':id/slots')
  slots(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query('date') date: string) {
    return this.doctors.freeSlots(user, id, date ?? '');
  }
}