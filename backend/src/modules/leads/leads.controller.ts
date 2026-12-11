import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import {
  AddNoteDto, AddPricingParameterDto, CreateIndustrialLeadDto, CreateRetailLeadDto,
  CreateTeaasLeadDto, ListIndustrialLeadsDto, ListRetailLeadsDto, ListTeaasLeadsDto,
  StageChangeDto, UpdateIndustrialLeadDto, UpdateRetailLeadDto, UpdateTeaasLeadDto,
} from './leads.dto';
import { LeadsService } from './leads.service';

@Controller('leads')
@UseGuards(AccessTokenGuard)
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  // ─── Industrial Leads ────────────────────────────────────────────────────────

  @Get('industrial')
  listIndustrial(@Query() query: ListIndustrialLeadsDto) {
    return this.leads.listIndustrial(query);
  }

  @Post('industrial')
  createIndustrial(@Req() req: Request, @Body() dto: CreateIndustrialLeadDto) {
    return this.leads.createIndustrial(req.authUser!, dto);
  }

  @Get('industrial/:id')
  findOneIndustrial(@Param('id') id: string) {
    return this.leads.findOneIndustrial(id);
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
  listNotes(@Param('id') id: string) {
    return this.leads.listNotes(id);
  }

  @Get('industrial/:id/activities')
  listActivities(@Param('id') id: string) {
    return this.leads.listActivities(id);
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
  listRetailNotes(@Param('id') id: string) {
    return this.leads.listNotes(id);
  }

  @Get('retail/:id/activities')
  listRetailActivities(@Param('id') id: string) {
    return this.leads.listActivities(id);
  }

  // ─── TEaaS Leads ─────────────────────────────────────────────────────────────

  @Get('teaas')
  listTeaas(@Query() query: ListTeaasLeadsDto) {
    return this.leads.listTeaas(query);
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
  findOneTeaas(@Param('id') id: string) {
    return this.leads.findOneTeaas(id);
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
  listTeaasNotes(@Param('id') id: string) {
    return this.leads.listNotes(id);
  }

  @Get('teaas/:id/activities')
  listTeaasActivities(@Param('id') id: string) {
    return this.leads.listActivities(id);
  }

  // ─── Priority Parameters ─────────────────────────────────────────────────────

  @Get('pricing-parameters')
  listPricingParameters() {
    return this.leads.listPricingParameters();
  }

  @Get('pricing-parameters/current')
  getCurrentPricing() {
    return this.leads.getCurrentPricingParameter();
  }

  @Post('pricing-parameters')
  addPricingParameter(@Req() req: Request, @Body() dto: AddPricingParameterDto) {
    return this.leads.addPricingParameter(req.authUser!, dto);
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
