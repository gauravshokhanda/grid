import { ConflictException, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreateEquipmentDto, CreateFuelDto, CreateIndustryEquipmentMappingDto, CreatePlantEquipmentMappingDto, CreatePlantTypeDto, UpdateEquipmentDto, UpdateFuelDto, UpdatePlantTypeDto } from './masters.dto';

@Injectable()
export class MastersService {
  constructor(private readonly prisma: PrismaService) {}

  async listPlantTypes(q?: string) { return this.prisma.plantType.findMany({ where: q?.trim() ? { name: { contains: q.trim() } } : {}, include: { _count: { select: { equipment: true } } }, orderBy: { name: 'asc' } }); }
  async createPlantType(actor: AuthenticatedUser, dto: CreatePlantTypeDto) {
    return this.write(async (tx) => {
      const row = await tx.plantType.create({ data: { name: dto.name.trim(), extended: dto.extended ?? false, enabled: dto.enabled ?? true } });
      await this.audit(tx, actor, 'PLANT_TYPE_CREATED', 'PlantType', row.id, { name: row.name }); return row;
    });
  }
  async updatePlantType(actor: AuthenticatedUser, id: string, dto: UpdatePlantTypeDto) {
    return this.write(async (tx) => {
      const row = await tx.plantType.update({ where: { id }, data: { ...dto, ...(dto.name !== undefined ? { name: dto.name.trim() } : {}) } });
      await this.audit(tx, actor, 'PLANT_TYPE_UPDATED', 'PlantType', row.id, { changedFields: Object.keys(dto) }); return row;
    });
  }

  async listEquipment(q?: string) { return this.prisma.equipment.findMany({ where: q?.trim() ? { name: { contains: q.trim() } } : {}, include: { _count: { select: { plantMappings: true } } }, orderBy: { name: 'asc' } }); }
  async createEquipment(actor: AuthenticatedUser, dto: CreateEquipmentDto) {
    return this.write(async (tx) => {
      const row = await tx.equipment.create({ data: { name: dto.name.trim(), category: dto.category?.trim() || null, typicalCurrentFuel: dto.typicalCurrentFuel?.trim() || null, gasSideChange: dto.gasSideChange?.trim() || null, active: dto.active ?? true } });
      await this.audit(tx, actor, 'EQUIPMENT_CREATED', 'Equipment', row.id, { name: row.name }); return row;
    });
  }
  async updateEquipment(actor: AuthenticatedUser, id: string, dto: UpdateEquipmentDto) {
    return this.write(async (tx) => {
      const row = await tx.equipment.update({ where: { id }, data: { ...dto, ...(dto.name !== undefined ? { name: dto.name.trim() } : {}) } });
      await this.audit(tx, actor, 'EQUIPMENT_UPDATED', 'Equipment', row.id, { changedFields: Object.keys(dto) }); return row;
    });
  }

  async listFuels(q?: string) { return this.prisma.fuel.findMany({ where: q?.trim() ? { name: { contains: q.trim() } } : {}, orderBy: { name: 'asc' } }); }
  async createFuel(actor: AuthenticatedUser, dto: CreateFuelDto) {
    return this.write(async (tx) => {
      const row = await tx.fuel.create({ data: { name: dto.name.trim(), group: dto.group, unit: dto.unit.trim(), description: dto.description?.trim() || null, estimated: dto.estimated ?? false, ncvKcalPerUnit: dto.ncvKcalPerUnit, density: dto.density, combustionEfficiency: dto.combustionEfficiency, kgLpgPerUnit: dto.kgLpgPerUnit, co2KgPerUnit: dto.co2KgPerUnit, active: dto.active ?? true } });
      await this.audit(tx, actor, 'FUEL_CREATED', 'Fuel', row.id, { name: row.name, group: row.group, unit: row.unit }); return row;
    });
  }
  async updateFuel(actor: AuthenticatedUser, id: string, dto: UpdateFuelDto) {
    return this.write(async (tx) => {
      const row = await tx.fuel.update({ where: { id }, data: { ...dto, ...(dto.name !== undefined ? { name: dto.name.trim() } : {}), ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}) } });
      await this.audit(tx, actor, 'FUEL_UPDATED', 'Fuel', row.id, { changedFields: Object.keys(dto) }); return row;
    });
  }

  async listPlantEquipmentMappings(q?: string) { return this.prisma.plantEquipmentMapping.findMany({ where: q?.trim() ? { OR: [{ plantType: { name: { contains: q.trim() } } }, { equipment: { name: { contains: q.trim() } } }] } : {}, include: { plantType: { select: { id: true, name: true, enabled: true } }, equipment: { select: { id: true, name: true, active: true } } }, orderBy: [{ plantType: { name: 'asc' } }, { sortOrder: 'asc' }] }); }
  async createPlantEquipmentMapping(actor: AuthenticatedUser, dto: CreatePlantEquipmentMappingDto) {
    const [plant, equipment] = await Promise.all([
      this.prisma.plantType.findUnique({ where: { id: dto.plantTypeId }, select: { id: true, enabled: true } }),
      this.prisma.equipment.findUnique({ where: { id: dto.equipmentId }, select: { id: true, active: true } }),
    ]);
    if (!plant || !equipment) throw new NotFoundException('Select an existing plant type and equipment record.');
    if (!plant.enabled || !equipment.active) throw new BadRequestException('Mappings can only use active plant types and equipment.');
    return this.write(async (tx) => {
      const row = await tx.plantEquipmentMapping.create({ data: { plantTypeId: dto.plantTypeId, equipmentId: dto.equipmentId, sortOrder: dto.sortOrder ?? 0 }, include: { plantType: true, equipment: true } });
      await this.audit(tx, actor, 'PLANT_EQUIPMENT_LINKED', 'PlantEquipmentMapping', row.id, { plantTypeId: row.plantTypeId, equipmentId: row.equipmentId }); return row;
    });
  }

  async updatePlantEquipmentMapping(actor: AuthenticatedUser, id: string, dto: { sortOrder?: number; active?: boolean }) {
    return this.write(async (tx) => {
      if (dto.active === true) {
        const current = await tx.plantEquipmentMapping.findUnique({ where: { id }, select: { plantType: { select: { enabled: true } }, equipment: { select: { active: true } } } });
        if (!current) throw new NotFoundException('The requested mapping was not found.');
        if (!current.plantType.enabled || !current.equipment.active) throw new BadRequestException('Reactivate the related plant type and equipment before this mapping.');
      }
      const row = await tx.plantEquipmentMapping.update({ where: { id }, data: dto, include: { plantType: true, equipment: true } });
      await this.audit(tx, actor, 'PLANT_EQUIPMENT_MAPPING_UPDATED', 'PlantEquipmentMapping', row.id, { changedFields: Object.keys(dto), active: row.active });
      return row;
    });
  }

  async listIndustryTypes(q?: string) { return this.prisma.industryType.findMany({ where: q?.trim() ? { name: { contains: q.trim() } } : {}, include: { _count: { select: { equipment: true } } }, orderBy: { name: 'asc' } }); }
  async listIndustryEquipmentMappings(q?: string) { return this.prisma.industryEquipmentMapping.findMany({ where: q?.trim() ? { OR: [{ industryType: { name: { contains: q.trim() } } }, { equipment: { name: { contains: q.trim() } } }] } : {}, include: { industryType: { select: { id: true, name: true, active: true } }, equipment: { select: { id: true, name: true, active: true } } }, orderBy: [{ industryType: { name: 'asc' } }, { sortOrder: 'asc' }] }); }
  async createIndustryEquipmentMapping(actor: AuthenticatedUser, dto: CreateIndustryEquipmentMappingDto) {
    const [industry, equipment] = await Promise.all([
      this.prisma.industryType.findUnique({ where: { id: dto.industryTypeId }, select: { id: true, active: true } }),
      this.prisma.equipment.findUnique({ where: { id: dto.equipmentId }, select: { id: true, active: true } }),
    ]);
    if (!industry || !equipment) throw new NotFoundException('Select an existing industry type and equipment record.');
    if (!industry.active || !equipment.active) throw new BadRequestException('Mappings can only use active industry types and equipment.');
    return this.write(async (tx) => {
      const row = await tx.industryEquipmentMapping.create({ data: { industryTypeId: dto.industryTypeId, equipmentId: dto.equipmentId, sortOrder: dto.sortOrder ?? 0 }, include: { industryType: true, equipment: true } });
      await this.audit(tx, actor, 'INDUSTRY_EQUIPMENT_LINKED', 'IndustryEquipmentMapping', row.id, { industryTypeId: row.industryTypeId, equipmentId: row.equipmentId }); return row;
    });
  }
  async updateIndustryEquipmentMapping(actor: AuthenticatedUser, id: string, dto: { sortOrder?: number; active?: boolean }) {
    return this.write(async (tx) => {
      if (dto.active === true) {
        const current = await tx.industryEquipmentMapping.findUnique({ where: { id }, select: { industryType: { select: { active: true } }, equipment: { select: { active: true } } } });
        if (!current) throw new NotFoundException('The requested mapping was not found.');
        if (!current.industryType.active || !current.equipment.active) throw new BadRequestException('Reactivate the related industry type and equipment before this mapping.');
      }
      const row = await tx.industryEquipmentMapping.update({ where: { id }, data: dto, include: { industryType: true, equipment: true } });
      await this.audit(tx, actor, 'INDUSTRY_EQUIPMENT_MAPPING_UPDATED', 'IndustryEquipmentMapping', row.id, { changedFields: Object.keys(dto), active: row.active }); return row;
    });
  }

  private async audit(tx: Prisma.TransactionClient, actor: AuthenticatedUser, action: string, entityType: string, entityId: string, details: Prisma.InputJsonValue) {
    await tx.auditEvent.create({ data: { actorId: actor.id, action, entityType, entityId, details } });
  }

  private async write<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try { return await this.prisma.$transaction(operation); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException('A master record with this name or mapping already exists.');
        if (error.code === 'P2025') throw new NotFoundException('The requested master record was not found.');
      }
      throw error;
    }
  }
}
