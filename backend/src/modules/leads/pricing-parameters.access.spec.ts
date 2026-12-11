import { ForbiddenException } from '@nestjs/common';
import { LeadsService } from './leads.service';

describe('Pricing parameter administration access', () => {
  const manager = { id: 'manager-1', email: null, phone: null, displayName: 'Manager', role: { key: 'MANAGER', name: 'Manager' }, permissions: [], sessionId: 's1' };
  const admin = { ...manager, id: 'admin-1', role: { key: 'ADMIN', name: 'Admin' } };

  it('rejects non-Admin price-basis writes before touching the database', async () => {
    const transaction = jest.fn();
    const service = new LeadsService({ $transaction: transaction } as never);
    await expect(service.addPricingParameter(manager, { effectiveFrom: '2026-12-01', lpgPricePerKg: '100' } as never))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('audits an Admin price-basis write transactionally', async () => {
    const record = { id: 'price-1', effectiveFrom: new Date('2026-12-01T00:00:00Z') };
    const create = jest.fn().mockResolvedValue(record);
    const audit = jest.fn().mockResolvedValue({});
    const prisma = { $transaction: jest.fn(async (work: (tx: any) => Promise<unknown>) => work({ pricingParameter: { create }, auditEvent: { create: audit } })) };
    const service = new LeadsService(prisma as never);
    const result = await service.addPricingParameter(admin, { effectiveFrom: '2026-12-01', lpgPricePerKg: '100' } as never);
    expect(result).toEqual(record);
    expect(audit).toHaveBeenCalledWith({ data: expect.objectContaining({ actorId: admin.id, entityId: record.id, action: 'PRICING_PARAMETER_CREATED' }) });
  });
});
