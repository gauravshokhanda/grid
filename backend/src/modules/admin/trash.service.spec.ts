import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TrashService } from './trash.service';

const admin = { id: 'admin-1', role: { key: 'ADMIN' }, permissions: [] } as never;
const member = { id: 'member-1', role: { key: 'MEMBER' }, permissions: [{ pageKey: 'TRASH', accessLevel: 1 }] } as never;

describe('TrashService', () => {
  it('limits standard-role Trash results to records deleted by the caller', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { trashEntry: { findMany, count: jest.fn().mockResolvedValue(0) } };
    const service = new TrashService(prisma as never);

    await service.list(member, {});

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ restoredAt: null, deletedById: 'member-1' }),
    }));
  });

  it('applies Admin module, deletion date and deleted-by filters using IST day bounds', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { trashEntry: { findMany, count: jest.fn().mockResolvedValue(0) }, lead: { findMany: jest.fn().mockResolvedValue([]) }, task: { findMany: jest.fn().mockResolvedValue([]) } };
    await new TrashService(prisma as never).list(admin, { entityType: 'Task', deletedById: 'member-2', from: '2026-12-12', to: '2026-12-12' });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ entityType: 'Task', deletedById: 'member-2', deletedAt: { gte: new Date('2026-12-11T18:30:00.000Z'), lt: new Date('2026-12-12T18:30:00.000Z') } }) }));
  });

  it('rejects invalid or reversed deletion date filters', async () => {
    const service = new TrashService({} as never);
    await expect(service.list(admin, { from: '2026-02-30' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list(admin, { from: '2026-12-12', to: '2026-12-11' })).rejects.toThrow('The deletion date range is reversed.');
  });

  it('denies Trash listing when a role has no explicit Trash permission', async () => {
    const service = new TrashService({} as never);
    await expect(service.list({ id: 'user-2', role: { key: 'MEMBER' }, permissions: [] } as never, {}))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not let a Member permanently delete even a known Trash entry', async () => {
    const service = new TrashService({} as never);
    await expect(service.permanentlyDelete(member, 'trash-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('hides an entry deleted by another Member during restore', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new TrashService({ trashEntry: { findFirst } } as never);

    await expect(service.restore(member, 'foreign-trash')).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-trash', restoredAt: null, deletedById: 'member-1' } });
  });

  it('validates a Task lead dependency before restore', async () => {
    const entry = { id: 'task-trash', entityType: 'Task', entityId: 'task-1' };
    const tx = { task: { findFirst: jest.fn().mockResolvedValue({ lead: { deletedAt: new Date() }, followUp: null }), updateMany: jest.fn() } };
    const prisma = { trashEntry: { findFirst: jest.fn().mockResolvedValue(entry) }, $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)) };
    await expect(new TrashService(prisma as never).restore(member, entry.id)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.task.updateMany).not.toHaveBeenCalled();
  });

  it('keeps surviving FieldVisit media metadata when a Lead is permanently deleted', async () => {
    const entry = { id: 'trash-1', entityType: 'Lead', entityId: 'lead-1', restoredAt: null };
    const tx = { lead: { findFirst: jest.fn().mockResolvedValue({ _count: { fieldVisits: 1, tasks: 0, attachments: 0 } }), delete: jest.fn().mockResolvedValue({}) }, trashEntry: { delete: jest.fn().mockResolvedValue({}) }, auditEvent: { create: jest.fn().mockResolvedValue({}) } };
    const prisma = {
      trashEntry: { findFirst: jest.fn().mockResolvedValue(entry) },
      leadAttachment: { findMany: jest.fn().mockResolvedValue([]) },
      fieldVisit: { findMany: jest.fn() },
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new TrashService(prisma as never);

    await service.permanentlyDelete(admin, 'trash-1');

    expect(tx.lead.delete).toHaveBeenCalledWith({ where: { id: 'lead-1' } });
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'TRASH_RECORD_PERMANENTLY_DELETED', details: expect.objectContaining({ dependencyCounts: expect.objectContaining({ fieldVisits: 1 }) }) }) }));
    expect(prisma.fieldVisit.findMany).not.toHaveBeenCalled();
  });

  it('preflights task dependencies and retains an audit summary on permanent delete', async () => {
    const entry = { id: 'trash-task', entityType: 'Task', entityId: 'task-1' };
    const dependencyCounts = { assignments: 1, comments: 2, attachments: 0, reminders: 1, activities: 3 };
    const tx = { task: { findFirst: jest.fn().mockResolvedValue({ _count: dependencyCounts }), delete: jest.fn().mockResolvedValue({}) }, trashEntry: { delete: jest.fn().mockResolvedValue({}) }, auditEvent: { create: jest.fn().mockResolvedValue({}) } };
    const prisma = { trashEntry: { findFirst: jest.fn().mockResolvedValue(entry) }, taskAttachment: { findMany: jest.fn().mockResolvedValue([]) }, $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)) };
    await new TrashService(prisma as never).permanentlyDelete(admin, entry.id);
    expect(tx.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'task-1', deletedAt: { not: null } }, select: expect.objectContaining({ _count: expect.any(Object) }) }));
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'TRASH_RECORD_PERMANENTLY_DELETED', details: { attachmentCount: 0, dependencyCounts } }) }));
  });

  it('rejects attachment keys that resolve outside private uploads', () => {
    const service = new TrashService({} as never) as any;
    expect(() => service.safeUploadPath({ area: 'leads', key: '..\\outside.txt' }))
      .toThrow(BadRequestException);
  });
});
