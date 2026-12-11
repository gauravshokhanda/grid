import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma.service';
import { createTaskReminderIfMissing } from './reminder-scheduling';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(private prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async processReminders() {
    const now = new Date();
    const claimWindow = new Date(now.getTime() - 5 * 60 * 1000); // 5-min claim window

    // Atomically claim unclaimed, unsent, due reminders (max 20 per tick)
    const claimed = await this.prisma.$transaction(async (tx: any) => {
      const due = await tx.taskReminder.findMany({
        where: {
          sentAt: null,
          remindAt: { lte: now },
          claimedAt: null,
          retryCount: { lt: 3 },
        },
        take: 20,
        orderBy: { remindAt: 'asc' },
        select: { id: true, taskId: true, channel: true, recipientId: true, recurDays: true, retryCount: true },
      });
      if (!due.length) return [];
      const ids = due.map((r: any) => r.id);
      await tx.taskReminder.updateMany({
        where: { id: { in: ids }, claimedAt: null },
        data: { claimedAt: now },
      });
      return due;
    });

    for (const reminder of claimed) {
      try {
        await this.dispatch(reminder);

        // Schedule next occurrence if recurring
        if (reminder.recurDays) {
          const nextAt = new Date(now.getTime() + reminder.recurDays * 86_400_000);
          await this.prisma.$transaction(async tx => {
            await createTaskReminderIfMissing(tx, {
              taskId: reminder.taskId,
              remindAt: nextAt,
              channel: reminder.channel,
              recipientId: reminder.recipientId,
              recurDays: reminder.recurDays,
            });
            await tx.taskReminder.update({ where: { id: reminder.id }, data: { sentAt: now, claimedAt: null, errorMsg: null } });
          });
        } else {
          await this.prisma.taskReminder.update({ where: { id: reminder.id }, data: { sentAt: now, claimedAt: null, errorMsg: null } });
        }
      } catch (err: any) {
        this.logger.warn(`Reminder ${reminder.id} dispatch failed: ${err?.message}`);
        await this.prisma.taskReminder.update({
          where: { id: reminder.id },
          data: {
            claimedAt: null,
            retryCount: { increment: 1 },
            lastAttemptAt: now,
            errorMsg: err?.message ?? 'Unknown error',
          },
        });
      }
    }

    // Also release stale claims older than 10 minutes (in case server crashed mid-process)
    await this.prisma.taskReminder.updateMany({
      where: {
        sentAt: null,
        claimedAt: { lte: new Date(now.getTime() - 10 * 60 * 1000), not: null },
      },
      data: { claimedAt: null },
    });
  }

  private async dispatch(reminder: {
    id: string; taskId: string; channel: string; recipientId: string | null; retryCount: number;
  }) {
    const task = await this.prisma.task.findUnique({
      where: { id: reminder.taskId },
      select: { title: true, dueAt: true },
    });
    if (!task) return;

    switch (reminder.channel) {
      case 'APP':
        // In-app notification: stored in ActivityLog for now (UI polls /today)
        this.logger.log(`[APP] Reminder: "${task.title}" → user ${reminder.recipientId}`);
        break;
      case 'EMAIL':
        // TODO: plug in email provider (Nodemailer/SendGrid)
        this.logger.log(`[EMAIL] Reminder: "${task.title}" → user ${reminder.recipientId}`);
        break;
      case 'WHATSAPP':
        // TODO: plug in WhatsApp Business API
        this.logger.log(`[WHATSAPP] Reminder: "${task.title}" → user ${reminder.recipientId}`);
        break;
      default:
        this.logger.warn(`Unknown channel: ${reminder.channel}`);
    }
  }
}
