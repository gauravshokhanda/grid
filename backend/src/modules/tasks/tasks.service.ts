import { isCustom, requireAction, recordScope } from '../auth/access-policy';
import { ownerIds as policyOwnerIds, requireAssignment, customLeadFilter } from '../auth/record-policy';
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuthenticatedUser } from '../auth/auth.types';
import {
  CreateTaskDto, UpdateTaskDto, ChangeTaskStatusDto, AssignTaskDto,
  AddCommentDto, CreateReminderDto, ListTasksDto, CalendarQueryDto,
  TaskStatus, TaskPriority,
} from './tasks.dto';
import * as path from 'path';
import * as fs from 'fs';
import { createTaskReminderIfMissing } from './reminder-scheduling';
import { scheduleNextFollowUpTask } from '../leads/follow-up-scheduling';

const TASK_STATUS_LABEL: Record<string, string> = {
  OPEN: 'To-Do', IN_PROGRESS: 'In Progress', COMPLETED: 'Done', CANCELLED: 'Cancelled',
};

const UPLOADS_DIR = path.join(process.cwd(), 'uploads', 'tasks');

function ensureUploadDir() {
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const taskSelect = {
  id: true, title: true, description: true, status: true, priority: true,
  dueAt: true, createdBy: true, leadId: true, createdAt: true, updatedAt: true,
  lead: { select: { id: true, companyName: true, leadType: true } },
  assignments: {
    select: { userId: true, user: { select: { id: true, displayName: true } } },
  },
  _count: { select: { comments: true, attachments: true } },
  followUp: { select: { id: true, dueAt: true, completedAt: true, leadId: true } },
};

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService) {}

  // ─── List ───────────────────────────────────────────────────────────
  async list(dto: ListTasksDto, caller: AuthenticatedUser) {
    requireAction(caller, 'TASKS');
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: any = { deletedAt: null };

    // Keep task lists aligned with Dashboard visibility. Admin sees all tasks;
    // Managers see their own assignments plus active direct reports; others see self.
    if (recordScope(caller, 'TASKS') === 'ALL') {
      // Organization scope is intentionally unrestricted for Admin.
    } else if (recordScope(caller, 'TASKS') === 'TEAM') {
      const reports = await this.prisma.user.findMany({
        where: { managerId: caller.id, status: 'ACTIVE' }, select: { id: true },
      });
      const memberIds = [caller.id, ...reports.map((user) => user.id)];
      where.assignments = { some: { userId: { in: memberIds } } };
    } else {
      where.assignments = { some: { userId: caller.id } };
    }

    if (dto.search) {
      where.OR = [
        { title: { contains: dto.search } },
        { description: { contains: dto.search } },
        { lead: { companyName: { contains: dto.search } } },
      ];
    }
    if (dto.status) where.status = dto.status;
    if (dto.priority) where.priority = dto.priority;
    if (dto.leadId) where.leadId = dto.leadId;
    if (dto.assigneeId) {
      const assignmentUserFilter = where.assignments?.some?.userId;
      const scope = Array.isArray(assignmentUserFilter?.in)
        ? assignmentUserFilter.in as string[]
        : recordScope(caller, 'TASKS') === 'ALL' ? undefined : [caller.id];
      if (scope && !scope.includes(dto.assigneeId)) return { data: [], total: 0, page, limit };
      where.assignments = { some: { userId: dto.assigneeId } };
    }
    if (dto.dueFrom || dto.dueTo) {
      where.dueAt = {};
      if (dto.dueFrom) where.dueAt.gte = new Date(dto.dueFrom);
      if (dto.dueTo) where.dueAt.lte = new Date(dto.dueTo);
    }
    if (dto.overdueOnly) {
      where.dueAt = { lt: new Date() };
      where.status = { in: ['OPEN', 'IN_PROGRESS'] };
    }

    const [data, total] = await Promise.all([
      this.prisma.task.findMany({
        where, skip, take: limit,
        orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
        select: taskSelect,
      }),
      this.prisma.task.count({ where }),
    ]);

    return {
      data: (await this.safeTasks(data, caller)).map((t: any) => ({ ...t, statusLabel: TASK_STATUS_LABEL[t.status] })),
      total, page, limit,
    };
  }

  // ─── Kanban ──────────────────────────────────────────────────────────
  async kanban(assigneeId: string | undefined, caller: AuthenticatedUser) {
    requireAction(caller, 'TASKS');
    const where: any = { deletedAt: null, status: { notIn: ['CANCELLED'] } };
    const ids = await policyOwnerIds(this.prisma, caller, 'TASKS');
    where.AND = [...(ids ? [{ assignments: { some: { userId: { in: ids } } } }] : []), ...(assigneeId ? [{ assignments: { some: { userId: assigneeId } } }] : [])];

    const tasks = await this.prisma.task.findMany({
      where, orderBy: [{ priority: 'asc' }, { dueAt: 'asc' }],
      select: taskSelect,
    });

    const cols: Record<string, any[]> = { OPEN: [], IN_PROGRESS: [], COMPLETED: [] };
    for (const t of await this.safeTasks(tasks, caller)) {
      const col = cols[t.status] ?? cols.OPEN;
      col.push({ ...t, statusLabel: TASK_STATUS_LABEL[t.status] });
    }
    return cols;
  }

  // ─── Calendar ────────────────────────────────────────────────────────
  async calendar(dto: CalendarQueryDto, caller: AuthenticatedUser) {
    requireAction(caller, 'TASKS');
    const where: any = {
      deletedAt: null,
      dueAt: { gte: new Date(dto.from), lte: new Date(dto.to) },
    };
    const ids = await policyOwnerIds(this.prisma, caller, 'TASKS');
    where.AND = [...(ids ? [{ assignments: { some: { userId: { in: ids } } } }] : []), ...(dto.assigneeId ? [{ assignments: { some: { userId: dto.assigneeId } } }] : [])];

    const tasks = await this.prisma.task.findMany({
      where, orderBy: { dueAt: 'asc' }, select: taskSelect,
    });
    return (await this.safeTasks(tasks, caller)).map(t => ({ ...t, statusLabel: TASK_STATUS_LABEL[t.status] }));
  }

  // ─── Create ──────────────────────────────────────────────────────────
  async create(dto: CreateTaskDto, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'create'); }
    if (caller) await requireAssignment(this.prisma, caller, 'TASKS', dto.assigneeIds ?? []);
    if (caller) await this.requireLinkedLead(dto.leadId, caller);
    const task = await this.prisma.task.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        priority: (dto.priority as any) ?? 'NORMAL',
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        leadId: dto.leadId || null,
        createdBy: callerId,
        assignments: dto.assigneeIds?.length
          ? { create: dto.assigneeIds.map(uid => ({ userId: uid })) }
          : { create: [{ userId: callerId }] },
      },
      select: taskSelect,
    });

    await this.logActivity(task.id, callerId, 'created', { title: task.title });
    return { ...(caller ? (await this.safeTasks([task], caller))[0] : task), statusLabel: TASK_STATUS_LABEL[task.status] };
  }

  // ─── Find one ────────────────────────────────────────────────────────
  async findOne(id: string, caller?: AuthenticatedUser) {
    if (caller) requireAction(caller, 'TASKS');
    let ownerIds: string[] | undefined;
    if (caller && recordScope(caller, 'TASKS') === 'TEAM') {
      const reports = await this.prisma.user.findMany({ where: { managerId: caller.id, status: 'ACTIVE' }, select: { id: true } });
      ownerIds = [caller.id, ...reports.map(user => user.id)];
    } else if (caller && recordScope(caller, 'TASKS') !== 'ALL') {
      ownerIds = [caller.id];
    }
    const task = await this.prisma.task.findFirst({
      where: { id, deletedAt: null, ...(ownerIds ? { assignments: { some: { userId: { in: ownerIds } } } } : {}) },
      select: {
        ...taskSelect,
        reminders: {
          select: { id: true, remindAt: true, channel: true, recipientId: true, sentAt: true, recurDays: true },
          orderBy: { remindAt: 'asc' },
        },
        activities: {
          select: { id: true, actorId: true, action: true, details: true, createdAt: true, actor: { select: { displayName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });
    if (!task) throw new NotFoundException('Task not found');
    return { ...(caller ? (await this.safeTasks([task], caller))[0] : task), statusLabel: TASK_STATUS_LABEL[task.status] };
  }

  private async safeTasks(rows: any[], caller: AuthenticatedUser) {
    if (!isCustom(caller)) return rows;
    const leads = await this.prisma.lead.findMany({ where: { id: { in: rows.map(t => t.leadId).filter(Boolean) }, deletedAt: null, ...await customLeadFilter(this.prisma, caller) }, select: { id: true } });
    const allowed = new Set(leads.map(l => l.id));
    return rows.map(t => ({ ...t, lead: allowed.has(t.leadId) ? t.lead : null, leadId: allowed.has(t.leadId) ? t.leadId : null, followUp: allowed.has(t.leadId) ? t.followUp : null }));
  }

  private async requireLinkedLead(leadId: string | undefined, caller: AuthenticatedUser) {
    if (!leadId || !isCustom(caller)) return;
    const lead = await this.prisma.lead.findFirst({ where: { id: leadId, deletedAt: null, ...await customLeadFilter(this.prisma, caller) }, select: { id: true } });
    if (!lead) throw new NotFoundException('Lead not found.');
  }

  private async requireTaskScope(id: string, caller?: AuthenticatedUser) {
    if (caller) requireAction(caller, 'TASKS');
    if (!caller || recordScope(caller, 'TASKS') === 'ALL') return;
    const ownerIds = recordScope(caller, 'TASKS') === 'TEAM'
      ? [caller.id, ...(await this.prisma.user.findMany({ where: { managerId: caller.id, status: 'ACTIVE' }, select: { id: true } })).map(user => user.id)]
      : [caller.id];
    const visible = await this.prisma.task.findFirst({
      where: { id, deletedAt: null, assignments: { some: { userId: { in: ownerIds } } } },
      select: { id: true },
    });
    if (!visible) throw new NotFoundException('Task not found');
  }

  // ─── Update ──────────────────────────────────────────────────────────
  async update(id: string, dto: UpdateTaskDto, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'edit'); await this.requireTaskScope(id, caller); }
    if (caller) await this.requireLinkedLead(dto.leadId, caller);
    await this.requireTask(id);
    const task = await this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        description: dto.description !== undefined ? (dto.description?.trim() || null) : undefined,
        priority: dto.priority as any,
        dueAt: dto.dueAt !== undefined ? (dto.dueAt ? new Date(dto.dueAt) : null) : undefined,
        leadId: dto.leadId !== undefined ? (dto.leadId || null) : undefined,
      },
      select: taskSelect,
    });
    await this.logActivity(id, callerId, 'updated', { fields: Object.keys(dto) });
    return { ...(caller ? (await this.safeTasks([task], caller))[0] : task), statusLabel: TASK_STATUS_LABEL[task.status] };
  }

  // ─── Change status ───────────────────────────────────────────────────
  async changeStatus(id: string, dto: ChangeTaskStatusDto, caller: AuthenticatedUser) {
    requireAction(caller, 'TASKS', 'status');
    // Status actions from Today and task detail must use the same authorized
    // visibility scope as reads; knowing another task ID is not permission.
    await this.requireTaskScope(id, caller);
    const existing = await this.requireTask(id);
    if (isCustom(caller) && dto.status === 'COMPLETED' && existing.followUp && !existing.followUp.completedAt) {
      requireAction(caller, 'FOLLOW_UPS', 'complete');
      const visible = await this.prisma.lead.findFirst({ where: { id: existing.followUp.leadId, deletedAt: null, ...await customLeadFilter(this.prisma, caller, 'FOLLOW_UPS') }, select: { id: true } });
      if (!visible) throw new NotFoundException('Follow-up not found');
    }
    const task = await this.prisma.$transaction(async tx => {
      const updated = await tx.task.update({
        where: { id },
        data: { status: dto.status as any },
        select: taskSelect,
      });
      if (dto.status === 'COMPLETED' && existing.followUp && !existing.followUp.completedAt) {
        await tx.leadFollowUp.update({ where: { id: existing.followUp.id }, data: { completedAt: new Date() } });
        await scheduleNextFollowUpTask(tx, existing.followUp.leadId, caller.id);
      }
      return updated;
    });

    await this.logActivity(id, caller.id, 'status_changed', { from: existing.status, to: dto.status });
    return { ...(caller ? (await this.safeTasks([task], caller))[0] : task), statusLabel: TASK_STATUS_LABEL[task.status] };
  }

  // ─── Delete (soft) ───────────────────────────────────────────────────
  async remove(id: string, caller: AuthenticatedUser) {
    requireAction(caller, 'TASKS', 'delete');
    const visible = await this.findOne(id, caller);
    const deletedAt = new Date();
    await this.prisma.$transaction(async tx => {
      await tx.task.update({ where: { id: visible.id }, data: { deletedAt } });
      await tx.trashEntry.upsert({ where: { entityType_entityId: { entityType: 'Task', entityId: id } }, create: { entityType: 'Task', entityId: id, deletedById: caller.id, deletedAt, expiresAt: null }, update: { deletedById: caller.id, deletedAt, expiresAt: null, restoredAt: null } });
      await tx.taskActivity.create({ data: { taskId: id, actorId: caller.id, action: 'deleted', details: {} } });
      await tx.auditEvent.create({ data: { actorId: caller.id, action: 'TASK_DELETED', entityType: 'Task', entityId: id } });
    });
    return { ok: true };
  }

  // ─── Assign / unassign ───────────────────────────────────────────────
  async addAssignee(id: string, dto: AssignTaskDto, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'assign'); await this.requireTaskScope(id, caller); }
    if (caller) await requireAssignment(this.prisma, caller, 'TASKS', [dto.userId]);
    await this.requireTask(id);
    await this.prisma.taskAssignment.upsert({
      where: { taskId_userId: { taskId: id, userId: dto.userId } },
      create: { taskId: id, userId: dto.userId },
      update: {},
    });
    await this.logActivity(id, callerId, 'assignee_added', { userId: dto.userId });
    return { ok: true };
  }

  async removeAssignee(id: string, userId: string, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'assign'); await this.requireTaskScope(id, caller); }
    await this.requireTask(id);
    await this.prisma.taskAssignment.deleteMany({ where: { taskId: id, userId } });
    await this.logActivity(id, callerId, 'assignee_removed', { userId });
    return { ok: true };
  }

  // ─── Comments ────────────────────────────────────────────────────────
  async addComment(id: string, dto: AddCommentDto, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'comment'); await this.requireTaskScope(id, caller); }
    await this.requireTask(id);
    const comment = await this.prisma.taskComment.create({
      data: { taskId: id, authorId: callerId, body: dto.body.trim() },
      select: { id: true, body: true, createdAt: true, author: { select: { id: true, displayName: true } } },
    });
    return comment;
  }

  async listComments(id: string, caller?: AuthenticatedUser) {
    await this.requireTask(id);
    await this.requireTaskScope(id, caller);
    return this.prisma.taskComment.findMany({
      where: { taskId: id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, body: true, createdAt: true, author: { select: { id: true, displayName: true } } },
    });
  }

  // ─── Reminders ───────────────────────────────────────────────────────
  async addReminder(id: string, dto: CreateReminderDto, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'reminder'); await this.requireTaskScope(id, caller); }
    if (caller && dto.recipientId && dto.recipientId !== caller.id) await requireAssignment(this.prisma, caller, 'TASKS', [dto.recipientId]);
    await this.requireTask(id);
    const result = await this.prisma.$transaction(tx => createTaskReminderIfMissing(tx, {
        taskId: id,
        remindAt: new Date(dto.remindAt),
        channel: dto.channel ?? 'APP',
        recipientId: dto.recipientId || callerId,
        createdBy: callerId,
        recurDays: dto.recurDays || null,
      }));
    return result.reminder;
  }

  async listReminders(id: string, caller?: AuthenticatedUser) {
    await this.requireTask(id);
    await this.requireTaskScope(id, caller);
    return this.prisma.taskReminder.findMany({
      where: { taskId: id },
      orderBy: { remindAt: 'asc' },
      select: { id: true, remindAt: true, channel: true, recipientId: true, recurDays: true, sentAt: true, errorMsg: true },
    });
  }

  async removeReminder(taskId: string, reminderId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'reminder'); await this.requireTaskScope(taskId, caller); }
    await this.requireTask(taskId);
    await this.prisma.taskReminder.deleteMany({ where: { id: reminderId, taskId } });
    return { ok: true };
  }

  // ─── Attachments ────────────────────────────────────────────────────
  async saveAttachment(taskId: string, file: Express.Multer.File, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'attachment'); await this.requireTaskScope(taskId, caller); }
    await this.requireTask(taskId);
    ensureUploadDir();
    const storageKey = `${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const dest = path.join(UPLOADS_DIR, storageKey);
    fs.writeFileSync(dest, file.buffer);
    const att = await this.prisma.taskAttachment.create({
      data: { taskId, fileName: file.originalname, storageKey, mimeType: file.mimetype, sizeBytes: BigInt(file.size) },
      select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
    });
    await this.logActivity(taskId, callerId, 'attachment_added', { fileName: file.originalname });
    return { ...att, sizeBytes: att.sizeBytes.toString() };
  }

  async listAttachments(taskId: string, caller?: AuthenticatedUser) {
    await this.requireTask(taskId);
    await this.requireTaskScope(taskId, caller);
    const atts = await this.prisma.taskAttachment.findMany({
      where: { taskId }, orderBy: { createdAt: 'desc' },
      select: { id: true, fileName: true, mimeType: true, sizeBytes: true, createdAt: true },
    });
    return (atts as any[]).map(a => ({ ...a, sizeBytes: a.sizeBytes.toString() }));
  }

  async getAttachmentFile(attachmentId: string, caller?: AuthenticatedUser) {
    if (caller) requireAction(caller, 'TASKS', 'download');
    const att = await this.prisma.taskAttachment.findUnique({ where: { id: attachmentId } });
    if (!att) throw new NotFoundException('Attachment not found');
    await this.requireTaskScope(att.taskId, caller);
    const filePath = path.join(UPLOADS_DIR, att.storageKey);
    if (!fs.existsSync(filePath)) throw new NotFoundException('File not found on disk');
    return { filePath, fileName: att.fileName, mimeType: att.mimeType };
  }

  async removeAttachment(taskId: string, attachmentId: string, callerId: string, caller?: AuthenticatedUser) {
    if (caller) { requireAction(caller, 'TASKS', 'attachment'); await this.requireTaskScope(taskId, caller); }
    await this.requireTask(taskId);
    const att = await this.prisma.taskAttachment.findFirst({ where: { id: attachmentId, taskId } });
    if (!att) throw new NotFoundException('Attachment not found');
    const filePath = path.join(UPLOADS_DIR, att.storageKey);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    await this.prisma.taskAttachment.delete({ where: { id: attachmentId } });
    await this.logActivity(taskId, callerId, 'attachment_removed', { fileName: att.fileName });
    return { ok: true };
  }

  // ─── Follow-up helpers ───────────────────────────────────────────────
  // ─── Utils ───────────────────────────────────────────────────────────
  async requireTask(id: string) {
    const t = await this.prisma.task.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true, followUp: { select: { id: true, leadId: true, completedAt: true } } },
    });
    if (!t) throw new NotFoundException('Task not found');
    return t;
  }

  private async logActivity(taskId: string, actorId: string | null, action: string, details: object) {
    await this.prisma.taskActivity.create({
      data: { taskId, actorId, action, details },
    });
  }
}
