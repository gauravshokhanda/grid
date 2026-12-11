import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PrismaService } from '../prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';

// ─── Mock PrismaService ───────────────────────────────────────────────
const mockPrisma = {
  user: { findMany: jest.fn(), count: jest.fn() },
  lead: { count: jest.fn(), findMany: jest.fn(), groupBy: jest.fn() },
  leadStageHistory: { count: jest.fn() },
  leadFollowUp: { count: jest.fn(), findMany: jest.fn() },
  task: { count: jest.fn(), findMany: jest.fn() },
  attendance: { count: jest.fn() },
};

const adminUser: AuthenticatedUser = {
  id: 'user-admin', email: 'admin@test.com', phone: null,
  displayName: 'Admin', role: { key: 'ADMIN', name: 'Admin' },
  permissions: [], sessionId: 'sess-1',
};

const memberUser: AuthenticatedUser = {
  id: 'user-member', email: 'member@test.com', phone: null,
  displayName: 'Member', role: { key: 'MEMBER', name: 'Member' },
  permissions: [], sessionId: 'sess-2',
};

const managerUser: AuthenticatedUser = {
  id: 'user-mgr', email: 'mgr@test.com', phone: null,
  displayName: 'Manager', role: { key: 'MANAGER', name: 'Manager' },
  permissions: [], sessionId: 'sess-3',
};

describe('DashboardService', () => {
  let service: DashboardService;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Default return values
    mockPrisma.user.findMany.mockResolvedValue([
      { id: 'user-admin', displayName: 'Admin', role: { key: 'ADMIN' } },
    ]);
    mockPrisma.user.count.mockResolvedValue(1);
    mockPrisma.lead.count.mockResolvedValue(0);
    mockPrisma.lead.findMany.mockResolvedValue([]);
    mockPrisma.lead.groupBy.mockResolvedValue([]);
    mockPrisma.leadStageHistory.count.mockResolvedValue(0);
    mockPrisma.leadFollowUp.count.mockResolvedValue(0);
    mockPrisma.leadFollowUp.findMany.mockResolvedValue([]);
    mockPrisma.task.count.mockResolvedValue(0);
    mockPrisma.task.findMany.mockResolvedValue([]);
    mockPrisma.attendance.count.mockResolvedValue(0);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
  });

  describe('summary()', () => {
    it('returns a valid response structure for Admin', async () => {
      const result = await service.summary({ range: 'month' }, adminUser);

      expect(result).toHaveProperty('dateRange');
      expect(result).toHaveProperty('operations');
      expect(result).toHaveProperty('leads');
      expect(result).toHaveProperty('tasks');
      expect(result).toHaveProperty('followUps');
      expect(result.dateRange).toHaveProperty('from');
      expect(result.dateRange).toHaveProperty('to');
      expect(result.dateRange).toHaveProperty('label');
    });

    it('includes team data for Admin', async () => {
      mockPrisma.user.findMany.mockResolvedValue([
        { id: 'user-admin', displayName: 'Admin', role: { key: 'ADMIN' } },
      ]);
      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.team).not.toBeNull();
    });

    it('does not include team data for Member', async () => {
      const result = await service.summary({ range: 'month' }, memberUser);
      expect(result.team).toBeNull();
    });

    it('scopes lead queries to member own records', async () => {
      await service.summary({ range: 'month' }, memberUser);
      // All lead.count calls should include ownerId constraint (string or {in:[...]})
      const countCalls = mockPrisma.lead.count.mock.calls;
      for (const [args] of countCalls) {
        if (args.where.ownerId !== undefined) {
          const ownerId = args.where.ownerId;
          const isOk = ownerId === memberUser.id
            || (typeof ownerId === 'object' && ownerId.in?.includes(memberUser.id));
          expect(isOk).toBe(true);
        }
      }
    });

    it('returns zero operations on empty database', async () => {
      const result = await service.summary({ range: 'month' }, memberUser);
      expect(result.operations.overdueTasks).toBe(0);
      expect(result.operations.followUpsDueToday).toBe(0);
      expect(result.operations.overdueFollowUps).toBe(0);
    });

    it('returns correct overdue task count', async () => {
      // task.count mock: first call = overdueTasks, rest = 0
      let taskCallCount = 0;
      mockPrisma.task.count.mockImplementation(() => {
        taskCallCount++;
        return Promise.resolve(taskCallCount === 1 ? 5 : 0);
      });
      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.operations.overdueTasks).toBe(5);
    });

    it('does not expose retail margins to non-Admin', async () => {
      mockPrisma.lead.findMany.mockResolvedValue([
        { calculations: [{ retailMarginAmount: '10000', fuelKgPerMonth: null, savingPerYear: null, score: null, priority: null }] },
      ]);
      const result = await service.summary({ range: 'month' }, memberUser);
      // RETAIL type stat should not have pipelineMarginPerMonth for non-admin
      expect(result.leads.byType.RETAIL.pipelineMarginPerMonth).toBeUndefined();
    });

    it('exposes retail margins to Admin', async () => {
      mockPrisma.lead.findMany.mockResolvedValue([
        { calculations: [{ retailMarginAmount: '10000', fuelKgPerMonth: null, savingPerYear: null, score: null, priority: null }],
          teaas: null },
      ]);
      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.leads.byType.RETAIL.pipelineMarginPerMonth).toBeDefined();
    });

    it('handles empty leadStageHistory gracefully', async () => {
      mockPrisma.leadStageHistory.count.mockResolvedValue(0);
      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.leads.wonInPeriod).toBe(0);
    });
  });

  describe('date range computation', () => {
    it('uses current month for range=month', async () => {
      const result = await service.summary({ range: 'month' }, memberUser);
      const now = new Date();
      expect(result.dateRange.from).toBeDefined();
      expect(new Date(result.dateRange.from).getMonth()).toBe(now.getMonth());
    });

    it('uses today for range=today', async () => {
      const result = await service.summary({ range: 'today' }, memberUser);
      expect(result.dateRange.label).toBe('Today');
    });

    it('uses custom range when from/to provided', async () => {
      const result = await service.summary({ from: '2026-11-01', to: '2026-11-30' }, memberUser);
      expect(result.dateRange.label).toBe('2026-11-01 – 2026-11-30');
    });
  });

  describe('operations()', () => {
    it('returns real-time operations data', async () => {
      mockPrisma.task.count.mockResolvedValue(3);
      mockPrisma.leadFollowUp.count.mockResolvedValue(2);
      const result = await service.operations(adminUser);
      expect(result).toHaveProperty('overdueTasks');
      expect(result).toHaveProperty('followUpsDueToday');
      expect(result).toHaveProperty('overdueFollowUps');
    });

    it('includes checkedInToday for Admin/Manager', async () => {
      mockPrisma.attendance.count.mockResolvedValue(4);
      const result = await service.operations(adminUser);
      expect(result.checkedInToday).toBe(4);
    });

    it('returns null checkedInToday for Member', async () => {
      const result = await service.operations(memberUser);
      expect(result.checkedInToday).toBeNull();
    });

    it('handles division by zero and empty datasets', async () => {
      mockPrisma.user.findMany.mockResolvedValue([]);
      await expect(service.operations(adminUser)).resolves.not.toThrow();
    });
  });

  describe('team performance', () => {
    it('scopes team to manager direct reports', async () => {
      mockPrisma.user.findMany.mockImplementation((args: any) => {
        if (args?.where?.managerId) {
          return Promise.resolve([{ id: 'member-1', displayName: 'Member One', role: { key: 'MEMBER' } }]);
        }
        return Promise.resolve([
          { id: 'user-mgr', displayName: 'Manager', role: { key: 'MANAGER' } },
          { id: 'member-1', displayName: 'Member One', role: { key: 'MEMBER' } },
        ]);
      });

      const result = await service.summary({ range: 'month' }, managerUser);
      expect(result.team).not.toBeNull();
      // Should include manager + their member
      const userIds = result.team!.map(r => r.userId);
      expect(userIds).toContain(managerUser.id);
    });

    it('returns empty team array when no members', async () => {
      mockPrisma.user.findMany.mockResolvedValue([]);
      const result = await service.summary({ range: 'month' }, managerUser);
      expect(result.team).toEqual([]);
    });
  });

  describe('pipeline aggregation', () => {
    it('groups pipeline by stage and leadType', async () => {
      mockPrisma.lead.groupBy.mockResolvedValue([
        { stage: 'NEW', leadType: 'INDUSTRIAL', _count: { id: 5 } },
        { stage: 'NEGOTIATION', leadType: 'INDUSTRIAL', _count: { id: 2 } },
        { stage: 'NEW', leadType: 'RETAIL', _count: { id: 3 } },
      ]);
      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.leads.pipeline).toHaveLength(3);
      const indPipeline = result.leads.pipeline.filter(p => p.leadType === 'INDUSTRIAL');
      expect(indPipeline).toHaveLength(2);
      expect(result.leads.pipeline.find(p => p.stage === 'NEW' && p.leadType === 'INDUSTRIAL')?.count).toBe(5);
    });
  });

  describe('industrial aggregates', () => {
    it('sums kgPerMonth and savingPerYear from latest calculations', async () => {
      mockPrisma.lead.findMany.mockImplementation((args: any) => {
        const lt = args?.where?.leadType;
        if (lt === 'INDUSTRIAL') {
          return Promise.resolve([
            { calculations: [{ fuelKgPerMonth: '10000', savingPerYear: '500000', score: 90, priority: 'HIGH' }] },
            { calculations: [{ fuelKgPerMonth: '5000', savingPerYear: '200000', score: 60, priority: 'NORMAL' }] },
            { calculations: [] },
          ]);
        }
        if (lt === 'RETAIL') {
          return Promise.resolve([
            { calculations: [{ retailMarginAmount: '8000' }] },
          ]);
        }
        // TEAAS
        return Promise.resolve([
          { teaas: { estimateJson: { gcalPerMonth: 12.5 } } },
        ]);
      });

      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.leads.byType.INDUSTRIAL.pipelineKgPerMonth).toBe(15000);
      expect(result.leads.byType.INDUSTRIAL.pipelineSavingPerYear).toBe(700000);
      expect(result.leads.byType.INDUSTRIAL.highPriority).toBe(1);
      expect(result.leads.byType.TEAAS.pipelineGcalPerMonth).toBe(12.5);
    });

    it('handles leads with no calculations', async () => {
      mockPrisma.lead.findMany.mockResolvedValue([
        { calculations: [], teaas: null },
      ]);
      const result = await service.summary({ range: 'month' }, adminUser);
      expect(result.leads.byType.INDUSTRIAL.pipelineKgPerMonth).toBe(0);
    });
  });

  describe('soft-deleted record exclusion', () => {
    it('excludes soft-deleted tasks from counts', async () => {
      await service.summary({ range: 'month' }, adminUser);
      const taskCountCalls = mockPrisma.task.count.mock.calls;
      for (const [args] of taskCountCalls) {
        expect(args.where.deletedAt).toBe(null);
      }
    });

    it('excludes soft-deleted leads from counts', async () => {
      await service.summary({ range: 'month' }, adminUser);
      const leadCountCalls = mockPrisma.lead.count.mock.calls;
      for (const [args] of leadCountCalls) {
        expect(args.where.deletedAt).toBe(null);
      }
    });
  });

  describe('multiple assignee duplicate prevention', () => {
    it('counts tasks not assignments — uses task.count not assignment.count', async () => {
      await service.summary({ range: 'month' }, adminUser);
      // Should use task.count, not taskAssignment.count
      expect(mockPrisma.task.count).toHaveBeenCalled();
      // Verify the where clause uses assignments.some (not direct assigneeId field)
      const calls = mockPrisma.task.count.mock.calls;
      for (const [args] of calls) {
        if (args.where.assignments) {
          expect(args.where.assignments).toHaveProperty('some');
        }
      }
    });
  });
});
