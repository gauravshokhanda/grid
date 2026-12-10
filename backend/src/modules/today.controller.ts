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
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    const taskScope = { deletedAt: null, assignments: { some: { userId } } };
    const leadScope = { deletedAt: null, ownerId: userId };
    const [openTasks, overdueTasks, upcomingTasks, followUpsDue, checkedIn] = await Promise.all([
      this.prisma.task.count({ where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] } } }),
      this.prisma.task.count({ where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { lt: now } } }),
      this.prisma.task.findMany({
        where: { ...taskScope, status: { in: [TaskStatus.OPEN, TaskStatus.IN_PROGRESS] }, dueAt: { gte: now } },
        select: { id: true, title: true, dueAt: true, priority: true, status: true, lead: { select: { id: true, companyName: true } } },
        orderBy: { dueAt: 'asc' }, take: 8,
      }),
      this.prisma.leadFollowUp.count({ where: { completedAt: null, dueAt: { lte: now }, lead: leadScope } }),
      this.prisma.attendance.findFirst({ where: { userId, checkOutAt: null, checkInAt: { not: null }, workDate: { gte: dayStart, lt: dayEnd } }, select: { id: true, checkInAt: true } }),
    ]);
    return { openTasks, overdueTasks, followUpsDue, checkedIn: Boolean(checkedIn), upcomingTasks };
  }
}
