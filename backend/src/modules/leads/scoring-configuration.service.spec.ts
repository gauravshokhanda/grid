import { ConflictException, ForbiddenException } from '@nestjs/common';
import { LeadsService } from './leads.service';
import { DEFAULT_INDUSTRIAL_RUBRIC } from './scoring-rubric';

const admin: any = { id: 'admin-local', role: { key: 'ADMIN' } };
const manager: any = { id: 'manager-local', role: { key: 'MANAGER' } };
const savedRow = { id: 'rubric-industrial', leadType: 'INDUSTRIAL', factorKey: 'RUBRIC_CONFIG', name: 'Industrial scoring rubric', maxPoints: 100, rulesText: JSON.stringify(DEFAULT_INDUSTRIAL_RUBRIC), sortOrder: 0, updatedAt: new Date('2026-12-11T10:00:00.000Z') };

function serviceWith(tx: any) {
  const prisma: any = { $transaction: jest.fn(async (operation: (client: any) => Promise<unknown>) => operation(tx)) };
  return { service: new LeadsService(prisma), prisma };
}

describe('Admin scoring configuration transaction', () => {
  it('denies Manager writes before opening a transaction', async () => {
    const { service, prisma } = serviceWith({});
    await expect(service.updateScoringConfiguration(manager, 'INDUSTRIAL', { rubric: DEFAULT_INDUSTRIAL_RUBRIC })).rejects.toThrow(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('persists the rubric, re-scores the active population and audits the operation', async () => {
    const tx: any = {
      scoringParameter: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue(savedRow) },
      lead: { findMany: jest.fn().mockResolvedValue([]) },
      auditEvent: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const { service, prisma } = serviceWith(tx);
    const result = await service.updateScoringConfiguration(admin, 'INDUSTRIAL', { rubric: DEFAULT_INDUSTRIAL_RUBRIC });
    expect(result).toMatchObject({ leadType: 'INDUSTRIAL', leadsRescored: 0, outcome: 'COMPLETED' });
    expect(tx.scoringParameter.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { leadType_factorKey: { leadType: 'INDUSTRIAL', factorKey: 'RUBRIC_CONFIG' } } }));
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorId: admin.id, action: 'SCORING_CONFIGURATION_UPDATED', details: expect.objectContaining({ affectedLeadCount: 0, outcome: 'COMPLETED' }) }) }));
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('aborts before audit when an affected lead cannot be re-scored', async () => {
    const tx: any = {
      scoringParameter: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue(savedRow) },
      lead: { findMany: jest.fn().mockResolvedValue([{ id: 'incomplete-lead' }]), findFirst: jest.fn().mockResolvedValue({ id: 'incomplete-lead', industrial: null, contacts: [], calculations: [] }) },
      auditEvent: { create: jest.fn() },
    };
    const { service } = serviceWith(tx);
    await expect(service.updateScoringConfiguration(admin, 'INDUSTRIAL', { rubric: DEFAULT_INDUSTRIAL_RUBRIC })).rejects.toThrow(/rolled back/);
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });

  it('rejects a stale expectedUpdatedAt version', async () => {
    const tx: any = { scoringParameter: { findUnique: jest.fn().mockResolvedValue(savedRow), upsert: jest.fn() } };
    const { service } = serviceWith(tx);
    await expect(service.updateScoringConfiguration(admin, 'INDUSTRIAL', { rubric: DEFAULT_INDUSTRIAL_RUBRIC, expectedUpdatedAt: '2026-12-10T10:00:00.000Z' })).rejects.toThrow(ConflictException);
    expect(tx.scoringParameter.upsert).not.toHaveBeenCalled();
  });

  it('does not repeat rescoring for an unchanged saved rubric', async () => {
    const tx: any = {
      scoringParameter: { findUnique: jest.fn().mockResolvedValue(savedRow), upsert: jest.fn() },
      lead: { findMany: jest.fn() }, auditEvent: { create: jest.fn() },
    };
    const { service } = serviceWith(tx);
    const result = await service.updateScoringConfiguration(admin, 'INDUSTRIAL', { rubric: DEFAULT_INDUSTRIAL_RUBRIC, expectedUpdatedAt: savedRow.updatedAt.toISOString() });
    expect(result).toMatchObject({ leadsRescored: 0, outcome: 'NO_CHANGE' });
    expect(tx.scoringParameter.upsert).not.toHaveBeenCalled();
    expect(tx.lead.findMany).not.toHaveBeenCalled();
    expect(tx.auditEvent.create).not.toHaveBeenCalled();
  });
});
