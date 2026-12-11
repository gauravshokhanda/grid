import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { RolesService } from './roles.service';
import { DuplicateRoleDto, SaveRoleDto } from './roles.dto';
@Controller('admin/roles')
@UseGuards(AccessTokenGuard)
export class RolesController {
  constructor(private readonly roles: RolesService) {}
  @Get() list(@Req() req: Request) { return this.roles.list(req.authUser!); }
  @Post() create(@Req() req: Request, @Body() dto: SaveRoleDto) { return this.roles.save(req.authUser!, dto); }
  @Patch(':id') update(@Req() req: Request, @Param('id') id: string, @Body() dto: SaveRoleDto) { return this.roles.save(req.authUser!, dto, id); }
  @Post(':id/duplicate') duplicate(@Req() req: Request, @Param('id') id: string, @Body() dto: DuplicateRoleDto) { return this.roles.duplicate(req.authUser!, id, dto.name); }
}
