import { can, isCustom, recordScope, requireAction } from '../auth/access-policy';
import { customLeadFilter, ownerIds } from '../auth/record-policy';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { LeadStage, LeadType, Prisma, TaskStatus, UserStatus } from '@prisma/client';
import Decimal from 'decimal.js';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { DashboardQueryDto } from './dashboard.dto';
import {
  dashboardTrendBuckets,
  dashboardWindow,
  istDayWindow,
  previousDashboardWindow,
} from './dashboard.date';

const OPEN_STAGES: LeadStage[] = [
  LeadStage.NEW, LeadStage.CONTACTED, LeadStage.QUALIFIED, LeadStage.SITE_SURVEY,
  LeadStage.PROPOSAL_SENT, LeadStage.NEGOTIATION, LeadStage.ON_HOLD,
];
const PIPELINE_STAGES: LeadStage[] = [...OPEN_STAGES];
const LEAD_TYPES: LeadType[] = [LeadType.INDUSTRIAL, LeadType.RETAIL, LeadType.TEAAS];
const zero = () => new Decimal(0);
const exact = (value: Prisma.Decimal | string | number | null | undefined) =>
  value == null ? zero() : new Decimal(value.toString());
const moneyString = (value: Decimal) => value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);

type LeadEvent = { id: string; createdAt: Date; leadType: LeadType; ownerId: string | null };
type StageEvent = {
  leadId: string;
  toStage: LeadStage;
  changedAt: Date;
  lead: { id: string; leadType: LeadType; ownerId: string | null };
};
type UserScope = {
  id: string;
  displayName: string;
  role: { key: string };
  office: { name: string } | null;
};

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private isAdmin(actor: AuthenticatedUser) { return actor.role.key === 'ADMIN'; }
  private isManager(actor: AuthenticatedUser) { return actor.role.key === 'MANAGER'; }

  private requireDashboardPermission(actor: AuthenticatedUser) {
    if (this.isAdmin(actor)) return;
    if (isCustom(actor)) { if (!can(actor, 'DASHBOARD')) throw new ForbiddenException('Dashboard access denied.'); return; }
    const access = actor.permissions.find((permission) => permission.pageKey === 'DASHBOARD')?.accessLevel ?? 0;
    if (access < 1) throw new ForbiddenException('Dashboard access is not permitted for this role.');
  }

  private async getTeamIds(actor: AuthenticatedUser): Promise<string[]> {
    if (recordScope(actor, 'DASHBOARD') === 'ALL') {
      const users = await this.prisma.user.findMany({ where: { status: UserStatus.ACTIVE }, select: { id: true } });
      return users.map((user) => user.id);
    }
    if (recordScope(actor, 'DASHBOARD') === 'TEAM') {
      const reports = await this.prisma.user.findMany({
        where: { managerId: actor.id, status: UserStatus.ACTIVE },
        select: { id: true },
      });
      return [actor.id, ...reports.map((user) => user.id)];
    }
    return [actor.id];
  }

  private async leadWhere(actor: AuthenticatedUser, teamIds: string[]): Promise<Prisma.LeadWhereInput> {
    const where: Prisma.LeadWhereInput = { deletedAt: null };
    if (!this.isAdmin(actor)) where.ownerId = { in: teamIds };
    if (isCustom(actor)) where.AND = [await customLeadFilter(this.prisma, actor, 'DASHBOARD')];
    return where;
  }

  private async followUpWhere(actor: AuthenticatedUser, leadWhere: Prisma.LeadWhereInput): Promise<Prisma.LeadWhereInput> {
    if (!isCustom(actor)) return leadWhere;
    if (!can(actor, 'FOLLOW_UPS')) return { id: '__denied__' };
    return { AND: [leadWhere, await customLeadFilter(this.prisma, actor, 'FOLLOW_UPS')] };
  }

  private fieldIds(actor: AuthenticatedUser, teamIds: string[]) {
    return isCustom(actor) ? (can(actor, 'FIELD_ACTIVITY') ? teamIds.filter(id => id === actor.id) : []) : teamIds;
  }

  private taskWhere(teamIds: string[]): Prisma.TaskWhereInput {
    return { deletedAt: null, assignments: { some: { userId: { in: teamIds } } } };
  }

  private async getTeamUsers(teamIds: string[]): Promise<UserScope[]> {
    if (!teamIds.length) return [];
    return this.prisma.user.findMany({
      where: { id: { in: teamIds }, status: UserStatus.ACTIVE },
      select: { id: true, displayName: true, role: { select: { key: true } }, office: { select: { name: true } } },
      orderBy: { displayName: 'asc' },
    });
  }

  private countEvents(events: StageEvent[], stage: LeadStage, window: { from: Date; to: Date }, ownerId?: string) {
    const ids = new Set<string>();
    for (const event of events) {
      if (event.toStage !== stage || event.changedAt < window.from || event.changedAt >= window.to) continue;
      if (ownerId && event.lead.ownerId !== ownerId) continue;
      ids.add(event.leadId);
    }
    return ids.size;
  }

  private countCreated(events: LeadEvent[], window: { from: Date; to: Date }, ownerId?: string) {
    return events.filter((event) => event.createdAt >= window.from && event.createdAt < window.to && (!ownerId || event.ownerId === ownerId)).length;
  }

  private async attendanceSummary(teamIds: string[], now = new Date()) {
    const day = istDayWindow(now);
    const workDate = new Date(day.from.getTime() + 5.5 * 60 * 60 * 1000);
    const dateStart = new Date(Date.UTC(workDate.getUTCFullYear(), workDate.getUTCMonth(), workDate.getUTCDate()));
    const dateEnd = new Date(dateStart.getTime() + 24 * 60 * 60 * 1000);
    const [users, records] = await Promise.all([
      teamIds.length ? this.prisma.user.count({ where: { id: { in: teamIds }, status: UserStatus.ACTIVE } }) : Promise.resolve(0),
      teamIds.length ? this.prisma.attendance.findMany({
        where: { userId: { in: teamIds }, workDate: { gte: dateStart, lt: dateEnd } },
        select: { userId: true, status: true, checkInAt: true },
      }) : Promise.resolve([] as Array<{ userId: string; status: string; checkInAt: Date | null }>),
    ]) as [number, Array<{ userId: string; status: string; checkInAt: Date | null }>];
    return {
      checkedIn: records.filter((record) => record.checkInAt !== null).length,
      late: records.filter((record) => record.status === 'LATE').length,
      onLeave: records.filter((record) => record.status === 'ON_LEAVE').length,
      absent: records.filter((record) => record.status === 'ABSENT').length,
      noRecord: Math.max(0, users - records.length),
      activeMembers: users,
      dataSource: 'Attendance records for the current Asia/Kolkata business date',
    };
  }

  private async operationsFor(teamIds: string[], leadWhere: Prisma.LeadWhereInput, now = new Date()) {
    const day = istDayWindow(now);
    const tasksWhere = this.taskWhere(teamIds);
    const [followUpsOverdue, followUpsDueToday, attendance] = await Promise.all([
      this.prisma.leadFollowUp.count({
        where: { completedAt: null, dueAt: { lt: day.from }, lead: leadWhere },
      }),
      this.prisma.leadFollowUp.count({
        where: { completedAt: null, dueAt: { gte: day.from, lt: day.to }, lead: leadWhere },
      }),
      this.attendanceSummary(teamIds, now),
    ]);
    return { followUpsOverdue, followUpsDueToday, attendance };
  }

  async summary(dto: DashboardQueryDto, actor: AuthenticatedUser) {
    this.requireDashboardPermission(actor);
    const range = dto.range ?? '6';
    const dateRange = dashboardWindow({ ...dto, range });
    const previousRange = previousDashboardWindow(dateRange, range);
    const now = new Date();
    const teamIds = await this.getTeamIds(actor);
    const baseLeadWhere = await this.leadWhere(actor, teamIds);
    const followUpLeadWhere = await this.followUpWhere(actor, baseLeadWhere);
    const fieldIds = this.fieldIds(actor, teamIds);
    const taskWhere = this.taskWhere(teamIds);
    if (isCustom(actor)) {
      const taskIds = await ownerIds(this.prisma, actor, 'TASKS');
      if (!can(actor, 'TASKS')) taskWhere.id = '__denied__';
      else if (taskIds) taskWhere.AND = [{ assignments: { some: { userId: { in: taskIds } } } }];
    }
    const openLeadWhere: Prisma.LeadWhereInput = { ...baseLeadWhere, stage: { in: OPEN_STAGES } };

    const [teamUsers, currentCreated, previousCreated, currentStageEvents, previousStageEvents,
      stageGroups, openLeads, closedLeadIds, taskGroups, overdueTasks, pendingFollowUps, dueTodayFollowUps,
      overdueFollowUps, dueInRangeFollowUps, completedFollowUps, currentVisits, previousVisits,
      operations] = await Promise.all([
      this.getTeamUsers(teamIds),
      this.prisma.lead.findMany({
        where: { ...baseLeadWhere, createdAt: { gte: dateRange.from, lt: dateRange.to } },
        select: { id: true, createdAt: true, leadType: true, ownerId: true },
      }),
      this.prisma.lead.findMany({
        where: { ...baseLeadWhere, createdAt: { gte: previousRange.from, lt: previousRange.to } },
        select: { id: true, createdAt: true, leadType: true, ownerId: true },
      }),
      this.prisma.leadStageHistory.findMany({
        where: {
          toStage: { in: [LeadStage.PROPOSAL_SENT, LeadStage.WON] },
          changedAt: { gte: dateRange.from, lt: dateRange.to },
          lead: baseLeadWhere,
        },
        select: { leadId: true, toStage: true, changedAt: true, lead: { select: { id: true, leadType: true, ownerId: true } } },
      }),
      this.prisma.leadStageHistory.findMany({
        where: {
          toStage: { in: [LeadStage.PROPOSAL_SENT, LeadStage.WON] },
          changedAt: { gte: previousRange.from, lt: previousRange.to },
          lead: baseLeadWhere,
        },
        select: { leadId: true, toStage: true, changedAt: true, lead: { select: { id: true, leadType: true, ownerId: true } } },
      }),
      this.prisma.lead.groupBy({ by: ['stage', 'leadType'], where: baseLeadWhere, _count: { _all: true } }),
      this.prisma.lead.findMany({
        where: openLeadWhere,
        select: {
          id: true,
          leadType: true,
          ownerId: true,
          calculations: {
            orderBy: { calculatedAt: 'desc' }, take: 1,
            select: {
              fuelKgPerMonth: true, savingPerMonth: true, savingPerYear: true, score: true, priority: true,
              ...(this.isAdmin(actor) ? { retailMarginAmount: true } : {}),
            },
          },
          teaas: { select: { estimateJson: true } },
        },
      }),
      this.prisma.lead.findMany({
        where: { ...baseLeadWhere, stage: { in: [LeadStage.WON, LeadStage.LOST] } },
        select: { id: true },
      }),
      this.prisma.task.groupBy({ by: ['status'], where: taskWhere, _count: { _all: true } }),
      this.prisma.task.count({
        where: { ...taskWhere, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { lt: now } },
      }),
      this.prisma.leadFollowUp.count({ where: { completedAt: null, lead: followUpLeadWhere } }),
      this.prisma.leadFollowUp.count({
        where: { completedAt: null, dueAt: { gte: istDayWindow(now).from, lt: istDayWindow(now).to }, lead: followUpLeadWhere },
      }),
      this.prisma.leadFollowUp.count({
        where: { completedAt: null, dueAt: { lt: istDayWindow(now).from }, lead: followUpLeadWhere },
      }),
      this.prisma.leadFollowUp.count({
        where: { completedAt: null, dueAt: { gte: dateRange.from, lt: dateRange.to }, lead: followUpLeadWhere },
      }),
      this.prisma.leadFollowUp.count({
        where: { completedAt: { gte: dateRange.from, lt: dateRange.to }, lead: followUpLeadWhere },
      }),
      this.prisma.fieldVisit.findMany({
        where: { memberId: { in: fieldIds }, checkInAt: { gte: dateRange.from, lt: dateRange.to } },
        select: { id: true, memberId: true, checkInAt: true },
      }),
      this.prisma.fieldVisit.findMany({
        where: { memberId: { in: fieldIds }, checkInAt: { gte: previousRange.from, lt: previousRange.to } },
        select: { id: true, memberId: true, checkInAt: true },
      }),
      this.operationsFor(fieldIds, followUpLeadWhere, now),
    ]);

    const currentEvents = currentCreated as LeadEvent[];
    const previousEvents = previousCreated as LeadEvent[];
    const currentHistory = currentStageEvents as StageEvent[];
    const previousHistory = previousStageEvents as StageEvent[];
    const openStageGroups = stageGroups.filter((group) => PIPELINE_STAGES.includes(group.stage));
    const stageDistribution = stageGroups
      .map((group) => ({ stage: group.stage, leadType: group.leadType, count: group._count._all }))
      .sort((a, b) => a.stage.localeCompare(b.stage) || a.leadType.localeCompare(b.leadType));
    const closedLeadIdSet = new Set((closedLeadIds as Array<{ id: string }>).map((lead) => lead.id));
    const currentClosedHistory = currentHistory.filter((event) => closedLeadIdSet.has(event.leadId));
    const previousClosedHistory = previousHistory.filter((event) => closedLeadIdSet.has(event.leadId));
    const pipeline = openStageGroups.map((group) => ({
      stage: group.stage, leadType: group.leadType, count: group._count._all,
    }));

    const byType: Record<string, any> = {};
    const priorityDistribution: Record<string, Record<string, number>> = {};
    let industrialKgPerMonth = zero();
    let industrialSavingPerYear = zero();
    let teaasGcalPerMonth = zero();
    let teaasSavingPerMonth = zero();
    let retailMarginPerMonth = zero();
    const priorityKeys = ['HIGH', 'MEDIUM', 'LOW', 'UNRATED'];
    for (const type of LEAD_TYPES) {
      const groups = openStageGroups.filter((group) => group.leadType === type);
      const open = groups.reduce((total, group) => total + group._count._all, 0);
      const createdInPeriod = currentEvents.filter((event) => event.leadType === type).length;
      const proposalsSentInPeriod = new Set(currentHistory
        .filter((event) => event.toStage === LeadStage.PROPOSAL_SENT && event.lead.leadType === type)
        .map((event) => event.leadId)).size;
      const wonInPeriod = new Set(currentClosedHistory.filter((event) => event.toStage === LeadStage.WON && event.lead.leadType === type).map((event) => event.leadId)).size;
      const priorities = Object.fromEntries(priorityKeys.map((key) => [key, 0]));
      byType[type] = { open, createdInPeriod, proposalsSentInPeriod, wonInPeriod, priorities };
      priorityDistribution[type] = priorities;
    }

    for (const lead of openLeads) {
      const calc = lead.calculations[0];
      const priority = calc?.priority && priorityKeys.includes(calc.priority) ? calc.priority : 'UNRATED';
      priorityDistribution[lead.leadType][priority]++;
      byType[lead.leadType].priorities[priority]++;
      if (lead.leadType === LeadType.INDUSTRIAL && calc) {
        industrialKgPerMonth = industrialKgPerMonth.add(exact(calc.fuelKgPerMonth));
        industrialSavingPerYear = industrialSavingPerYear.add(calc.savingPerYear != null
          ? exact(calc.savingPerYear)
          : exact(calc.savingPerMonth).mul(12));
      }
      if (lead.leadType === LeadType.RETAIL && this.isAdmin(actor) && calc && 'retailMarginAmount' in calc) {
        retailMarginPerMonth = retailMarginPerMonth.add(exact(calc.retailMarginAmount));
      }
      if (lead.leadType === LeadType.TEAAS) {
        const estimate = lead.teaas?.estimateJson as Record<string, unknown> | null;
        if (estimate) {
          teaasGcalPerMonth = teaasGcalPerMonth.add(exact(estimate.gcalPerMonth as string | number | null));
          teaasSavingPerMonth = teaasSavingPerMonth.add(calc?.savingPerMonth != null
            ? exact(calc.savingPerMonth)
            : exact(estimate.savingPerMonth as string | number | null));
        }
      }
    }

    for (const type of LEAD_TYPES) {
      byType[type].priorityTotal = Object.values(byType[type].priorities).reduce((sum: number, count: any) => sum + count, 0);
    }
    byType[LeadType.INDUSTRIAL].pipelineFuelKgPerMonth = moneyString(industrialKgPerMonth);
    byType[LeadType.INDUSTRIAL].customerSavingPerYear = moneyString(industrialSavingPerYear);
    byType[LeadType.RETAIL].supplying = stageGroups
      .filter((group) => group.leadType === LeadType.RETAIL && group.stage === LeadStage.WON)
      .reduce((sum, group) => sum + group._count._all, 0);
    if (this.isAdmin(actor)) byType[LeadType.RETAIL].pipelineMarginPerMonth = moneyString(retailMarginPerMonth);
    byType[LeadType.TEAAS].pipelineGcalPerMonth = moneyString(teaasGcalPerMonth);
    byType[LeadType.TEAAS].customerSavingPerMonth = moneyString(teaasSavingPerMonth);

    const currentSales = {
      leadsCreated: currentEvents.length,
      proposalsSent: new Set(currentHistory.filter((event) => event.toStage === LeadStage.PROPOSAL_SENT).map((event) => event.leadId)).size,
      won: new Set(currentClosedHistory.filter((event) => event.toStage === LeadStage.WON).map((event) => event.leadId)).size,
      pipelineCustomerSavingPerYear: moneyString(industrialSavingPerYear.add(teaasSavingPerMonth.mul(12))),
    };
    const priorSales = {
      leadsCreated: previousEvents.length,
      proposalsSent: new Set(previousHistory.filter((event) => event.toStage === LeadStage.PROPOSAL_SENT).map((event) => event.leadId)).size,
      won: new Set(previousClosedHistory.filter((event) => event.toStage === LeadStage.WON).map((event) => event.leadId)).size,
    };
    const taskCounts = { OPEN: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };
    for (const group of taskGroups) taskCounts[group.status] = group._count._all;

    const visiblePerformanceUsers = (this.isAdmin(actor) || this.isManager(actor) || isCustom(actor) && recordScope(actor, 'DASHBOARD') !== 'OWN')
      ? teamUsers.filter((user) => user.role.key !== 'ADMIN' && user.role.key !== 'MANAGER')
      : teamUsers.filter((user) => user.id === actor.id);
    const teamPerformance = visiblePerformanceUsers.map((user) => {
      const leadsCreated = this.countCreated(currentEvents, dateRange, user.id);
      const proposalsSent = this.countEvents(currentHistory, LeadStage.PROPOSAL_SENT, dateRange, user.id);
      const won = new Set(currentClosedHistory.filter((event) => event.toStage === LeadStage.WON && event.lead.ownerId === user.id).map((event) => event.leadId)).size;
      const visits = currentVisits.filter((visit) => visit.memberId === user.id).length;
      return {
        userId: user.id,
        displayName: user.displayName,
        roleKey: user.role.key,
        office: user.office?.name ?? null,
        leadsCreated,
        proposalsSent,
        won,
        winRatePercent: leadsCreated ? new Decimal(won).div(leadsCreated).mul(100).toDecimalPlaces(1).toFixed(1) : 'n.a.',
        visits,
      };
    });

    const salesRange = dashboardTrendBuckets(dateRange);
    const trends = salesRange.map((bucket) => ({
      label: bucket.label,
      leadsCreated: this.countCreated(currentEvents, bucket),
      proposalsSent: this.countEvents(currentHistory, LeadStage.PROPOSAL_SENT, bucket),
      won: new Set(currentClosedHistory.filter((event) => event.toStage === LeadStage.WON && event.changedAt >= bucket.from && event.changedAt < bucket.to).map((event) => event.leadId)).size,
    }));
    const currentVisitsByMember = visiblePerformanceUsers.map((user) => ({
      userId: user.id, count: currentVisits.filter((visit) => visit.memberId === user.id).length,
    }));

    return {
      scope: this.isAdmin(actor) ? 'ORGANIZATION' : isCustom(actor) ? recordScope(actor, 'DASHBOARD') : this.isManager(actor) ? 'TEAM' : 'OWN',
      dateRange: {
        from: dateRange.from.toISOString(), to: dateRange.to.toISOString(), label: dateRange.label,
        preset: range, previousFrom: previousRange.from.toISOString(), previousTo: previousRange.to.toISOString(),
      },
      sales: {
        current: currentSales,
        previous: priorSales,
        savingPipelinePreviousAvailable: false,
        trends,
      },
      operations,
      leads: {
        byType,
        pipeline,
        stageDistribution,
        priorityDistribution,
      },
      tasks: {
        byStatus: taskCounts,
        total: Object.values(taskCounts).reduce((sum, count) => sum + count, 0),
        overdue: overdueTasks,
      },
      followUps: {
        pending: pendingFollowUps,
        dueToday: dueTodayFollowUps,
        overdue: overdueFollowUps,
        dueInPeriod: dueInRangeFollowUps,
        completedInPeriod: completedFollowUps,
      },
      teamPerformance,
      fieldActivity: {
        status: 'SCHEMA_ONLY',
        visitsInPeriod: currentVisits.length,
        visitsInPreviousPeriod: previousVisits.length,
        perMember: currentVisitsByMember,
        message: 'Visit counts read existing FieldVisit records. GPS routes, travel metrics, and attendance workflows are not integrated yet.',
      },
      leave: {
        available: false,
        message: 'Leave and approval records are not available in the current Phase 1 backend.',
      },
    };
  }

  async export(dto: DashboardQueryDto, actor: AuthenticatedUser) {
    requireAction(actor, 'DASHBOARD', 'export');
    return this.summary(dto, actor);
  }

  async operations(actor: AuthenticatedUser) {
    this.requireDashboardPermission(actor);
    const teamIds = await this.getTeamIds(actor);
    const leadWhere = await this.leadWhere(actor, teamIds);
    return this.operationsFor(this.fieldIds(actor, teamIds), await this.followUpWhere(actor, leadWhere));
  }
}
