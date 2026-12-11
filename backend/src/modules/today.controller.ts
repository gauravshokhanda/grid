import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { TaskStatus } from '@prisma/client';
import { Request } from 'express';
import { AccessTokenGuard } from './auth/access-token.guard';
import { PrismaService } from './prisma.service';

@Controller('today')
@UseGuards(AccessTokenGuard)
export class TodayController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getToday(@Req() request: Request) {
    const userId = request.authUser!.id;
    const now = new Date();
    // IST day boundaries (UTC+5:30)
    const IST_MS = 5.5 * 60 * 60 * 1000;
    const ist = new Date(now.getTime() + IST_MS);
    ist.setUTCHours(0, 0, 0, 0);
    const dayStart = new Date(ist.getTime() - IST_MS);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);

    const taskScope = { deletedAt: null, assignments: { some: { userId } } };
    const leadScope = { deletedAt: null, ownerId: userId };

    const [
      openTasks, overdueTasks, upcomingTasks, overdueTodayTasks,
      followUpsDue, followUpsDueList, checkedIn,
    ] = await Promise.all([
      this.prisma.task.count({ where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] } } }),
      this.prisma.task.count({ where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { lt: now } } }),
      this.prisma.task.findMany({
        where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] } },
        select: { id: true, title: true, dueAt: true, priority: true, status: true, lead: { select: { id: true, companyName: true, leadType: true } } },
        orderBy: [{ dueAt: 'asc' }, { priority: 'asc' }],
        take: 10,
      }),
      // Tasks due today (not overdue)
      this.prisma.task.count({
        where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { gte: dayStart, lt: dayEnd } },
      }),
      this.prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { lte: dayEnd }, lead: leadScope } }),
      // Follow-ups due list (up to 5)
      this.prisma.leadFollowUp.findMany({
        where: { completedAt: null, dueAt: { lte: dayEnd }, lead: leadScope },
        orderBy: { dueAt: 'asc' },
        take: 5,
        select: {
          id: true, dueAt: true, description: true,
          lead: { select: { id: true, companyName: true, leadType: true } },
          task: { select: { id: true, title: true } },
        },
      }),
      this.prisma.attendance.findFirst({
        where: { userId, checkInAt: { not: null }, workDate: { gte: dayStart, lt: dayEnd } },
        select: { id: true, checkInAt: true },
      }),
    ]);

    return {
      openTasks,
      overdueTasks,
      tasksDueToday: overdueTodayTasks,
      followUpsDue,
      checkedIn: Boolean(checkedIn),
      checkInAt: checkedIn?.checkInAt ?? null,
      upcomingTasks,
      followUpsDueList,
    };
  }
}
