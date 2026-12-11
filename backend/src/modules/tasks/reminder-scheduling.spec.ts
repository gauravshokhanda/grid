import { createTaskReminderIfMissing } from './reminder-scheduling';

describe('task reminder idempotency', () => {
  const data = { taskId: 'task-1', remindAt: new Date('2026-12-12T10:00:00.000Z'), channel: 'APP' as const, recipientId: 'member-1', createdBy: 'member-1', recurDays: null };

  it('returns the existing exact reminder instead of inserting a duplicate', async () => {
    const existing = { id: 'reminder-1', remindAt: data.remindAt, channel: 'APP', recipientId: 'member-1', recurDays: null, sentAt: null };
    const tx = { $queryRaw: jest.fn().mockResolvedValue([]), taskReminder: { findFirst: jest.fn().mockResolvedValue(existing), create: jest.fn() } };
    await expect(createTaskReminderIfMissing(tx as never, data)).resolves.toEqual({ reminder: existing, created: false });
    expect(tx.taskReminder.create).not.toHaveBeenCalled();
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('creates a reminder when no matching task, time, channel and recipient exist', async () => {
    const created = { id: 'reminder-2', remindAt: data.remindAt, channel: 'APP', recipientId: 'member-1', recurDays: null, sentAt: null };
    const tx = { $queryRaw: jest.fn().mockResolvedValue([]), taskReminder: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue(created) } };
    await expect(createTaskReminderIfMissing(tx as never, data)).resolves.toEqual({ reminder: created, created: true });
    expect(tx.taskReminder.create).toHaveBeenCalledTimes(1);
  });
});
