import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { PermissionsGuard, RequirePermission } from '../auth/permissions.guard';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto } from './dashboard.dto';

@Controller('dashboard')
@UseGuards(AccessTokenGuard, PermissionsGuard)
@RequirePermission('DASHBOARD', 1)
export class DashboardController {
  constructor(private svc: DashboardService) {}

  @Get('summary')
  summary(@Query() dto: DashboardQueryDto, @Req() req: Request) {
    return this.svc.summary(dto, req.authUser!);
  }

  @Get('operations')
  operations(@Req() req: Request) {
    return this.svc.operations(req.authUser!);
  }

  @Get('export')
  export(@Query() dto: DashboardQueryDto, @Req() req: Request) {
    return this.svc.export(dto, req.authUser!);
  }
}
