import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreateEquipmentDto, CreateFuelDto, CreatePlantEquipmentMappingDto, CreatePlantTypeDto, UpdateEquipmentDto, UpdateFuelDto, UpdatePlantTypeDto } from './masters.dto';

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

  async listPlantEquipmentMappings() { return this.prisma.plantEquipmentMapping.findMany({ include: { plantType: { select: { id: true, name: true, enabled: true } }, equipment: { select: { id: true, name: true, active: true } } }, orderBy: [{ plantType: { name: 'asc' } }, { sortOrder: 'asc' }] }); }
  async createPlantEquipmentMapping(actor: AuthenticatedUser, dto: CreatePlantEquipmentMappingDto) {
    const [plant, equipment] = await Promise.all([
      this.prisma.plantType.findUnique({ where: { id: dto.plantTypeId }, select: { id: true } }),
      this.prisma.equipment.findUnique({ where: { id: dto.equipmentId }, select: { id: true } }),
    ]);
    if (!plant || !equipment) throw new NotFoundException('Select an existing plant type and equipment record.');
    return this.write(async (tx) => {
      const row = await tx.plantEquipmentMapping.create({ data: { plantTypeId: dto.plantTypeId, equipmentId: dto.equipmentId, sortOrder: dto.sortOrder ?? 0 }, include: { plantType: true, equipment: true } });
      await this.audit(tx, actor, 'PLANT_EQUIPMENT_LINKED', 'PlantEquipmentMapping', row.id, { plantTypeId: row.plantTypeId, equipmentId: row.equipmentId }); return row;
    });
  }

  async deletePlantEquipmentMapping(actor: AuthenticatedUser, id: string) {
    return this.write(async (tx) => {
      const row = await tx.plantEquipmentMapping.delete({ where: { id }, select: { id: true, plantTypeId: true, equipmentId: true } });
      await this.audit(tx, actor, 'PLANT_EQUIPMENT_UNLINKED', 'PlantEquipmentMapping', row.id, { plantTypeId: row.plantTypeId, equipmentId: row.equipmentId });
      return { success: true };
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
