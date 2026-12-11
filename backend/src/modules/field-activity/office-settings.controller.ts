import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { SaveOfficeDto, SaveReportingScheduleDto } from './office-settings.dto';
import { OfficeSettingsService } from './office-settings.service';

@Controller('admin')
@UseGuards(AccessTokenGuard)
export class OfficeSettingsController {
  constructor(private readonly settings: OfficeSettingsService) {}
  @Get('offices') offices(@Req() req: Request, @Query('q') q?: string) { this.admin(req); return this.settings.listOffices(q); }
  @Post('offices') createOffice(@Req() req: Request, @Body() dto: SaveOfficeDto) { return this.settings.createOffice(this.admin(req), dto); }
  @Patch('offices/:id') updateOffice(@Req() req: Request, @Param('id') id: string, @Body() dto: SaveOfficeDto) { return this.settings.updateOffice(this.admin(req), id, dto); }
  @Get('reporting-schedules') schedules(@Req() req: Request) { this.admin(req); return this.settings.listReportingSchedules(); }
  @Patch('users/:id/reporting-schedule') saveSchedule(@Req() req: Request, @Param('id') id: string, @Body() dto: SaveReportingScheduleDto) { return this.settings.saveReportingSchedule(this.admin(req), id, dto); }
  private admin(req: Request) { if (req.authUser?.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.'); return req.authUser; }
}
