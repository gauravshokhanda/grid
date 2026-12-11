import { OfficeSettingsService } from './office-settings.service';

describe('OfficeSettingsService', () => {
  const actor = {
    id: 'admin-1', email: null, phone: null, displayName: 'Admin',
    role: { key: 'ADMIN', name: 'Admin' }, permissions: [], sessionId: 'session-1',
  };

  it('creates offices using the signed 200 m radius', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'office-1', checkInRadiusMeters: 200 });
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma = {
      $transaction: jest.fn(async (callback: (tx: any) => Promise<unknown>) => callback({
        office: { create }, auditEvent: { create: auditCreate },
      })),
    };
    const service = new OfficeSettingsService(prisma as never);

    await service.createOffice(actor, { name: 'Test office', latitude: 17, longitude: 78 });

    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ checkInRadiusMeters: 200 }) });
    expect(auditCreate).toHaveBeenCalledTimes(1);
  });

  it('rejects mismatched coordinate pairs before writing', async () => {
    const transaction = jest.fn();
    const service = new OfficeSettingsService({ $transaction: transaction } as never);

    await expect(service.createOffice(actor, { name: 'Invalid office', latitude: 17 }))
      .rejects.toThrow('Office latitude and longitude must be saved together.');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('searches office names and addresses', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new OfficeSettingsService({ office: { findMany } } as never);
    await service.listOffices(' South ');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { OR: [{ name: { contains: 'South' } }, { address: { contains: 'South' } }] } }));
  });

  it('rejects a timezone other than Asia/Kolkata before writing', async () => {
    const transaction = jest.fn();
    const service = new OfficeSettingsService({ $transaction: transaction } as never);
    await expect(service.saveReportingSchedule(actor, 'member-1', { timezone: 'UTC' }))
      .rejects.toThrow('Reporting timezone must be Asia/Kolkata.');
    expect(transaction).not.toHaveBeenCalled();
  });
});
