import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TasksService } from '../tasks/tasks.service';
import { LeadsService } from '../leads/leads.service';
import { TrashService } from '../admin/trash.service';
import { AuthService } from './auth.service';
import { AuthenticatedUser } from './auth.types';

const actor = (grants: AuthenticatedUser['grants']): AuthenticatedUser => ({
  id: 'self', email: null, phone: null, displayName: 'Synthetic', sessionId: 'session',
  role: { key: 'CUSTOM_test', name: 'Custom' }, permissions: [], grants,
});
const taskActor = (actions: string[], scope: 'OWN' | 'TEAM' | 'ALL' = 'OWN') => actor([{ moduleKey: 'TASKS', actions, scope }]);

describe('Dynamic role service boundaries', () => {
  it('cannot complete a lead follow-up through task status without Complete permission', async () => {
    const service = new TasksService({ task: { findFirst: jest.fn().mockResolvedValue({ id: 't', followUp: { id: 'f', leadId: 'hidden', completedAt: null } }) } } as never);
    await expect(service.changeStatus('t', { status: 'COMPLETED' } as never, taskActor(['view', 'status'], 'ALL'))).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('denies task status, delete, download and trash restore without actions', async () => {
    const tasks = new TasksService({} as never);
    const user = taskActor(['view']);
    await expect(tasks.changeStatus('t', { status: 'COMPLETED' } as never, user)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(tasks.remove('t', user)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(tasks.getAttachmentFile('a', user)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(new TrashService({} as never).restore(actor([{ moduleKey: 'TRASH', actions: ['view'], scope: 'OWN' }]), 't')).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('prevents reminder recipients outside assignment scope', async () => {
    const service = new TasksService({ task: { findFirst: jest.fn().mockResolvedValue({ id: 't' }) } } as never);
    await expect(service.addReminder('t', { remindAt: new Date().toISOString(), recipientId: 'outsider' }, 'self', taskActor(['view', 'reminder', 'assign']))).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('does not attach tasks to inaccessible leads', async () => {
    const service = new TasksService({ lead: { findFirst: jest.fn().mockResolvedValue(null) } } as never);
    await expect(service.create({ title: 'Synthetic', leadId: 'hidden' }, 'self', taskActor(['view', 'create']))).rejects.toBeInstanceOf(NotFoundException);
  });
  it('checks note permission against the actual lead type', async () => {
    const user = actor([
      { moduleKey: 'RETAIL_LEADS', actions: ['view', 'note'], scope: 'ALL' },
      { moduleKey: 'INDUSTRIAL_LEADS', actions: ['view'], scope: 'ALL' },
    ]);
    const service = new LeadsService({ lead: { findFirst: jest.fn().mockResolvedValue({ id: 'l', leadType: 'INDUSTRIAL' }) } } as never);
    await expect(service.addNote(user, 'l', { body: 'Denied' })).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('intersects follow-up visibility with lead visibility on completion', async () => {
    const user = actor([
      { moduleKey: 'RETAIL_LEADS', actions: ['view'], scope: 'ALL' },
      { moduleKey: 'FOLLOW_UPS', actions: ['view', 'complete'], scope: 'OWN' },
    ]);
    const prisma = {
      leadFollowUp: { findUnique: jest.fn().mockResolvedValue({ id: 'f', leadId: 'l' }) },
      lead: { findFirst: jest.fn().mockResolvedValueOnce({ id: 'l' }).mockResolvedValueOnce(null) },
    };
    await expect(new LeadsService(prisma as never).completeFollowUp('f', user)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.lead.findFirst.mock.calls[1][0].where.OR[0].AND).toContainEqual({ ownerId: { in: ['self'] } });
  });
  it('returns only active scoped assignment IDs and names', async () => {
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([{ id: 'self', displayName: 'Synthetic' }]) } };
    const service = new AuthService(prisma as never, {} as never, {} as never);
    await expect(service.assignmentOptions(taskActor(['view']), 'TASKS')).rejects.toBeInstanceOf(ForbiddenException);
    await service.assignmentOptions(taskActor(['view', 'assign']), 'TASKS');
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'ACTIVE', role: { active: true }, id: { in: ['self'] } }, select: { id: true, displayName: true },
    }));
    await expect(service.assignmentOptions(taskActor(['view', 'assign']), 'ADMIN_USERS')).rejects.toBeInstanceOf(ForbiddenException);
  });
});
