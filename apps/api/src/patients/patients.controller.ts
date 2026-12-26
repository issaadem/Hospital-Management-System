import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PatientsService } from './patients.service';
import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';
import { FRONT_DESK, PATIENT_READ } from '../common/role-groups';

@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Roles(...PATIENT_READ)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('q') q?: string, @Query('branchId') branchId?: string, @Query('limit') limit?: string) {
    return this.patients.list(user, q, branchId, limit);
  }

  @Roles(...PATIENT_READ)
  @Get('duplicates')
  duplicates(@CurrentUser() user: AuthUser, @Query('fullName') fullName?: string, @Query('dateOfBirth') dateOfBirth?: string, @Query('phone') phone?: string) {
    return this.patients.duplicates(user, fullName, dateOfBirth, phone);
  }

  @Roles(...FRONT_DESK)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePatientDto, @Req() req: Request) {
    return this.patients.create(user, dto, req.ip ?? null);
  }

  @Roles(...PATIENT_READ)
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.patients.get(user, id, req.ip ?? null);
  }

  @Roles(...FRONT_DESK)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePatientDto, @Req() req: Request) {
    return this.patients.update(user, id, dto, req.ip ?? null);
  }
}