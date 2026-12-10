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
});
