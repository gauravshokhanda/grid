import { BadRequestException } from '@nestjs/common';
import { compare } from 'bcryptjs';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const actor = { id: 'admin-1', email: 'admin@example.test', phone: null, displayName: 'Admin', role: { key: 'ADMIN', name: 'Admin' }, permissions: [], sessionId: 'session-1' };

  it('hashes a new password, returns no hash, and records the user creation in the same transaction', async () => {
    const created = { id: 'member-1', email: 'member@example.test', displayName: 'Member', status: 'ACTIVE', roleId: 'role-member' };
    const tx = {
      user: { create: jest.fn(async ({ data }: { data: { passwordHash: string } }) => { expect(await compare('temporary-password', data.passwordHash)).toBe(true); return created; }) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      role: { findUnique: jest.fn().mockResolvedValue({ id: 'role-member' }) },
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new UsersService(prisma as never);

    const result = await service.create(actor, { email: ' MEMBER@example.test ', password: 'temporary-password', displayName: ' Member ', roleId: 'role-member' });

    expect(result).toEqual(created);
    expect(tx.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: 'member@example.test', displayName: 'Member' }) }));
    expect(result).not.toHaveProperty('passwordHash');
    expect(tx.auditEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'USER_CREATED', actorId: actor.id }) }));
  });

  it('prevents deactivating the only active Admin', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'admin-2', role: { key: 'ADMIN' } }),
        count: jest.fn().mockResolvedValue(1),
      },
    };
    const service = new UsersService(prisma as never);
    await expect(service.setStatus(actor, 'admin-2', 'INACTIVE' as never)).rejects.toBeInstanceOf(BadRequestException);
  });
});
