import { Prisma } from '@prisma/client';

/** Idempotent reminder insert shared by user scheduling and recurring delivery. */
export async function createTaskReminderIfMissing(
  tx: Prisma.TransactionClient,
  data: Prisma.TaskReminderUncheckedCreateInput,
) {
  const channel = String(data.channel);
  const recipientId = data.recipientId ?? null;
  const remindAt = new Date(data.remindAt instanceof Date ? data.remindAt.getTime() : new Date(data.remindAt as string).getTime());
  remindAt.setMilliseconds(0);
  await tx.$queryRaw`SELECT id FROM \`Task\` WHERE id = ${data.taskId} FOR UPDATE`;
  const existing = await tx.taskReminder.findFirst({
    where: { taskId: data.taskId, remindAt, channel: channel as never, recipientId },
    select: { id: true, remindAt: true, channel: true, recipientId: true, recurDays: true, sentAt: true },
  });
  if (existing) return { reminder: existing, created: false };
  const reminder = await tx.taskReminder.create({ data: { ...data, remindAt }, select: { id: true, remindAt: true, channel: true, recipientId: true, recurDays: true, sentAt: true } });
  return { reminder, created: true };
}
