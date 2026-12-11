import { createLeadFollowUpIfDue, scheduleNextFollowUpTask } from './follow-up-scheduling';

describe('follow-up cadence scheduling', () => {
  afterEach(() => jest.useRealTimers());

  it('uses the configured lead-type/stage interval for new follow-ups', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-11T10:00:00.000Z'));
    const tx = {
      followUpParameter: { findUnique: jest.fn().mockResolvedValue({ enabled: true, offsetDays: 3 }) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      leadFollowUp: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'fu-1' }) },
    };
    const expectedDueAt = new Date(); expectedDueAt.setDate(expectedDueAt.getDate() + 3); expectedDueAt.setHours(0, 0, 0, 0);
    await createLeadFollowUpIfDue(tx as never, 'lead-1', 'INDUSTRIAL', 'CONTACTED', 'Follow-up after contact');
    expect(tx.leadFollowUp.create).toHaveBeenCalledWith({ data: expect.objectContaining({ leadId: 'lead-1', dueAt: expectedDueAt }) });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('does not duplicate an open follow-up or move its due date on a stage change', async () => {
    const existing = { id: 'pending-1' };
    const tx = {
      followUpParameter: { findUnique: jest.fn().mockResolvedValue({ enabled: true, offsetDays: 7 }) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      leadFollowUp: { findFirst: jest.fn().mockResolvedValue(existing), create: jest.fn() },
    };
    await expect(createLeadFollowUpIfDue(tx as never, 'lead-1', 'RETAIL', 'QUALIFIED', 'next')).resolves.toEqual(existing);
    expect(tx.leadFollowUp.create).not.toHaveBeenCalled();
  });

  it('treats a zero-day value as disabled, matching the existing cadence behavior', async () => {
    const tx = {
      followUpParameter: { findUnique: jest.fn().mockResolvedValue({ enabled: true, offsetDays: 0 }) },
      $queryRaw: jest.fn(),
      leadFollowUp: { findFirst: jest.fn(), create: jest.fn() },
    };
    await expect(createLeadFollowUpIfDue(tx as never, 'lead-1', 'INDUSTRIAL', 'NEW', 'new')).resolves.toBeNull();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });

  it('creates one task-linked follow-up after completion using the current stage interval', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-11T10:00:00.000Z'));
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      lead: { findFirst: jest.fn().mockResolvedValue({ stage: 'NEW', leadType: 'TEAAS' }) },
      followUpParameter: { findUnique: jest.fn().mockResolvedValue({ enabled: true, offsetDays: 2 }) },
      leadFollowUp: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'fu-2' }) },
      task: { create: jest.fn().mockResolvedValue({ id: 'task-2' }) },
    };
    const expectedDueAt = new Date(); expectedDueAt.setDate(expectedDueAt.getDate() + 2); expectedDueAt.setHours(0, 0, 0, 0);
    await scheduleNextFollowUpTask(tx as never, 'lead-2', 'member-1');
    expect(tx.task.create).toHaveBeenCalledWith({ data: expect.objectContaining({ leadId: 'lead-2', dueAt: expectedDueAt }), select: { id: true } });
    expect(tx.leadFollowUp.create).toHaveBeenCalledWith({ data: expect.objectContaining({ leadId: 'lead-2', taskId: 'task-2' }) });
  });
});
