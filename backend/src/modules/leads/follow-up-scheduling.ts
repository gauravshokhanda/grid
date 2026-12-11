import { LeadStage, LeadType, Prisma } from '@prisma/client';

/** Create at most one open follow-up per lead. The lead row lock serializes
 * stage transitions, lead creation and completion-triggered scheduling. */
export async function createLeadFollowUpIfDue(
  tx: Prisma.TransactionClient,
  leadId: string,
  leadType: LeadType,
  stage: LeadStage,
  description: string,
) {
  const parameter = await tx.followUpParameter.findUnique({
    where: { leadType_stage: { leadType, stage } },
  });
  if (!parameter?.enabled || parameter.offsetDays == null || parameter.offsetDays < 1) return null;

  await tx.$queryRaw`SELECT id FROM \`Lead\` WHERE id = ${leadId} FOR UPDATE`;
  const existing = await tx.leadFollowUp.findFirst({
    where: { leadId, completedAt: null },
    select: { id: true },
  });
  if (existing) return existing;

  const dueAt = new Date();
  dueAt.setDate(dueAt.getDate() + parameter.offsetDays);
  dueAt.setHours(0, 0, 0, 0);
  return tx.leadFollowUp.create({ data: { leadId, dueAt, description } });
}

/** After a follow-up is completed, use the current stage cadence and atomically
 * create the next follow-up task pair. Existing pending items are never moved. */
export async function scheduleNextFollowUpTask(
  tx: Prisma.TransactionClient,
  leadId: string,
  callerId: string,
) {
  await tx.$queryRaw`SELECT id FROM \`Lead\` WHERE id = ${leadId} FOR UPDATE`;
  const lead = await tx.lead.findFirst({
    where: { id: leadId, deletedAt: null },
    select: { stage: true, leadType: true },
  });
  if (!lead) return null;

  const parameter = await tx.followUpParameter.findUnique({
    where: { leadType_stage: { leadType: lead.leadType, stage: lead.stage } },
  });
  if (!parameter?.enabled || parameter.offsetDays == null || parameter.offsetDays < 1) return null;

  const existing = await tx.leadFollowUp.findFirst({
    where: { leadId, completedAt: null },
    select: { id: true },
  });
  if (existing) return existing;

  const dueAt = new Date();
  dueAt.setDate(dueAt.getDate() + parameter.offsetDays);
  dueAt.setHours(0, 0, 0, 0);
  const task = await tx.task.create({
    data: {
      title: `Follow up: ${lead.leadType} lead`,
      dueAt,
      createdBy: callerId,
      leadId,
      status: 'OPEN',
      priority: 'NORMAL',
      assignments: { create: [{ userId: callerId }] },
    },
    select: { id: true },
  });
  return tx.leadFollowUp.create({
    data: {
      leadId,
      dueAt,
      description: `Follow-up (auto-scheduled after ${lead.stage})`,
      taskId: task.id,
    },
  });
}
