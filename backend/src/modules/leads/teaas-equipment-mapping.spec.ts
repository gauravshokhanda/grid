import { BadRequestException } from '@nestjs/common';
import { LeadsService } from './leads.service';

describe('TEaaS equipment mapping validation', () => {
  it('rejects a submitted equipment id without an active mapping to the selected industry', async () => {
    const prisma = {
      industryType: { findFirst: jest.fn().mockResolvedValue({ id: 'industry-1' }) },
      industryEquipmentMapping: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new LeadsService(prisma as never) as unknown as {
      validateTeaasEquipmentMappings: (industryId: string, lines: Array<{ equipmentId: string }>) => Promise<void>;
    };
    await expect(service.validateTeaasEquipmentMappings('industry-1', [{ equipmentId: 'equipment-unmapped' }]))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('preserves a historical equipment link after its mapping is deactivated', async () => {
    const prisma = {
      industryType: { findFirst: jest.fn().mockResolvedValue(null) },
      industryEquipmentMapping: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new LeadsService(prisma as never) as unknown as {
      validateTeaasEquipmentMappings: (industryId: string, lines: Array<{ equipmentId: string }>, historicIds: Set<string>, historicIndustry: string) => Promise<void>;
    };
    await expect(service.validateTeaasEquipmentMappings('industry-old', [{ equipmentId: 'equipment-old' }], new Set(['equipment-old']), 'industry-old'))
      .resolves.toBeUndefined();
  });
});
