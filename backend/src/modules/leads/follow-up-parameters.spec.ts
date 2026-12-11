import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { LeadStage, LeadType } from '@prisma/client';
import { LeadsService } from './leads.service';

describe('Admin follow-up parameter configuration', () => {
  const manager = { id: 'manager-1', role: { key: 'MANAGER' } } as never;
  const admin = { id: 'admin-1', role: { key: 'ADMIN' } } as never;
  const rows = (Object.values(LeadType) as LeadType[]).flatMap(leadType => (Object.values(LeadStage) as LeadStage[]).map(stage => ({
    id: `${leadType}-${stage}`, leadType, stage,
    offsetDays: stage === 'NEW' ? 2 : null,
    enabled: stage === 'NEW', updatedAt: new Date('2026-12-01T00:00:00Z'),
  })));

  it('denies Manager reads and writes before database access', async () => {
    const transaction = jest.fn();
    const service = new LeadsService({ $transaction: transaction } as never);
    await expect(service.getFollowUpParameters(manager)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.updateFollowUpParameters(manager, { items: [] } as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns a complete lead type/stage matrix for Admin', async () => {
    const findMany = jest.fn().mockResolvedValue(rows);
    const service = new LeadsService({ followUpParameter: { findMany } } as never);
    const result = await service.getFollowUpParameters(admin);
    expect(result).toHaveLength(27);
    expect(result.find(row => row.leadType === 'TEAAS' && row.stage === 'WON')).toMatchObject({ enabled: false, offsetDays: null });
  });

  it('validates a complete unique matrix and audits changes without touching pending follow-ups', async () => {
    const saved = rows.map(row => row.leadType === 'INDUSTRIAL' && row.stage === 'NEW' ? { ...row, offsetDays: 4 } : row);
    const findMany = jest.fn().mockResolvedValueOnce(rows).mockResolvedValueOnce(saved);
    const upsert = jest.fn().mockResolvedValue({});
    const auditCreate = jest.fn().mockResolvedValue({});
    const transaction = jest.fn(async (work: (tx: any) => Promise<unknown>) => work({
      followUpParameter: { findMany, upsert }, auditEvent: { create: auditCreate },
    }));
    const service = new LeadsService({ $transaction: transaction } as never);
    const items = rows.map(row => ({ leadType: row.leadType, stage: row.stage, offsetDays: row.offsetDays, enabled: row.enabled }));
    items.find(row => row.leadType === 'INDUSTRIAL' && row.stage === 'NEW')!.offsetDays = 4;
    const result = await service.updateFollowUpParameters(admin, { items } as never);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      actorId: 'admin-1', action: 'FOLLOW_UP_PARAMETERS_UPDATED',
      details: expect.objectContaining({ pendingFollowUpsRescheduled: 0 }),
    }) });
    expect(result).toMatchObject({ changed: 1, pendingFollowUpsRescheduled: 0 });
  });

  it('rejects an incomplete matrix before opening a database transaction', async () => {
    const transaction = jest.fn();
    const service = new LeadsService({ $transaction: transaction } as never);
    await expect(service.updateFollowUpParameters(admin, { items: [] } as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects an enabled zero-day interval', async () => {
    const transaction = jest.fn();
    const service = new LeadsService({ $transaction: transaction } as never);
    const items = rows.map(row => ({ leadType: row.leadType, stage: row.stage, offsetDays: row.offsetDays, enabled: row.enabled }));
    items.find(row => row.leadType === 'INDUSTRIAL' && row.stage === 'CONTACTED')!.offsetDays = 0;
    items.find(row => row.leadType === 'INDUSTRIAL' && row.stage === 'CONTACTED')!.enabled = true;
    await expect(service.updateFollowUpParameters(admin, { items } as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });
});
