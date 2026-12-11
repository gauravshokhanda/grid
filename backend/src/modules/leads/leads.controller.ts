import {
  Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import {
  AddNoteDto, AddPricingParameterDto, CreateIndustrialLeadDto, CreateRetailLeadDto,
  CreateTeaasLeadDto, ListIndustrialLeadsDto, ListRetailLeadsDto, ListTeaasLeadsDto,
  StageChangeDto, UpdateIndustrialLeadDto, UpdateRetailLeadDto, UpdateScoringConfigurationDto, UpdateTeaasLeadDto,
} from './leads.dto';
import { LeadsService } from './leads.service';

@Controller('leads')
@UseGuards(AccessTokenGuard)
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  // ─── Industrial Leads ────────────────────────────────────────────────────────

  @Get('industrial')
  listIndustrial(@Req() req: Request, @Query() query: ListIndustrialLeadsDto) {
    return this.leads.listIndustrial(query, req.authUser!);
  }

  @Post('industrial')
  createIndustrial(@Req() req: Request, @Body() dto: CreateIndustrialLeadDto) {
    return this.leads.createIndustrial(req.authUser!, dto);
  }

  @Get('industrial/:id')
  findOneIndustrial(@Req() req: Request, @Param('id') id: string) {
    return this.leads.findOneIndustrial(id, req.authUser!);
  }

  @Patch('industrial/:id')
  updateIndustrial(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateIndustrialLeadDto) {
    return this.leads.updateIndustrial(req.authUser!, id, dto);
  }

  @Delete('industrial/:id')
  removeIndustrial(@Req() req: Request, @Param('id') id: string) {
    return this.leads.removeIndustrial(req.authUser!, id);
  }

  @Post('industrial/:id/stage')
  changeStage(@Req() req: Request, @Param('id') id: string, @Body() dto: StageChangeDto) {
    return this.leads.changeStage(req.authUser!, id, dto);
  }

  @Post('industrial/:id/calculate')
  calculate(@Req() req: Request, @Param('id') id: string) {
    return this.leads.triggerCalculation(req.authUser!, id);
  }

  @Post('industrial/:id/notes')
  addNote(@Req() req: Request, @Param('id') id: string, @Body() dto: AddNoteDto) {
    return this.leads.addNote(req.authUser!, id, dto);
  }

  @Get('industrial/:id/notes')
  listNotes(@Req() req: Request, @Param('id') id: string) {
    return this.leads.listNotes(id, req.authUser!);
  }

  @Get('industrial/:id/activities')
  listActivities(@Req() req: Request, @Param('id') id: string) {
    return this.leads.listActivities(id, req.authUser!);
  }

  // ─── Retail Leads ─────────────────────────────────────────────────────────────

  @Get('retail')
  listRetail(@Req() req: Request, @Query() query: ListRetailLeadsDto) {
    return this.leads.listRetail(req.authUser!, query);
  }

  @Post('retail')
  createRetail(@Req() req: Request, @Body() dto: CreateRetailLeadDto) {
    return this.leads.createRetail(req.authUser!, dto);
  }

  @Get('retail/:id')
  findOneRetail(@Req() req: Request, @Param('id') id: string) {
    return this.leads.findOneRetail(req.authUser!, id);
  }

  @Patch('retail/:id')
  updateRetail(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateRetailLeadDto) {
    return this.leads.updateRetail(req.authUser!, id, dto);
  }

  @Delete('retail/:id')
  removeRetail(@Req() req: Request, @Param('id') id: string) {
    return this.leads.removeRetail(req.authUser!, id);
  }

  @Post('retail/:id/stage')
  changeRetailStage(@Req() req: Request, @Param('id') id: string, @Body() dto: StageChangeDto) {
    return this.leads.changeRetailStage(req.authUser!, id, dto);
  }

  @Post('retail/:id/calculate')
  calculateRetail(@Req() req: Request, @Param('id') id: string) {
    return this.leads.triggerRetailCalculation(req.authUser!, id);
  }

  @Post('retail/:id/notes')
  addRetailNote(@Req() req: Request, @Param('id') id: string, @Body() dto: AddNoteDto) {
    return this.leads.addNote(req.authUser!, id, dto);
  }

  @Get('retail/:id/notes')
  listRetailNotes(@Req() req: Request, @Param('id') id: string) {
    return this.leads.listNotes(id, req.authUser!);
  }

  @Get('retail/:id/activities')
  listRetailActivities(@Req() req: Request, @Param('id') id: string) {
    return this.leads.listActivities(id, req.authUser!);
  }

  // ─── TEaaS Leads ─────────────────────────────────────────────────────────────

  @Get('teaas')
  listTeaas(@Req() req: Request, @Query() query: ListTeaasLeadsDto) {
    return this.leads.listTeaas(query, req.authUser!);
  }

  @Post('teaas')
  createTeaas(@Req() req: Request, @Body() dto: CreateTeaasLeadDto) {
    return this.leads.createTeaas(req.authUser!, dto);
  }

  @Get('teaas/industry-types')
  listIndustryTypes() {
    return this.leads.listIndustryTypes();
  }

  @Get('teaas/:id')
  findOneTeaas(@Req() req: Request, @Param('id') id: string) {
    return this.leads.findOneTeaas(id, req.authUser!);
  }

  @Patch('teaas/:id')
  updateTeaas(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateTeaasLeadDto) {
    return this.leads.updateTeaas(req.authUser!, id, dto);
  }

  @Delete('teaas/:id')
  removeTeaas(@Req() req: Request, @Param('id') id: string) {
    return this.leads.removeTeaas(req.authUser!, id);
  }

  @Post('teaas/:id/stage')
  changeTeaasStage(@Req() req: Request, @Param('id') id: string, @Body() dto: StageChangeDto) {
    return this.leads.changeTeaasStage(req.authUser!, id, dto);
  }

  @Post('teaas/:id/calculate')
  calculateTeaas(@Req() req: Request, @Param('id') id: string) {
    return this.leads.triggerTeaasCalculation(req.authUser!, id);
  }

  @Post('teaas/:id/notes')
  addTeaasNote(@Req() req: Request, @Param('id') id: string, @Body() dto: AddNoteDto) {
    return this.leads.addNote(req.authUser!, id, dto);
  }

  @Get('teaas/:id/notes')
  listTeaasNotes(@Req() req: Request, @Param('id') id: string) {
    return this.leads.listNotes(id, req.authUser!);
  }

  @Get('teaas/:id/activities')
  listTeaasActivities(@Req() req: Request, @Param('id') id: string) {
    return this.leads.listActivities(id, req.authUser!);
  }

  // ─── Priority Parameters ─────────────────────────────────────────────────────

  @Get('scoring-parameters/:leadType')
  getScoringConfiguration(@Req() req: Request, @Param('leadType') leadType: string) {
    this.requireAdmin(req);
    return this.leads.getScoringConfiguration(leadType);
  }

  @Patch('scoring-parameters/:leadType')
  updateScoringConfiguration(@Req() req: Request, @Param('leadType') leadType: string, @Body() dto: UpdateScoringConfigurationDto) {
    return this.leads.updateScoringConfiguration(req.authUser!, leadType, dto);
  }

  @Get('scoring-parameters/:leadType/history')
  getScoringConfigurationHistory(@Req() req: Request, @Param('leadType') leadType: string) {
    this.requireAdmin(req);
    return this.leads.getScoringConfigurationHistory(leadType);
  }

  @Get('pricing-parameters')
  listPricingParameters(@Req() req: Request) {
    this.requireAdmin(req);
    return this.leads.listPricingParameters();
  }

  @Get('pricing-parameters/current')
  getCurrentPricing(@Req() req: Request) {
    this.requireAdmin(req);
    return this.leads.getCurrentPricingParameter();
  }

  @Post('pricing-parameters')
  addPricingParameter(@Req() req: Request, @Body() dto: AddPricingParameterDto) {
    return this.leads.addPricingParameter(req.authUser!, dto);
  }

  private requireAdmin(req: Request) {
    if (req.authUser?.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
  }

  @Get('follow-ups')
  listFollowUps(
    @Req() req: Request,
    @Query('status') status?: string,
    @Query('leadType') leadType?: string,
    @Query('ownerId') ownerId?: string,
    @Query('page') page?: string,
  ) {
    return this.leads.listFollowUps({ status, leadType, ownerId, page: page ? Number(page) : 1 }, req.authUser!);
  }

  @Post('follow-ups/:id/complete')
  completeFollowUp(@Param('id') id: string, @Req() req: Request) {
    return this.leads.completeFollowUp(id, req.authUser!);
  }
}
