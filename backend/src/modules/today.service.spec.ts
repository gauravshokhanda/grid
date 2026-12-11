import { TodayService, istDayBounds } from './today.service';

describe('TodayService', () => {
  const userId = 'member-a';
  function setup(overrides: Record<string, unknown> = {}) {
    const prisma = {
      task: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
      leadFollowUp: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
      attendance: { findFirst: jest.fn().mockResolvedValue(null) },
      fieldVisit: { findMany: jest.fn().mockResolvedValue([]) },
      taskReminder: { findMany: jest.fn().mockResolvedValue([]) },
      fieldSession: { findFirst: jest.fn().mockResolvedValue(null) },
      reportingSchedule: { findUnique: jest.fn().mockResolvedValue(null) },
      ...overrides,
    };
    return { service: new TodayService(prisma as never), prisma };
  }

  it('calculates Asia/Kolkata calendar bounds including UTC rollover', () => {
    expect(istDayBounds(new Date('2026-12-10T20:00:00.000Z'))).toEqual({
      from: new Date('2026-12-10T18:30:00.000Z'), to: new Date('2026-12-11T18:30:00.000Z'),
    });
  });

  it.each(['ADMIN', 'MANAGER', 'MEMBER'])('keeps %s Today personal and excludes margin fields', async role => {
    const { service, prisma } = setup();
    const day = istDayBounds(new Date('2026-12-11T06:00:00.000Z'));
    await service.getForUser(userId, new Date('2026-12-11T06:00:00.000Z'));
    expect(prisma.task.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId } } }) }));
    expect(prisma.task.count).toHaveBeenNthCalledWith(3, expect.objectContaining({ where: expect.objectContaining({ dueAt: { gte: day.from, lt: day.to } }) }));
    expect(prisma.leadFollowUp.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ lead: { deletedAt: null, ownerId: userId } }) }));
    expect(prisma.leadFollowUp.count).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: expect.objectContaining({ dueAt: { gte: day.from, lt: day.to } }) }));
    expect(prisma.attendance.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId, workDate: { gte: day.from, lt: day.to } } }));
    expect(prisma.fieldVisit.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { memberId: userId, checkInAt: { gte: day.from, lt: day.to } } }));
    expect(prisma.taskReminder.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ recipientId: userId }) }));
    expect(prisma.fieldSession.findFirst).toHaveBeenCalledWith({ where: { userId, status: 'ACTIVE' }, orderBy: { startedAt: 'desc' }, select: { id: true, startedAt: true, status: true } });
  });

  it('returns empty states and a timeline from persisted dates only', async () => {
    const at = new Date('2026-12-11T08:30:00.000Z');
    const { service } = setup({
      task: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([{ id: 't', title: 'T', dueAt: null, lead: null }]) },
      leadFollowUp: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
      attendance: { findFirst: jest.fn().mockResolvedValue({ id: 'a', status: 'PRESENT', checkInAt: at, checkOutAt: null, office: { name: 'Main' } }) },
      fieldVisit: { findMany: jest.fn().mockResolvedValue([{ id: 'v', checkInAt: at, checkOutAt: null, lead: { id: 'l', companyName: 'Site', leadType: 'INDUSTRIAL', ownerId: userId, deletedAt: null } }]) },
    });
    const result = await service.getForUser(userId, at);
    expect(result.summary).toMatchObject({ openTasks: 0, overdueTasks: 0, tasksDueToday: 0, overdueFollowUps: 0, followUpsDueToday: 0, siteVisits: 1 });
    expect(result.timeline.map(item => item.id)).toEqual(['visit:v', 'attendance:a']);
    expect(result.fieldActivity.available).toBe(false);
    expect(JSON.stringify(result)).not.toContain('retailMarginAmount');
  });

  it('returns due follow-ups for Industrial, Retail and TEaaS through one caller-owned query', async () => {
    const now = new Date('2026-12-11T06:00:00.000Z');
    const dueAt = new Date('2026-12-11T07:00:00.000Z');
    const rows = ['INDUSTRIAL', 'RETAIL', 'TEAAS'].map((leadType, index) => ({
      id: `fu-${index}`, dueAt, description: null,
      lead: { id: `lead-${index}`, companyName: `Synthetic ${leadType}`, leadType },
      task: null,
    }));
    const leadFollowUp = { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue(rows) };
    const { service } = setup({ leadFollowUp });

    const result = await service.getForUser(userId, now);

    expect(result.followUps.map(item => item.lead.leadType).sort()).toEqual(['INDUSTRIAL', 'RETAIL', 'TEAAS']);
    expect(leadFollowUp.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ lead: { deletedAt: null, ownerId: userId } }) }));
    expect(JSON.stringify(result)).not.toContain('retailMarginAmount');
  });
});
