import { Controller, ForbiddenException, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { SystemActivityQueryDto } from './system-activity.dto';
import { SystemActivityService } from './system-activity.service';

@Controller('admin/system-activity')
@UseGuards(AccessTokenGuard)
export class SystemActivityController {
  constructor(private readonly activity: SystemActivityService) {}

  @Get()
  list(@Req() req: Request, @Query() query: SystemActivityQueryDto) {
    if (req.authUser?.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    return this.activity.list(query);
  }
}
