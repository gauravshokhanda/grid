import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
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

  it('keeps surviving FieldVisit media metadata when a Lead is permanently deleted', async () => {
    const entry = { id: 'trash-1', entityType: 'Lead', entityId: 'lead-1', restoredAt: null };
    const tx = { lead: { delete: jest.fn().mockResolvedValue({}) }, trashEntry: { delete: jest.fn().mockResolvedValue({}) }, auditEvent: { create: jest.fn().mockResolvedValue({}) } };
    const prisma = {
      trashEntry: { findFirst: jest.fn().mockResolvedValue(entry) },
      leadAttachment: { findMany: jest.fn().mockResolvedValue([]) },
      fieldVisit: { findMany: jest.fn() },
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new TrashService(prisma as never);

    await service.permanentlyDelete(admin, 'trash-1');

    expect(tx.lead.delete).toHaveBeenCalledWith({ where: { id: 'lead-1' } });
    expect(prisma.fieldVisit.findMany).not.toHaveBeenCalled();
  });

  it('rejects attachment keys that resolve outside private uploads', () => {
    const service = new TrashService({} as never) as any;
    expect(() => service.safeUploadPath({ area: 'leads', key: '..\\outside.txt' }))
      .toThrow(BadRequestException);
  });
});
