import {
  Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query, Req, UseGuards, UploadedFile, UseInterceptors, Res, BadRequestException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import {
  AddFuelPriceDto, AddNoteDto, AddPricingParameterDto, AddRetailPriceDto, CreateIndustrialLeadDto, CreateRetailLeadDto,
  CreateTeaasLeadDto, ListIndustrialLeadsDto, ListRetailLeadsDto, ListTeaasLeadsDto, LeadImportBatchDto,
  StageChangeDto, UpdateFuelPriceDto, UpdateIndustrialLeadDto, UpdatePricingParameterDto, UpdateRetailLeadDto, UpdateRetailPriceDto, UpdateScoringConfigurationDto, UpdateTeaasLeadDto, UpdateFollowUpParametersDto,
} from './leads.dto';
import { LeadsService } from './leads.service';

@Controller('leads')
@UseGuards(AccessTokenGuard)
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  private async downloadTemplate(type:'industrial'|'retail'|'teaas', res:Response) {
    const buffer = await this.leads.leadImportTemplate(type);
    res.set({'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="${type}-lead-import-template.xlsx"`,'Content-Length':String(buffer.length),'X-Content-Type-Options':'nosniff'});
    res.send(buffer);
  }
  private async importWorkbook(type:'industrial'|'retail'|'teaas', file:Express.Multer.File|undefined, batch:LeadImportBatchDto|undefined, req:Request) {
    if(file) {
      const parsed=await this.leads.parseLeadWorkbook(type,file.buffer);
      const result=await this.leads.importLeads(req.authUser!,type,{rows:parsed.rows});
      return {...result,rejected:[...parsed.errors,...result.rejected].sort((a,b)=>a.row-b.row),summary:{total:parsed.totalRows,imported:result.successful.length,rejected:parsed.errors.length+result.rejected.length}};
    }
    if(!batch?.rows) throw new BadRequestException('Upload an Excel workbook.');
    return this.leads.importLeads(req.authUser!,type,batch);
  }
  private previewWorkbook(type:'industrial'|'retail'|'teaas',file:Express.Multer.File|undefined,req:Request) {
    if(!file) throw new BadRequestException('Upload an Excel workbook.');
    return this.leads.previewLeadWorkbook(req.authUser!,type,file.buffer);
  }

  @Get('industrial/import/template') industrialImportTemplate(@Res() res:Response) { return this.downloadTemplate('industrial',res); }
  @Post('industrial/import/preview') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024}}))
  previewIndustrialImport(@Req() req:Request,@UploadedFile() file:Express.Multer.File) { return this.previewWorkbook('industrial',file,req); }
  @Post('industrial/import') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024}}))
  importIndustrial(@Req() req:Request,@UploadedFile() file:Express.Multer.File,@Body() batch:LeadImportBatchDto) { return this.importWorkbook('industrial',file,batch,req); }
  @Get('industrial/export') async exportIndustrial(@Req() req:Request,@Query() query:ListIndustrialLeadsDto,@Res() res:Response) { const csv=await this.leads.exportIndustrial(query,req.authUser!); res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="industrial-leads.csv"','X-Content-Type-Options':'nosniff'}); res.send(csv); }

  @Get('retail/import/template') retailImportTemplate(@Res() res:Response) { return this.downloadTemplate('retail',res); }
  @Post('retail/import/preview') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024}}))
  previewRetailImport(@Req() req:Request,@UploadedFile() file:Express.Multer.File) { return this.previewWorkbook('retail',file,req); }
  @Post('retail/import') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024}}))
  importRetail(@Req() req:Request,@UploadedFile() file:Express.Multer.File,@Body() batch:LeadImportBatchDto) { return this.importWorkbook('retail',file,batch,req); }
  @Get('retail/export') async exportRetail(@Req() req:Request,@Query() query:ListRetailLeadsDto,@Res() res:Response) { const csv=await this.leads.exportRetail(query,req.authUser!); res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="retail-leads.csv"','X-Content-Type-Options':'nosniff'}); res.send(csv); }

  @Get('teaas/import/template') teaasImportTemplate(@Res() res:Response) { return this.downloadTemplate('teaas',res); }
  @Post('teaas/import/preview') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024}}))
  previewTeaasImport(@Req() req:Request,@UploadedFile() file:Express.Multer.File) { return this.previewWorkbook('teaas',file,req); }
  @Post('teaas/import') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:10*1024*1024}}))
  importTeaas(@Req() req:Request,@UploadedFile() file:Express.Multer.File,@Body() batch:LeadImportBatchDto) { return this.importWorkbook('teaas',file,batch,req); }
  @Get('teaas/export') async exportTeaas(@Req() req:Request,@Query() query:ListTeaasLeadsDto,@Res() res:Response) { const csv=await this.leads.exportTeaas(query,req.authUser!); res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="teaas-leads.csv"','X-Content-Type-Options':'nosniff'}); res.send(csv); }

  // ─── Industrial Leads ────────────────────────────────────────────────────────

  @Get('industrial')
  listIndustrial(@Req() req: Request, @Query() query: ListIndustrialLeadsDto) {
    return this.leads.listIndustrial(query, req.authUser!);
  }

  @Post('industrial')
  createIndustrial(@Req() req: Request, @Body() dto: CreateIndustrialLeadDto) {
    return this.leads.createIndustrial(req.authUser!, dto);
  }

  @Get('industrial/master-options')
  listIndustrialMasterOptions(@Query('plantTypeId') plantTypeId?: string) {
    return this.leads.listIndustrialMasterOptions(plantTypeId);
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
  listIndustryTypes(@Query('industryTypeId') industryTypeId?: string) {
    return industryTypeId ? this.leads.listTeaasIndustryEquipment(industryTypeId) : this.leads.listIndustryTypes();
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

  @Patch('pricing-parameters/:id')
  updatePricingParameter(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdatePricingParameterDto) {
    return this.leads.updatePricingParameter(req.authUser!, id, dto);
  }

  @Get('fuel-prices')
  listFuelPrices(@Req() req: Request) { this.requireAdmin(req); return this.leads.listFuelPriceHistory(); }

  @Post('fuel-prices')
  addFuelPrice(@Req() req: Request, @Body() dto: AddFuelPriceDto) { return this.leads.addFuelPrice(req.authUser!, dto); }

  @Patch('fuel-prices/:id')
  updateFuelPrice(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateFuelPriceDto) { return this.leads.updateFuelPrice(req.authUser!, id, dto); }

  @Get('retail-prices')
  listRetailPrices(@Req() req: Request) { this.requireAdmin(req); return this.leads.listRetailPrices(); }

  @Post('retail-prices')
  addRetailPrice(@Req() req: Request, @Body() dto: AddRetailPriceDto) { return this.leads.addRetailPrice(req.authUser!, dto); }

  @Patch('retail-prices/:id')
  updateRetailPrice(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateRetailPriceDto) { return this.leads.updateRetailPrice(req.authUser!, id, dto); }

  @Get('follow-up-parameters')
  getFollowUpParameters(@Req() req: Request) { return this.leads.getFollowUpParameters(req.authUser!); }

  @Put('follow-up-parameters')
  updateFollowUpParameters(@Req() req: Request, @Body() dto: UpdateFollowUpParametersDto) { return this.leads.updateFollowUpParameters(req.authUser!, dto); }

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
