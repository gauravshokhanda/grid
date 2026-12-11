import { BadRequestException } from '@nestjs/common';
import { MastersService } from './masters.service';

describe('MastersService', () => {
  const actor = { id: 'admin-1', email: 'admin@example.test', phone: null, displayName: 'Admin', role: { key: 'ADMIN', name: 'Admin' }, permissions: [], sessionId: 'session-1' };

  it('persists exact decimal fuel factors and audits the create in one transaction', async () => {
    const tx = {
      fuel: { create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'fuel-1', ...data })) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)) };
    const service = new MastersService(prisma as never);

    const result = await service.createFuel(actor, { name: 'Test fuel', group: 'LIQUID' as never, unit: 'L', kgLpgPerUnit: '0.12345678' });

    expect(result).toMatchObject({ id: 'fuel-1', kgLpgPerUnit: '0.12345678' });
    expect(tx.fuel.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ kgLpgPerUnit: '0.12345678' }) }));
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'FUEL_CREATED', actorId: actor.id }) }));
  });

  it('rejects mappings to inactive master values before persistence', async () => {
    const prisma = {
      plantType: { findUnique: jest.fn().mockResolvedValue({ id: 'plant-1', enabled: false }) },
      equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'equipment-1', active: true }) },
    };
    const service = new MastersService(prisma as never);
    await expect(service.createPlantEquipmentMapping(actor, { plantTypeId: 'plant-1', equipmentId: 'equipment-1' }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates and audits an Industry-to-Equipment mapping', async () => {
    const row = { id: 'mapping-1', industryTypeId: 'industry-1', equipmentId: 'equipment-1', active: true };
    const tx = {
      industryEquipmentMapping: { create: jest.fn().mockResolvedValue(row) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      industryType: { findUnique: jest.fn().mockResolvedValue({ id: 'industry-1', active: true }) },
      equipment: { findUnique: jest.fn().mockResolvedValue({ id: 'equipment-1', active: true }) },
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new MastersService(prisma as never);
    const result = await service.createIndustryEquipmentMapping(actor, { industryTypeId: 'industry-1', equipmentId: 'equipment-1', sortOrder: 4 });
    expect(result).toEqual(row);
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'INDUSTRY_EQUIPMENT_LINKED', entityId: row.id }) }));
  });

  it('deactivates a mapping without deleting its historical row', async () => {
    const row = { id: 'mapping-1', active: false, sortOrder: 2 };
    const tx = {
      plantEquipmentMapping: { update: jest.fn().mockResolvedValue(row) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)) };
    const service = new MastersService(prisma as never);
    expect(await service.updatePlantEquipmentMapping(actor, 'mapping-1', { active: false })).toEqual(row);
    expect(tx.plantEquipmentMapping.update).toHaveBeenCalledWith(expect.objectContaining({ data: { active: false } }));
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'PLANT_EQUIPMENT_MAPPING_UPDATED' }) }));
  });

  it('prevents reactivating a mapping while its equipment is inactive', async () => {
    const tx = {
      plantEquipmentMapping: { findUnique: jest.fn().mockResolvedValue({ plantType: { enabled: true }, equipment: { active: false } }), update: jest.fn() },
      auditEvent: { create: jest.fn() },
    };
    const prisma = { $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)) };
    const service = new MastersService(prisma as never);
    await expect(service.updatePlantEquipmentMapping(actor, 'mapping-1', { active: true })).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.plantEquipmentMapping.update).not.toHaveBeenCalled();
  });
});
