import { TodayController } from './today.controller';

describe('TodayController', () => {
  it('returns database-backed personal work counts without exposing unrelated records', async () => {
    const prisma = {
      task: { count: jest.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(1), findMany: jest.fn().mockResolvedValue([{ id: 'task-1', title: 'Call Member', dueAt: new Date(), priority: 'NORMAL', status: 'OPEN', lead: null }]) },
      leadFollowUp: { count: jest.fn().mockResolvedValue(2) },
      attendance: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const controller = new TodayController(prisma as never);
    const result = await controller.getToday({ authUser: { id: 'member-7' } } as never);

    expect(result).toMatchObject({ openTasks: 4, overdueTasks: 1, followUpsDue: 2, checkedIn: false });
    expect(prisma.task.count).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId: 'member-7' } } }) }));
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId: 'member-7' } } }) }));
    expect(result).not.toHaveProperty('retailMarginAmount');
  });
});
