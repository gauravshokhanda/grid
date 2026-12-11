import { NotFoundException } from '@nestjs/common';
import { LeadsService } from './leads.service';

describe('LeadsService follow-up completion scope', () => {
  it('does not let a Member complete another owner’s follow-up', async () => {
    const prisma = {
      leadFollowUp: { findUnique: jest.fn().mockResolvedValue({ id: 'fu-x', leadId: 'lead-x', completedAt: null }), update: jest.fn() },
      lead: { findFirst: jest.fn().mockResolvedValue(null) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new LeadsService(prisma as never);
    const actor = { id: 'member-a', role: { key: 'MEMBER' } } as never;
    await expect(service.completeFollowUp('fu-x', actor)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.leadFollowUp.update).not.toHaveBeenCalled();
  });
});
