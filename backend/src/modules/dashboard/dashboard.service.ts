import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { DashboardQueryDto } from './dashboard.dto';
import { LeadStage, LeadType, Prisma, TaskStatus } from '@prisma/client';

// IST offset in ms (UTC+5:30)
const IST_MS = 5.5 * 60 * 60 * 1000;

/** Start of day in IST, returned as UTC Date */
function istDayStart(d: Date): Date {
  const ist = new Date(d.getTime() + IST_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_MS);
}

function istDayEnd(d: Date): Date {
  const start = istDayStart(d);
  return new Date(start.getTime() + 86_400_000);
}

function computeDateRange(range: string | undefined, fromStr?: string, toStr?: string): {
  from: Date; to: Date; label: string;
} {
  const now = new Date();

  if (fromStr && toStr) {
    return {
      from: istDayStart(new Date(fromStr)),
      to: istDayEnd(new Date(toStr)),
      label: `${fromStr} – ${toStr}`,
    };
  }

  const r = range ?? 'month';
  const ist = new Date(now.getTime() + IST_MS);

  if (r === 'today') {
    return { from: istDayStart(now), to: istDayEnd(now), label: 'Today' };
  }
  if (r === 'week') {
    // Week: Mon–Sun
    const dow = (ist.getUTCDay() + 6) % 7; // 0=Mon
    const mon = new Date(now.getTime() - dow * 86_400_000);
    const sun = new Date(mon.getTime() + 7 * 86_400_000);
    return { from: istDayStart(mon), to: istDayEnd(sun), label: 'This week' };
  }
  if (r === 'month') {
    const y = ist.getUTCFullYear(), m = ist.getUTCMonth();
    const from = new Date(Date.UTC(y, m, 1) - IST_MS);
    const to = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999) - IST_MS);
    return { from, to, label: now.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) };
  }
  if (r === 'prev_month') {
    const y = ist.getUTCFullYear(), m = ist.getUTCMonth() - 1;
    const from = new Date(Date.UTC(y, m, 1) - IST_MS);
    const to = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999) - IST_MS);
    return { from, to, label: 'Previous month' };
  }
  if (r === 'fin_year') {
    // Indian FY: Apr 1 – Mar 31
    const y = ist.getUTCFullYear();
    const fyStart = ist.getUTCMonth() >= 3 ? y : y - 1; // Apr=3
    const from = new Date(Date.UTC(fyStart, 3, 1) - IST_MS);
    const to = new Date(Date.UTC(fyStart + 1, 2, 31, 23, 59, 59, 999) - IST_MS);
    return { from, to, label: `FY ${fyStart}–${fyStart + 1}` };
  }
  // default: current month
  const y = ist.getUTCFullYear(), m = ist.getUTCMonth();
  return {
    from: new Date(Date.UTC(y, m, 1) - IST_MS),
    to: new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999) - IST_MS),
    label: now.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }),
  };
}

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  // ─── Team IDs for MANAGER scope ─────────────────────────────────────
  private async getTeamIds(actor: AuthenticatedUser): Promise<string[]> {
    if (actor.role.key === 'ADMIN') {
      const users = await this.prisma.user.findMany({ select: { id: true } });
      return users.map(u => u.id);
    }
    if (actor.role.key === 'MANAGER') {
      const members = await this.prisma.user.findMany({
        where: { managerId: actor.id },
        select: { id: true },
      });
      return [actor.id, ...members.map(m => m.id)];
    }
    return [actor.id];
  }

  // ─── Lead access scope ───────────────────────────────────────────────
  private async leadWhere(actor: AuthenticatedUser, dto: DashboardQueryDto): Promise<Prisma.LeadWhereInput> {
    const where: Prisma.LeadWhereInput = { deletedAt: null };
    if (dto.leadType) where.leadType = dto.leadType as LeadType;

    const teamIds = await this.getTeamIds(actor);
    if (actor.role.key !== 'ADMIN') {
      where.ownerId = { in: teamIds };
    } else if (dto.ownerId) {
      where.ownerId = dto.ownerId;
    }
    return where;
  }

  // ─── Main summary endpoint ───────────────────────────────────────────
  async summary(dto: DashboardQueryDto, actor: AuthenticatedUser) {
    const isAdmin = actor.role.key === 'ADMIN';
    const isManager = actor.role.key === 'MANAGER';
    const canSeeTeam = isAdmin || isManager;
    const canSeeMargins = isAdmin;

    const dateRange = computeDateRange(dto.range, dto.from, dto.to);
    const now = new Date();
    const todayStart = istDayStart(now);
    const todayEnd = istDayEnd(now);

    const teamIds = await this.getTeamIds(actor);
    const baseLeadWhere = await this.leadWhere(actor, dto);

    // === 1. OPERATIONS (always real-time / today) ===
    const taskScope: Prisma.TaskWhereInput = {
      deletedAt: null,
      assignments: { some: { userId: { in: canSeeTeam ? teamIds : [actor.id] } } },
    };

    const [overdueTasks, followUpsDueToday, overdueFollowUps, checkedInToday] = await Promise.all([
      this.prisma.task.count({
        where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { lt: now } },
      }),
      this.prisma.leadFollowUp.count({
        where: {
          completedAt: null,
          dueAt: { lte: todayEnd },
          lead: { ...baseLeadWhere, deletedAt: null },
        },
      }),
      this.prisma.leadFollowUp.count({
        where: {
          completedAt: null,
          dueAt: { lt: todayStart },
          lead: { ...baseLeadWhere, deletedAt: null },
        },
      }),
      canSeeTeam
        ? this.prisma.attendance.count({
            where: {
              userId: { in: teamIds },
              checkInAt: { gte: todayStart, lt: todayEnd },
            },
          })
        : Promise.resolve(null),
    ]);

    // === 2. LEADS (date-range filtered) ===
    const { from: periodFrom, to: periodTo } = dateRange;

    // Open leads (not WON/LOST)
    const openStages: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD'];

    const [openLeads, createdInPeriod, wonInPeriod] = await Promise.all([
      this.prisma.lead.count({ where: { ...baseLeadWhere, stage: { in: openStages } } }),
      this.prisma.lead.count({ where: { ...baseLeadWhere, createdAt: { gte: periodFrom, lte: periodTo } } }),
      this.prisma.leadStageHistory.count({
        where: {
          toStage: 'WON',
          changedAt: { gte: periodFrom, lte: periodTo },
          lead: baseLeadWhere,
        },
      }),
    ]);

    // Pipeline by stage
    const stageGroups = await this.prisma.lead.groupBy({
      by: ['stage', 'leadType'],
      where: { ...baseLeadWhere },
      _count: { id: true },
    });

    const pipeline = stageGroups.map(g => ({
      stage: g.stage,
      leadType: g.leadType,
      count: g._count.id,
    }));

    // Per lead-type stats
    const leadTypeStats = await this.computeLeadTypeStats(baseLeadWhere, openStages, periodFrom, periodTo, canSeeMargins);

    // === 3. TASKS (date-range filtered) ===
    const [totalTasks, openTasks, inProgressTasks, completedTasks, overdueTasksInPeriod, completedInPeriod] = await Promise.all([
      this.prisma.task.count({ where: { ...taskScope, createdAt: { gte: periodFrom, lte: periodTo } } }),
      this.prisma.task.count({ where: { ...taskScope, status: 'OPEN' } }),
      this.prisma.task.count({ where: { ...taskScope, status: 'IN_PROGRESS' } }),
      this.prisma.task.count({ where: { ...taskScope, status: 'COMPLETED' } }),
      this.prisma.task.count({ where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { lt: now } } }),
      this.prisma.task.count({ where: { ...taskScope, status: 'COMPLETED', updatedAt: { gte: periodFrom, lte: periodTo } } }),
    ]);

    // === 4. FOLLOW-UPS ===
    const [pendingFollowUps, completedFollowUpsInPeriod] = await Promise.all([
      this.prisma.leadFollowUp.count({
        where: { completedAt: null, lead: baseLeadWhere },
      }),
      this.prisma.leadFollowUp.count({
        where: { completedAt: { gte: periodFrom, lte: periodTo }, lead: baseLeadWhere },
      }),
    ]);

    // === 5. TEAM PERFORMANCE (admin/manager only) ===
    const team = canSeeTeam ? await this.computeTeamPerformance(teamIds, baseLeadWhere, periodFrom, periodTo, openStages) : null;

    return {
      dateRange: { from: dateRange.from, to: dateRange.to, label: dateRange.label },
      operations: {
        overdueTasks,
        followUpsDueToday,
        overdueFollowUps,
        checkedInToday,
      },
      leads: {
        openLeads,
        createdInPeriod,
        wonInPeriod,
        pipeline,
        byType: leadTypeStats,
      },
      tasks: {
        total: totalTasks,
        open: openTasks,
        inProgress: inProgressTasks,
        completed: completedTasks,
        overdue: overdueTasksInPeriod,
        completedInPeriod,
      },
      followUps: {
        pending: pendingFollowUps,
        dueToday: followUpsDueToday,
        overdue: overdueFollowUps,
        completedInPeriod: completedFollowUpsInPeriod,
      },
      team,
    };
  }

  // ─── Lead type stats ─────────────────────────────────────────────────
  private async computeLeadTypeStats(
    baseWhere: Prisma.LeadWhereInput,
    openStages: LeadStage[],
    periodFrom: Date,
    periodTo: Date,
    canSeeMargins: boolean,
  ) {
    const result: Record<string, any> = {};

    for (const type of ['INDUSTRIAL', 'RETAIL', 'TEAAS'] as LeadType[]) {
      const typeWhere: Prisma.LeadWhereInput = { ...baseWhere, leadType: type };

      const [open, createdInPeriod, wonInPeriod] = await Promise.all([
        this.prisma.lead.count({ where: { ...typeWhere, stage: { in: openStages } } }),
        this.prisma.lead.count({ where: { ...typeWhere, createdAt: { gte: periodFrom, lte: periodTo } } }),
        this.prisma.leadStageHistory.count({
          where: { toStage: 'WON', changedAt: { gte: periodFrom, lte: periodTo }, lead: typeWhere },
        }),
      ]);

      const stat: any = { open, createdInPeriod, wonInPeriod };

      if (type === 'INDUSTRIAL') {
        // Aggregate latest calculation per open industrial lead
        const openLeads = await this.prisma.lead.findMany({
          where: { ...typeWhere, stage: { in: openStages } },
          select: {
            calculations: {
              orderBy: { calculatedAt: 'desc' },
              take: 1,
              select: { fuelKgPerMonth: true, savingPerYear: true, score: true, priority: true },
            },
          },
        });
        let totalKgPerMonth = 0, totalSavingPerYear = 0, highPriority = 0;
        for (const lead of openLeads) {
          const calc = lead.calculations[0];
          if (calc) {
            totalKgPerMonth += Number(calc.fuelKgPerMonth ?? 0);
            totalSavingPerYear += Number(calc.savingPerYear ?? 0);
            if (calc.priority === 'HIGH') highPriority++;
          }
        }
        stat.pipelineKgPerMonth = Math.round(totalKgPerMonth);
        stat.pipelineSavingPerYear = Math.round(totalSavingPerYear);
        stat.highPriority = highPriority;
      }

      if (type === 'RETAIL') {
        const supplying = await this.prisma.lead.count({ where: { ...typeWhere, stage: 'WON' } });
        stat.supplying = supplying;

        // Pipeline deal value from LeadCalculation (retailMarginAmount as proxy for now)
        if (canSeeMargins) {
          const calcs = await this.prisma.lead.findMany({
            where: { ...typeWhere, stage: { in: openStages } },
            select: {
              calculations: {
                orderBy: { calculatedAt: 'desc' },
                take: 1,
                select: { retailMarginAmount: true },
              },
            },
          });
          const totalMargin = calcs.reduce((s, l) => s + Number(l.calculations[0]?.retailMarginAmount ?? 0), 0);
          stat.pipelineMarginPerMonth = Math.round(totalMargin);
        }
      }

      if (type === 'TEAAS') {
        // Aggregate heat load from estimates
        const teaasLeads = await this.prisma.lead.findMany({
          where: { ...typeWhere, stage: { in: openStages } },
          select: {
            teaas: { select: { estimateJson: true } },
          },
        });
        let totalGcalPerMonth = 0;
        for (const lead of teaasLeads) {
          const est = lead.teaas?.estimateJson as any;
          if (est?.gcalPerMonth) totalGcalPerMonth += Number(est.gcalPerMonth);
        }
        stat.pipelineGcalPerMonth = Math.round(totalGcalPerMonth * 100) / 100;
      }

      result[type] = stat;
    }
    return result;
  }

  // ─── Team performance ────────────────────────────────────────────────
  private async computeTeamPerformance(
    teamIds: string[],
    baseLeadWhere: Prisma.LeadWhereInput,
    periodFrom: Date,
    periodTo: Date,
    openStages: LeadStage[],
  ) {
    if (!teamIds.length) return [];

    const users = await this.prisma.user.findMany({
      where: { id: { in: teamIds } },
      select: { id: true, displayName: true, role: { select: { key: true } } },
      orderBy: { displayName: 'asc' },
    });

    const rows = await Promise.all(users.map(async user => {
      const userLeadWhere = { ...baseLeadWhere, ownerId: user.id };
      const taskScope: Prisma.TaskWhereInput = {
        deletedAt: null,
        assignments: { some: { userId: user.id } },
      };

      const [openLeads, createdInPeriod, overdueFollowUps, openTasks, completedTasksInPeriod] = await Promise.all([
        this.prisma.lead.count({ where: { ...userLeadWhere, stage: { in: openStages } } }),
        this.prisma.lead.count({ where: { ...userLeadWhere, createdAt: { gte: periodFrom, lte: periodTo } } }),
        this.prisma.leadFollowUp.count({
          where: { completedAt: null, dueAt: { lt: new Date() }, lead: userLeadWhere },
        }),
        this.prisma.task.count({ where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] } } }),
        this.prisma.task.count({
          where: { ...taskScope, status: 'COMPLETED', updatedAt: { gte: periodFrom, lte: periodTo } },
        }),
      ]);

      return {
        userId: user.id,
        displayName: user.displayName,
        roleKey: user.role.key,
        openLeads,
        createdInPeriod,
        overdueFollowUps,
        openTasks,
        completedTasksInPeriod,
      };
    }));

    return rows;
  }

  // ─── Operations snapshot (GET /dashboard/operations) ─────────────────
  async operations(actor: AuthenticatedUser) {
    const isAdmin = actor.role.key === 'ADMIN';
    const isManager = actor.role.key === 'MANAGER';
    const canSeeTeam = isAdmin || isManager;

    const now = new Date();
    const todayStart = istDayStart(now);
    const todayEnd = istDayEnd(now);

    const teamIds = await this.getTeamIds(actor);
    const taskScope: Prisma.TaskWhereInput = {
      deletedAt: null,
      assignments: { some: { userId: { in: canSeeTeam ? teamIds : [actor.id] } } },
    };

    const [overdueTasks, followUpsDueToday, overdueFollowUps, checkedInToday, totalUsers] = await Promise.all([
      this.prisma.task.count({
        where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { lt: now } },
      }),
      this.prisma.leadFollowUp.count({
        where: {
          completedAt: null,
          dueAt: { lte: todayEnd },
          lead: { deletedAt: null, ownerId: canSeeTeam ? { in: teamIds } : actor.id },
        },
      }),
      this.prisma.leadFollowUp.count({
        where: {
          completedAt: null,
          dueAt: { lt: todayStart },
          lead: { deletedAt: null, ownerId: canSeeTeam ? { in: teamIds } : actor.id },
        },
      }),
      canSeeTeam
        ? this.prisma.attendance.count({
            where: { userId: { in: teamIds }, checkInAt: { gte: todayStart, lt: todayEnd } },
          })
        : Promise.resolve(null),
      canSeeTeam ? this.prisma.user.count({ where: { id: { in: teamIds } } }) : Promise.resolve(null),
    ]);

    return {
      overdueTasks,
      followUpsDueToday,
      overdueFollowUps,
      checkedInToday,
      totalTeamMembers: totalUsers,
    };
  }
}
