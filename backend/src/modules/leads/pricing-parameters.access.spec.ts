import { ForbiddenException } from '@nestjs/common';
import { LeadsService } from './leads.service';
import { calculateRetailLead } from './calculations-bridge';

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
    const record = { id: 'price-1', effectiveFrom: new Date('2026-12-01T00:00:00Z'), effectiveTo: null, lpgPricePerKg: '100', netOffPerKg: '0', transportPerKg: '0', maintenancePercent: '0', preHeatPerUnit: '0', lpgCo2KgPerKg: '2.9816', reason: 'Test change' };
    const create = jest.fn().mockResolvedValue(record);
    const audit = jest.fn().mockResolvedValue({});
    const prisma = { $transaction: jest.fn(async (work: (tx: any) => Promise<unknown>) => work({ pricingParameter: { create, findMany: jest.fn().mockResolvedValue([]) }, lead: { findMany: jest.fn().mockResolvedValue([]) }, auditEvent: { create: audit } })) };
    const service = new LeadsService(prisma as never);
    const result = await service.addPricingParameter(admin, { effectiveFrom: '2026-12-01', lpgPricePerKg: '100', reason: 'Test change' } as never);
    expect(result).toEqual({ ...record, leadsRescored: 0 });
    expect(audit).toHaveBeenCalledWith({ data: expect.objectContaining({ actorId: admin.id, entityId: record.id, action: 'PRICING_PARAMETER_CREATED' }) });
  });

  it('preserves Decimal.js precision for Retail price and margin totals', () => {
    const result = calculateRetailLead([
      { cylinderType: '19 kg', quantityPerMonth: '12.5', ourPrice: null, discountWeOffer: '0.1234' },
    ], { '19 kg': { priceInclGst: '1690.1234', margin: '165.4321' } });
    expect(result.dealValuePerMonth).toBe('21126.5425');
    expect(result.marginPerMonth).toBe('2066.3588');
    expect(result.marginPerYear).toBe('24796.3050');
  });

  it('uses the V101 monthly Retail margin and score formula exactly', () => {
    const result = calculateRetailLead([
      { cylinderType: '19 kg', quantityPerMonth: '10', ourPrice: null, discountWeOffer: '20' },
    ], { '19 kg': { priceInclGst: '1690.00', margin: '150.00' } });
    expect(result.marginPerMonth).toBe('1300.0000');
    expect(result.dealValuePerMonth).toBe('16900.0000');
    expect(result.score).toBe(0);
    expect(result.priority).toBe('LOW');
  });
});
