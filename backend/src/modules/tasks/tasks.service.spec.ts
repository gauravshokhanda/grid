import { NotFoundException } from '@nestjs/common';
import { TasksService } from './tasks.service';

describe('TasksService list assignment filters', () => {
  const member = { id: 'member-a', role: { key: 'MEMBER' } } as never;
  const manager = { id: 'manager-a', role: { key: 'MANAGER' } } as never;
  const admin = { id: 'admin-a', role: { key: 'ADMIN' } } as never;

  function setup() {
    const prisma = {
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'member-b' }]) },
      task: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(0) },
    };
    return { service: new TasksService(prisma as never), prisma };
  }

  it('does not let a Member replace their own task scope with another assignee', async () => {
    const { service, prisma } = setup();
    await expect(service.list({ assigneeId: 'member-b' } as never, member)).resolves.toMatchObject({ data: [], total: 0 });
    expect(prisma.task.findMany).not.toHaveBeenCalled();
    expect(prisma.task.count).not.toHaveBeenCalled();
  });

  it('keeps Manager assignee filters inside the active team scope', async () => {
    const { service, prisma } = setup();
    await expect(service.list({ assigneeId: 'member-c' } as never, manager)).resolves.toMatchObject({ data: [], total: 0 });
    expect(prisma.task.findMany).not.toHaveBeenCalled();
    await service.list({ assigneeId: 'member-b' } as never, manager);
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId: 'member-b' } } }) }));
  });

  it('allows Admin to filter any assignee', async () => {
    const { service, prisma } = setup();
    await service.list({ assigneeId: 'member-c' } as never, admin);
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId: 'member-c' } } }) }));
  });

  it('restricts task detail lookup to the caller assignment scope', async () => {
    const { service, prisma } = setup();
    await expect(service.findOne('task-1', member)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId: { in: ['member-a'] } } } }) }));
    await expect(service.findOne('task-1', manager)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.task.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ assignments: { some: { userId: { in: ['manager-a', 'member-b'] } } } }) }));
  });

  it('blocks status changes when the task is outside the caller assignment scope', async () => {
    const { service, prisma } = setup();
    await expect(service.changeStatus('foreign-task', { status: 'COMPLETED' } as never, member)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'foreign-task', assignments: { some: { userId: { in: ['member-a'] } } } }) }));
  });
});
