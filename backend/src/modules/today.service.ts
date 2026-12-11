import { AuthenticatedUser } from './auth/auth.types';
import { can, isCustom } from './auth/access-policy';
import { customLeadFilter } from './auth/record-policy';
import { Injectable } from '@nestjs/common';
import { TaskStatus } from '@prisma/client';
import { PrismaService } from './prisma.service';

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDayBounds(now = new Date()) {
  const localMidnight = new Date(now.getTime() + IST_OFFSET_MS);
  localMidnight.setUTCHours(0, 0, 0, 0);
  const from = new Date(localMidnight.getTime() - IST_OFFSET_MS);
  return { from, to: new Date(from.getTime() + DAY_MS) };
}

@Injectable()
export class TodayService {
  constructor(private readonly prisma: PrismaService) {}

  async getForUser(userId: string, now = new Date(), actor?: AuthenticatedUser) {
    const { from, to } = istDayBounds(now);
    const active = { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] };
    const taskScope = { ...(actor && !can(actor, 'TASKS') ? { id: '__denied__' } : {}), deletedAt: null, assignments: { some: { userId } } };
    const leadScope = { deletedAt: null, ownerId: userId, ...(actor ? await customLeadFilter(this.prisma, actor, 'FOLLOW_UPS') : {}), ...(actor && !can(actor, 'FOLLOW_UPS') ? { id: '__denied__' } : {}) };
    const ownAssignedTask = { task: taskScope };

    const [openTasks, overdueTasks, tasksDueToday, tasks, overdueFollowUps, followUpsDueToday, followUps, attendance, visits, reminders, activeFieldSession] = await Promise.all([
      this.prisma.task.count({ where: { ...taskScope, status: active } }),
      this.prisma.task.count({ where: { ...taskScope, status: active, dueAt: { lt: now } } }),
      this.prisma.task.count({ where: { ...taskScope, status: active, dueAt: { gte: from, lt: to } } }),
      this.prisma.task.findMany({
        where: { ...taskScope, status: active, OR: [{ dueAt: { lt: to } }, { dueAt: null }] },
        select: { id: true, title: true, dueAt: true, priority: true, status: true, lead: { select: { id: true, companyName: true, leadType: true, deletedAt: true, ownerId: true } } },
        orderBy: [{ dueAt: 'asc' }, { priority: 'asc' }], take: 50,
      }),
      this.prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { lt: from }, lead: leadScope } }),
      this.prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { gte: from, lt: to }, lead: leadScope } }),
      this.prisma.leadFollowUp.findMany({
        where: { completedAt: null, dueAt: { lt: to }, lead: leadScope },
        orderBy: { dueAt: 'asc' }, take: 50,
        select: { id: true, dueAt: true, description: true, lead: { select: { id: true, companyName: true, leadType: true } }, task: { select: { id: true, title: true, deletedAt: true, assignments: { select: { userId: true } } } } },
      }),
      this.prisma.attendance.findFirst({
        where: { userId, workDate: { gte: from, lt: to } },
        orderBy: { checkInAt: 'desc' },
        select: { id: true, status: true, checkInAt: true, checkOutAt: true, office: { select: { name: true } } },
      }),
      this.prisma.fieldVisit.findMany({
        where: { ...(actor && !can(actor, 'FIELD_ACTIVITY') ? { id: '__denied__' } : {}), memberId: userId, checkInAt: { gte: from, lt: to } }, orderBy: { checkInAt: 'asc' }, take: 50,
        select: { id: true, checkInAt: true, checkOutAt: true, outcome: true, nextStep: true, lead: { select: { id: true, companyName: true, leadType: true, deletedAt: true, ownerId: true } } },
      }),
      this.prisma.taskReminder.findMany({
        where: { recipientId: userId, ...ownAssignedTask, OR: [{ remindAt: { gte: from, lt: to } }, { remindAt: { lt: from }, sentAt: null }] },
        orderBy: { remindAt: 'asc' }, take: 50,
        select: { id: true, remindAt: true, channel: true, sentAt: true, task: { select: { id: true, title: true } } },
      }),
      this.prisma.fieldSession.findFirst({
        where: { userId, status: 'ACTIVE' }, orderBy: { startedAt: 'desc' },
        select: { id: true, startedAt: true, status: true },
      }),
    ]);

    const safeTaskRows = tasks.map((task: any) => ({ ...task, lead: task.lead?.deletedAt || task.lead?.ownerId !== userId || (actor && !can(actor, `${task.lead?.leadType}_LEADS`)) ? null : { id: task.lead.id, companyName: task.lead.companyName, leadType: task.lead.leadType } }));
    const safeFollowUps = followUps.map((item: any) => ({
      ...item,
      task: (!actor || can(actor, 'TASKS')) && item.task && !item.task.deletedAt && item.task.assignments.some((assignment: any) => assignment.userId === userId)
        ? { id: item.task.id, title: item.task.title }
        : null,
    }));
    const safeVisitRows = visits.map((visit: any) => ({ ...visit, lead: visit.lead?.deletedAt || visit.lead?.ownerId !== userId || (actor && !can(actor, `${visit.lead?.leadType}_LEADS`)) ? null : { id: visit.lead.id, companyName: visit.lead.companyName, leadType: visit.lead.leadType } }));
    const timeline = [
      ...safeTaskRows.filter((item: any) => item.dueAt && item.dueAt >= from).map((item: any) => ({ id: `task:${item.id}`, type: 'TASK', at: item.dueAt, title: item.title, taskId: item.id, status: item.status })),
      ...safeFollowUps.filter((item: any) => item.dueAt >= from).map((item: any) => ({ id: `followup:${item.id}`, type: 'FOLLOW_UP', at: item.dueAt, title: item.description || `Follow up with ${item.lead.companyName}`, leadId: item.lead.id, leadType: item.lead.leadType, taskId: item.task?.id ?? null })),
      ...safeVisitRows.map((item: any) => ({ id: `visit:${item.id}`, type: 'SITE_VISIT', at: item.checkInAt, title: item.lead?.companyName ? `Site visit · ${item.lead.companyName}` : 'Site visit', leadId: item.lead?.id ?? null, leadType: item.lead?.leadType ?? null, completedAt: item.checkOutAt })),
      ...(attendance?.checkInAt ? [{ id: `attendance:${attendance.id}`, type: 'CHECK_IN', at: attendance.checkInAt, title: attendance.office?.name ? `Checked in · ${attendance.office.name}` : 'Checked in' }] : []),
    ].sort((a: any, b: any) => new Date(a.at).getTime() - new Date(b.at).getTime());

    const reportingSchedule = await this.prisma.reportingSchedule.findUnique({ where: { userId }, select: { officeCheckIn: true, reportDue: true, workStart: true, workEnd: true, graceMinutes: true, activeDaysMask: true, timezone: true } });
    return {
      date: new Date(from.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10),
      timezone: 'Asia/Kolkata',
      reportingSchedule,
      summary: { openTasks, overdueTasks, tasksDueToday, overdueFollowUps, followUpsDueToday, siteVisits: safeVisitRows.length },
      attendance: attendance ? { available: true, checkedIn: Boolean(attendance.checkInAt), status: attendance.status, checkInAt: attendance.checkInAt, checkOutAt: attendance.checkOutAt, officeName: attendance.office?.name ?? null } : { available: true, checkedIn: false, status: null, checkInAt: null, checkOutAt: null, officeName: null },
      tasks: safeTaskRows,
      followUps: safeFollowUps,
      reminders,
      visits: safeVisitRows,
      timeline,
        fieldActivity: { available: false, activeSession: activeFieldSession, message: 'Working-day status is available here. Planned visits, attendance actions, site visits, GPS route history and synchronization are handled outside this Today view.' },
    };
  }
}
