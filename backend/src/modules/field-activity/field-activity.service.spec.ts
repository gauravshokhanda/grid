import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { FieldActivityService } from './field-activity.service';

const actor = { id: 'member-1', email: 'm@example.test', phone: null, displayName: 'Test Member', role: { key: 'MEMBER', name: 'Member' }, permissions: [], sessionId: 'session-1' };

describe('FieldActivityService working-day lifecycle', () => {
  const prisma: any = { user: { findUnique: jest.fn(), findMany: jest.fn() }, fieldSession: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() }, attendance: { findUnique: jest.fn(), upsert: jest.fn() }, auditEvent: { create: jest.fn() }, $transaction: jest.fn() };
  const tx: any = { $queryRaw: jest.fn(), fieldSession: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() }, auditEvent: { create: jest.fn() } };
  let service: FieldActivityService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((fn: (client: any) => Promise<unknown>) => fn(tx));
    service = new FieldActivityService(prisma);
  });

  it('creates one active session and returns the same session for a repeated start', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: actor.id, status: 'ACTIVE', isFieldBased: true, role: { key: 'MEMBER' } });
    tx.fieldSession.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'field-1', userId: actor.id, activeUserKey: actor.id, status: 'ACTIVE', startedAt: new Date('2026-12-11T03:30:00Z'), endedAt: null });
    tx.fieldSession.create.mockResolvedValue({ id: 'field-1', status: 'ACTIVE', startedAt: new Date('2026-12-11T03:30:00Z'), endedAt: null });
    const first = await service.startWorkingDay(actor as any, new Date('2026-12-11T03:30:00Z'));
    const second = await service.startWorkingDay(actor as any, new Date('2026-12-11T03:31:00Z'));
    expect(first).toMatchObject({ active: true, alreadyActive: false, session: { id: 'field-1' } });
    expect(second).toMatchObject({ active: true, alreadyActive: true, session: { id: 'field-1' } });
    expect(tx.fieldSession.create).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('rejects a non-field-based account before creating a session', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: actor.id, status: 'ACTIVE', isFieldBased: false, role: { key: 'MEMBER' } });
    await expect(service.startWorkingDay(actor as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns the complete overview shape when there are no field-based Members', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    const admin = { ...actor, id: 'admin-1', role: { key: 'ADMIN', name: 'Admin' } };
    const result = await service.adminOverview(admin as any, '2026-12-11');
    expect(result.summary).toEqual({ fieldMembers: 0, activeSessions: 0, onVisit: 0, travelling: 0, unplannedStops: 0, noSignal: 0, distanceMeters: 0, visits: 0 });
    expect(result.map).toMatchObject({ available: false });
    expect(result.members).toEqual([]);
  });

  it('limits a Manager overview query to active direct reports', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    const manager = { ...actor, id: 'manager-1', role: { key: 'MANAGER', name: 'Manager' } };
    await service.adminOverview(manager as any, '2026-12-11');
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'ACTIVE', isFieldBased: true, managerId: 'manager-1' }),
    }));
  });

  it('denies Members the team overview', async () => {
    await expect(service.adminOverview(actor as any, '2026-12-11')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('uses the saved office time and grace at the 200 m check-in boundary', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: actor.id, status: 'ACTIVE', office: { id: 'office-1', active: true, latitude: 0, longitude: 0, checkInRadiusMeters: 200 }, reportingSchedule: { officeCheckIn: '09:00', reportDue: '10:00', graceMinutes: 30, activeDaysMask: 31 } });
    prisma.attendance.findUnique.mockResolvedValue(null);
    prisma.attendance.upsert.mockImplementation(async ({ create }: any) => create);
    const atBoundary = await service.officeCheckIn(actor as any, { latitude: 0, longitude: 0.00179 } as any, new Date('2026-12-11T04:00:00Z'));
    expect(atBoundary.attendance.status).toBe('PRESENT');
    const afterBoundary = await service.officeCheckIn(actor as any, { latitude: 0, longitude: 0.00179 } as any, new Date('2026-12-11T04:01:00Z'));
    expect(afterBoundary.attendance.status).toBe('LATE');
    await expect(service.officeCheckIn(actor as any, { latitude: 0, longitude: 0.00181 } as any, new Date('2026-12-11T04:01:00Z'))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not mark an unscheduled working day late', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: actor.id, status: 'ACTIVE', office: { id: 'office-1', active: true, latitude: 0, longitude: 0, checkInRadiusMeters: 200 }, reportingSchedule: { officeCheckIn: '09:00', graceMinutes: 30, activeDaysMask: 31 } });
    prisma.attendance.findUnique.mockResolvedValue(null);
    prisma.attendance.upsert.mockImplementation(async ({ create }: any) => create);
    const result = await service.officeCheckIn(actor as any, { latitude: 0, longitude: 0 } as any, new Date('2026-12-12T05:00:00Z'));
    expect(result.attendance.status).toBe('PRESENT');
  });
});
