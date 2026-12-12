import { SystemActivityService, redactAuditDetails } from './system-activity.service';

describe('SystemActivityService', () => {
  it('applies bounded pagination, filters and redacts secret fields', async () => {
    const findMany = jest.fn().mockResolvedValue([{
      id: 'event-1', action: 'USER_UPDATED', entityType: 'User', entityId: 'user-1', actorId: 'admin-1',
      details: { changedFields: ['displayName'], passwordHash: 'secret', nested: { refreshToken: 'secret' } },
      createdAt: new Date('2026-12-10T18:30:00.000Z'), actor: { displayName: 'Admin' },
    }]);
    const service = new SystemActivityService({ auditEvent: { findMany } } as never);

    const result = await service.list({ from: '2026-12-11', to: '2026-12-11', actorId: 'admin-1', q: 'user', page: 2, limit: 20 });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 20, take: 21,
      where: expect.objectContaining({ actorId: 'admin-1', createdAt: expect.any(Object), OR: expect.any(Array) }),
    }));
    expect(result.pagination).toEqual({ page: 2, limit: 20, hasMore: false, nextPage: null });
    expect(result.data[0].module).toBe('Users');
    expect(result.data[0].details).toEqual({ changedFields: ['displayName'], passwordHash: '[REDACTED]', nested: { refreshToken: '[REDACTED]' } });
  });

  it('filters activities by module and maps unlisted record types without losing their module key', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'event-1', entityType: 'Task', details: {}, createdAt: new Date(), actor: null }]);
    const service = new SystemActivityService({ auditEvent: { findMany } } as never);
    const result = await service.list({ module: 'Tasks' });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { entityType: { in: ['Task'] } } }));
    expect(result.data[0].module).toBe('Tasks');
  });

  it('rejects invalid or reversed date filters', async () => {
    const service = new SystemActivityService({ auditEvent: { findMany: jest.fn() } } as never);
    await expect(service.list({ from: '2026-02-30' })).rejects.toThrow('Provide a valid activity date.');
    await expect(service.list({ from: '2026-12-12', to: '2026-12-11' })).rejects.toThrow('The activity date range is reversed.');
  });

  it('redacts sensitive keys recursively without altering ordinary audit fields', () => {
    expect(redactAuditDetails({ email: 'member@example.test', accessToken: 'secret', list: [{ otpCode: '123456' }] }))
      .toEqual({ email: 'member@example.test', accessToken: '[REDACTED]', list: [{ otpCode: '[REDACTED]' }] });
  });
});
