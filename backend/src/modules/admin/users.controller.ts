import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreateUserDto, SetUserStatusDto, UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('admin/users')
@UseGuards(AccessTokenGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('options') options(@Req() req: Request) { this.admin(req); return this.users.options(); }
  @Get() list(@Req() req: Request, @Query('q') q?: string, @Query('status') status?: string) { this.admin(req); return this.users.list(q, status); }
  @Post() create(@Req() req: Request, @Body() dto: CreateUserDto) { return this.users.create(this.admin(req), dto); }
  @Patch(':id') update(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateUserDto) { return this.users.update(this.admin(req), id, dto); }
  @Patch(':id/status') setStatus(@Req() req: Request, @Param('id') id: string, @Body() dto: SetUserStatusDto) {
    const actor = this.admin(req);
    return this.users.setStatus(actor, id, dto.status);
  }

  private admin(req: Request) {
    if (req.authUser?.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    return req.authUser;
  }
}
