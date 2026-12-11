import { Body, Controller, Get, Param, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AttendanceHistoryQueryDto, CreatePlannedVisitDto, GpsBatchDto, LocationCaptureDto, SiteCheckInDto, SiteCheckOutDto } from './field-activity.dto';
import { FieldActivityService } from './field-activity.service';
import { FieldActivityReportsService } from './field-activity-reports.service';

@Controller('field-activity')
@UseGuards(AccessTokenGuard)
export class FieldActivityController {
  constructor(private readonly fieldActivity: FieldActivityService, private readonly reports: FieldActivityReportsService) {}

  @Get('session') currentSession(@Req() req: Request) { return this.fieldActivity.currentSession(req.authUser!); }
  @Post('session/start') startWorkingDay(@Req() req: Request) { return this.fieldActivity.startWorkingDay(req.authUser!); }
  @Post('session/end') endWorkingDay(@Req() req: Request) { return this.fieldActivity.endWorkingDay(req.authUser!); }
  @Post('attendance/check-in') officeCheckIn(@Req() req: Request, @Body() dto: LocationCaptureDto) { return this.fieldActivity.officeCheckIn(req.authUser!, dto); }
  @Post('attendance/check-out') officeCheckOut(@Req() req: Request, @Body() dto: LocationCaptureDto) { return this.fieldActivity.officeCheckOut(req.authUser!, dto); }
  @Get('attendance/history') attendanceHistory(@Req() req: Request, @Query() query: AttendanceHistoryQueryDto) { return this.fieldActivity.attendanceHistory(req.authUser!, query.from, query.to); }
  @Get('planned-visits') plannedVisits(@Req() req: Request, @Query('from') from?: string, @Query('to') to?: string) { return this.fieldActivity.listPlannedVisits(req.authUser!, from, to); }
  @Post('planned-visits') createPlannedVisit(@Req() req: Request, @Body() dto: CreatePlannedVisitDto) { return this.fieldActivity.createPlannedVisit(req.authUser!, dto); }
  @Get('visits') visits(@Req() req: Request, @Query('from') from?: string, @Query('to') to?: string) { return this.fieldActivity.listVisits(req.authUser!, from, to); }
  @Post('visits/check-in') checkInAtSite(@Req() req: Request, @Body() dto: SiteCheckInDto) { return this.fieldActivity.checkInAtSite(req.authUser!, dto); }
  @Post('visits/:visitId/check-out') checkOutAtSite(@Req() req: Request, @Param('visitId') visitId: string, @Body() dto: SiteCheckOutDto) { return this.fieldActivity.checkOutAtSite(req.authUser!, visitId, dto); }
  @Post('gps/batch') syncGpsBatch(@Req() req: Request, @Body() dto: GpsBatchDto) { return this.fieldActivity.syncGpsBatch(req.authUser!, dto); }
  @Get('sessions/:sessionId/route') route(@Req() req: Request, @Param('sessionId') sessionId: string) { return this.fieldActivity.sessionRoute(req.authUser!, sessionId); }
  @Get('admin/overview') adminOverview(@Req() req: Request, @Query('date') date?: string, @Query('officeId') officeId?: string) { return this.fieldActivity.adminOverview(req.authUser!, date, officeId); }
  @Get('admin/report.xlsx')
  async excelReport(@Req() req: Request, @Res() res: Response, @Query('date') date?: string, @Query('officeId') officeId?: string) {
    const file = await this.reports.excel(req.authUser!, date, officeId);
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="grid-field-day-${date ?? 'today'}.xlsx"` });
    res.send(file);
  }
  @Get('admin/report.pdf')
  async pdfReport(@Req() req: Request, @Res() res: Response, @Query('date') date?: string, @Query('officeId') officeId?: string) {
    const file = await this.reports.pdf(req.authUser!, date, officeId);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="grid-field-day-${date ?? 'today'}.pdf"` });
    res.send(file);
  }
  @Get('visits/:visitId/media') visitMedia(@Req() req: Request, @Param('visitId') visitId: string) { return this.fieldActivity.listVisitMedia(req.authUser!, visitId); }
  @Post('visits/:visitId/media')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadVisitMedia(@Req() req: Request, @Param('visitId') visitId: string, @UploadedFile() file: Express.Multer.File) { return this.fieldActivity.saveVisitMedia(req.authUser!, visitId, file); }
  @Get('media/:attachmentId/download')
  async downloadVisitMedia(@Req() req: Request, @Param('attachmentId') attachmentId: string, @Res() res: Response) {
    const file = await this.fieldActivity.getVisitMedia(req.authUser!, attachmentId);
    res.set({ 'Content-Type': file.mimeType, 'Content-Disposition': `attachment; filename="${encodeURIComponent(file.fileName)}"`, 'X-Content-Type-Options': 'nosniff' });
    file.stream.pipe(res);
  }
}
