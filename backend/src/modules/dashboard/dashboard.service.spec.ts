import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LeadStage, LeadType, TaskStatus } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import { PrismaService } from '../prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';

const mockPrisma = {
  user: { findMany: jest.fn(), count: jest.fn() },
  lead: { findMany: jest.fn(), groupBy: jest.fn() },
  leadStageHistory: { findMany: jest.fn() },
  task: { groupBy: jest.fn(), count: jest.fn() },
  leadFollowUp: { count: jest.fn() },
  attendance: { findMany: jest.fn() },
  fieldVisit: { findMany: jest.fn() },
};

const memberPermissions = [{ pageKey: 'DASHBOARD', accessLevel: 1 }];
const admin: AuthenticatedUser = {
  id: 'admin-1', email: 'admin@example.test', phone: null, displayName: 'Admin',
  role: { key: 'ADMIN', name: 'Admin' }, permissions: [], sessionId: 'session-admin',
};
const manager: AuthenticatedUser = {
  id: 'manager-1', email: 'manager@example.test', phone: null, displayName: 'Manager',
  role: { key: 'MANAGER', name: 'Manager' }, permissions: memberPermissions, sessionId: 'session-manager',
};
const member: AuthenticatedUser = {
  id: 'member-1', email: 'member@example.test', phone: null, displayName: 'Member',
  role: { key: 'MEMBER', name: 'Member' }, permissions: memberPermissions, sessionId: 'session-member',
};
const customWithoutDashboard: AuthenticatedUser = {
  ...member, id: 'custom-1', role: { key: 'CUSTOM_SALES', name: 'Custom Sales' }, permissions: [], sessionId: 'session-custom',
};

const users = [
  { id: admin.id, displayName: 'Admin', role: { key: 'ADMIN' }, office: null },
  { id: manager.id, displayName: 'Manager', role: { key: 'MANAGER' }, office: null },
  { id: member.id, displayName: 'Member', role: { key: 'MEMBER' }, office: { name: 'Hyderabad' } },
];

describe('DashboardService', () => {
  let service: DashboardService;
  let moduleRef: TestingModule;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma.user.findMany.mockImplementation((args: any) => {
      if (args?.where?.managerId) return Promise.resolve([users[2]]);
      if (args?.where?.id?.in) return Promise.resolve(users.filter((user) => args.where.id.in.includes(user.id)));
      return Promise.resolve([users[0]]);
    });
    mockPrisma.user.count.mockResolvedValue(1);
    mockPrisma.lead.findMany.mockResolvedValue([]);
    mockPrisma.lead.groupBy.mockResolvedValue([]);
    mockPrisma.leadStageHistory.findMany.mockResolvedValue([]);
    mockPrisma.task.groupBy.mockResolvedValue([]);
    mockPrisma.task.count.mockResolvedValue(0);
    mockPrisma.leadFollowUp.count.mockResolvedValue(0);
    mockPrisma.attendance.findMany.mockResolvedValue([]);
    mockPrisma.fieldVisit.findMany.mockResolvedValue([]);

    moduleRef = await Test.createTestingModule({
      providers: [DashboardService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = moduleRef.get(DashboardService);
  });

  afterEach(async () => { await moduleRef.close(); });

  it('returns the complete database-backed Dashboard shape for the organization', async () => {
    const result = await service.summary({ range: '6' }, admin);
    expect(result.scope).toBe('ORGANIZATION');
    expect(result.sales.current.leadsCreated).toBe(0);
    expect(result.leads.pipeline).toEqual([]);
    expect(result.leads.priorityDistribution.INDUSTRIAL.UNRATED).toBe(0);
    expect(result.tasks.total).toBe(0);
    expect(result.followUps.pending).toBe(0);
    expect(result.fieldActivity.status).toBe('SCHEMA_ONLY');
    expect(result.leave.available).toBe(false);
  });

  it('scopes Member metrics and task filters to the authenticated Member', async () => {
    await service.summary({ range: 'today' }, member);
    const leadQueries = [...mockPrisma.lead.findMany.mock.calls.map(([args]) => args), ...mockPrisma.lead.groupBy.mock.calls.map(([args]) => args)];
    for (const query of leadQueries) expect(query.where.ownerId).toEqual({ in: [member.id] });
    for (const [args] of mockPrisma.task.groupBy.mock.calls) {
      expect(args.where.assignments.some.userId).toEqual({ in: [member.id] });
    }
    expect(mockPrisma.attendance.findMany.mock.calls[0][0].where.userId).toEqual({ in: [member.id] });
    expect(mockPrisma.fieldVisit.findMany.mock.calls[0][0].where.memberId).toEqual({ in: [member.id] });
  });

  it('restricts Managers to their own records and active direct reports', async () => {
    await service.summary({ range: '6' }, manager);
    const managerQuery = mockPrisma.user.findMany.mock.calls.find(([args]) => args.where?.managerId === manager.id)?.[0];
    expect(managerQuery.where.status).toBe('ACTIVE');
    const groupWhere = mockPrisma.lead.groupBy.mock.calls[0][0].where;
    expect(groupWhere.ownerId.in).toEqual([manager.id, member.id]);
  });

  it('denies a custom role without Dashboard permission at the service boundary', async () => {
    await expect(service.summary({ range: '6' }, customWithoutDashboard)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('counts each lead once when it reaches a stage multiple times in a period', async () => {
    const createdAt = new Date('2026-12-02T08:00:00.000Z');
    mockPrisma.lead.findMany.mockResolvedValueOnce([
      { id: 'lead-1', createdAt, leadType: LeadType.INDUSTRIAL, ownerId: member.id },
    ]).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'lead-1' }]);
    mockPrisma.leadStageHistory.findMany.mockResolvedValueOnce([
      { leadId: 'lead-1', toStage: LeadStage.PROPOSAL_SENT, changedAt: createdAt, lead: { id: 'lead-1', leadType: LeadType.INDUSTRIAL, ownerId: member.id } },
      { leadId: 'lead-1', toStage: LeadStage.PROPOSAL_SENT, changedAt: new Date(createdAt.getTime() + 1000), lead: { id: 'lead-1', leadType: LeadType.INDUSTRIAL, ownerId: member.id } },
      { leadId: 'lead-1', toStage: LeadStage.WON, changedAt: createdAt, lead: { id: 'lead-1', leadType: LeadType.INDUSTRIAL, ownerId: member.id } },
    ]).mockResolvedValueOnce([]);
    const result = await service.summary({ range: 'custom', from: '2026-12-01', to: '2026-12-10' }, member);
    expect(result.sales.current).toMatchObject({ leadsCreated: 1, proposalsSent: 1, won: 1 });
    expect(result.leads.byType.INDUSTRIAL.proposalsSentInPeriod).toBe(1);
    expect(result.leads.byType.INDUSTRIAL.wonInPeriod).toBe(1);
  });

  it('does not count a lead as Won when its current stage is no longer Won', async () => {
    const movedAt = new Date('2026-12-02T08:00:00.000Z');
    mockPrisma.leadStageHistory.findMany.mockResolvedValueOnce([
      { leadId: 'lead-reopened', toStage: LeadStage.WON, changedAt: movedAt, lead: { id: 'lead-reopened', leadType: LeadType.INDUSTRIAL, ownerId: member.id } },
    ]).mockResolvedValueOnce([]);
    mockPrisma.lead.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'lead-currently-lost' }]);
    const result = await service.summary({ range: 'custom', from: '2026-12-01', to: '2026-12-10' }, member);
    expect(result.sales.current.won).toBe(0);
    expect(result.leads.byType.INDUSTRIAL.wonInPeriod).toBe(0);
  });

  it('aggregates financial values as exact decimals and annualizes only monthly customer savings', async () => {
    mockPrisma.lead.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 'i-1', leadType: LeadType.INDUSTRIAL, ownerId: member.id, calculations: [{ fuelKgPerMonth: '10.1111', savingPerMonth: '2.3333', savingPerYear: null, score: 80, priority: 'HIGH' }], teaas: null },
      { id: 't-1', leadType: LeadType.TEAAS, ownerId: member.id, calculations: [{ fuelKgPerMonth: null, savingPerMonth: '0.1000', savingPerYear: null, score: 50, priority: 'MEDIUM' }], teaas: { estimateJson: { gcalPerMonth: '1.2500', savingPerMonth: '0.1000' } } },
    ]);
    const result = await service.summary({ range: '6' }, member);
    expect(result.leads.byType.INDUSTRIAL.pipelineFuelKgPerMonth).toBe('10.1111');
    expect(result.leads.byType.INDUSTRIAL.customerSavingPerYear).toBe('27.9996');
    expect(result.leads.byType.TEAAS.pipelineGcalPerMonth).toBe('1.2500');
    expect(result.sales.current.pipelineCustomerSavingPerYear).toBe('29.1996');
  });

  it('never selects or returns Retail margin for a non-Admin role', async () => {
    mockPrisma.lead.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 'r-1', leadType: LeadType.RETAIL, ownerId: member.id, calculations: [{ score: 60, priority: 'MEDIUM' }], teaas: null },
    ]);
    const result = await service.summary({ range: '6' }, member);
    const openLeadSelect = mockPrisma.lead.findMany.mock.calls[2][0].select.calculations.select;
    expect(openLeadSelect).not.toHaveProperty('retailMarginAmount');
    expect(result.leads.byType.RETAIL).not.toHaveProperty('pipelineMarginPerMonth');
  });

  it('returns Retail margin only to Admin and only from current open records', async () => {
    mockPrisma.lead.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 'r-1', leadType: LeadType.RETAIL, ownerId: member.id, calculations: [{ retailMarginAmount: '123.4567', score: 60, priority: 'MEDIUM' }], teaas: null },
    ]);
    const result = await service.summary({ range: '6' }, admin);
    expect(mockPrisma.lead.findMany.mock.calls[2][0].select.calculations.select.retailMarginAmount).toBe(true);
    expect(result.leads.byType.RETAIL.pipelineMarginPerMonth).toBe('123.4567');
  });

  it('counts task entities once across multiple assignees and excludes soft-deleted rows', async () => {
    mockPrisma.task.groupBy.mockResolvedValue([
      { status: TaskStatus.OPEN, _count: { _all: 3 } },
      { status: TaskStatus.COMPLETED, _count: { _all: 2 } },
    ]);
    const result = await service.summary({ range: '6' }, admin);
    const taskWhere = mockPrisma.task.groupBy.mock.calls[0][0].where;
    expect(taskWhere.deletedAt).toBeNull();
    expect(taskWhere.assignments).toHaveProperty('some');
    expect(result.tasks).toMatchObject({ total: 5, byStatus: { OPEN: 3, COMPLETED: 2 } });
  });

  it('excludes deleted leads and returns actual attendance and FieldVisit counts only', async () => {
    mockPrisma.lead.groupBy.mockResolvedValue([{ stage: LeadStage.NEW, leadType: LeadType.INDUSTRIAL, _count: { _all: 1 } }]);
    mockPrisma.attendance.findMany.mockResolvedValue([{ userId: admin.id, status: 'LATE', checkInAt: new Date() }]);
    mockPrisma.fieldVisit.findMany.mockResolvedValue([{ id: 'visit-1', memberId: admin.id, checkInAt: new Date() }]);
    const result = await service.summary({ range: '6' }, admin);
    expect(mockPrisma.lead.groupBy.mock.calls[0][0].where.deletedAt).toBeNull();
    expect(result.operations.attendance.checkedIn).toBe(1);
    expect(result.operations.attendance.late).toBe(1);
    expect(result.fieldActivity.visitsInPeriod).toBe(1);
    expect(result.fieldActivity.status).toBe('SCHEMA_ONLY');
  });
});
