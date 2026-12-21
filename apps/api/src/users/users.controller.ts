import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Request } from 'express';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/auth-user';

@Controller('users')
@Roles(Role.SUPER_ADMIN, Role.BRANCH_ADMIN)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.users.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateUserDto, @Req() req: Request) {
    return this.users.create(user, dto, req.ip ?? null);
  }
}