import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreateEquipmentDto, CreateFuelDto, CreatePlantEquipmentMappingDto, CreatePlantTypeDto, UpdateEquipmentDto, UpdateFuelDto, UpdatePlantTypeDto } from './masters.dto';
import { MastersService } from './masters.service';

@Controller('admin/masters')
@UseGuards(AccessTokenGuard)
export class MastersController {
  constructor(private readonly masters: MastersService) {}

  @Get('plant-types') listPlantTypes(@Req() req: Request, @Query('q') q?: string) { this.admin(req); return this.masters.listPlantTypes(q); }
  @Post('plant-types') createPlantType(@Req() req: Request, @Body() dto: CreatePlantTypeDto) { return this.masters.createPlantType(this.admin(req), dto); }
  @Patch('plant-types/:id') updatePlantType(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdatePlantTypeDto) { return this.masters.updatePlantType(this.admin(req), id, dto); }

  @Get('equipment') listEquipment(@Req() req: Request, @Query('q') q?: string) { this.admin(req); return this.masters.listEquipment(q); }
  @Post('equipment') createEquipment(@Req() req: Request, @Body() dto: CreateEquipmentDto) { return this.masters.createEquipment(this.admin(req), dto); }
  @Patch('equipment/:id') updateEquipment(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateEquipmentDto) { return this.masters.updateEquipment(this.admin(req), id, dto); }

  @Get('fuels') listFuels(@Req() req: Request, @Query('q') q?: string) { this.admin(req); return this.masters.listFuels(q); }
  @Post('fuels') createFuel(@Req() req: Request, @Body() dto: CreateFuelDto) { return this.masters.createFuel(this.admin(req), dto); }
  @Patch('fuels/:id') updateFuel(@Req() req: Request, @Param('id') id: string, @Body() dto: UpdateFuelDto) { return this.masters.updateFuel(this.admin(req), id, dto); }

  @Get('plant-equipment') listPlantEquipment(@Req() req: Request) { this.admin(req); return this.masters.listPlantEquipmentMappings(); }
  @Post('plant-equipment') createPlantEquipment(@Req() req: Request, @Body() dto: CreatePlantEquipmentMappingDto) { return this.masters.createPlantEquipmentMapping(this.admin(req), dto); }
  @Delete('plant-equipment/:id') deletePlantEquipment(@Req() req: Request, @Param('id') id: string) { return this.masters.deletePlantEquipmentMapping(this.admin(req), id); }

  private admin(req: Request) {
    if (req.authUser?.role.key !== 'ADMIN') throw new ForbiddenException('Admin access is required.');
    return req.authUser;
  }
}
