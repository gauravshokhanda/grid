import { isCustom, requireAction } from '../auth/access-policy';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { TrashListQueryDto } from './trash.dto';

type FileRef = { area: 'leads' | 'tasks' | 'field-visits'; key: string };

@Injectable()
export class TrashService {
  constructor(private readonly prisma: PrismaService) {}

  private requirePage(actor: AuthenticatedUser) {
    if (isCustom(actor)) { requireAction(actor, 'TRASH'); return; }
    if (actor.role.key !== 'ADMIN' && !actor.permissions.some(p => p.pageKey === 'TRASH' && p.accessLevel >= 1)) {
      throw new ForbiddenException('Trash access is not permitted.');
    }
  }

  async list(actor: AuthenticatedUser, query: TrashListQueryDto) {
    this.requirePage(actor);
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const term = query.q?.trim();
    let matchingEntityIds: string[] | undefined;
    if (term) {
      const [leads, tasks] = await Promise.all([
        this.prisma.lead.findMany({ where: { companyName: { contains: term } }, select: { id: true } }),
        this.prisma.task.findMany({ where: { title: { contains: term } }, select: { id: true } }),
      ]);
      matchingEntityIds = [...leads.map(row => row.id), ...tasks.map(row => row.id)];
    }
    const where: Prisma.TrashEntryWhereInput = {
      restoredAt: null,
      ...(actor.role.key === 'ADMIN' ? {} : { deletedById: actor.id }),
      ...(actor.role.key === 'ADMIN' && query.deletedById ? { deletedById: query.deletedById } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(term ? { OR: [{ entityId: { contains: term } }, { entityType: { contains: term } }, { entityId: { in: matchingEntityIds ?? [] } }] } : {}),
    };
    if (query.from || query.to) {
      const start = query.from ? this.istDateBound(query.from, false) : undefined;
      const end = query.to ? this.istDateBound(query.to, true) : undefined;
      if (start && end && start >= end) throw new BadRequestException('The deletion date range is reversed.');
      where.deletedAt = { ...(start ? { gte: start } : {}), ...(end ? { lt: end } : {}) };
    }
    const [entries, total] = await Promise.all([
      this.prisma.trashEntry.findMany({ where, orderBy: [{ deletedAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit, include: { deletedBy: { select: { displayName: true } } } }),
      this.prisma.trashEntry.count({ where }),
    ]);
    const leadIds = entries.filter(row => row.entityType === 'Lead').map(row => row.entityId);
    const taskIds = entries.filter(row => row.entityType === 'Task').map(row => row.entityId);
    const [leads, tasks] = await Promise.all([
      leadIds.length ? this.prisma.lead.findMany({ where: { id: { in: leadIds }, deletedAt: { not: null } }, select: { id: true, companyName: true, leadType: true, stage: true, deletedAt: true, _count: { select: { contacts: true, stages: true, activities: true, notes: true, followUps: true, calculations: true, attachments: true, plannedVisits: true, fieldVisits: true, tasks: true } } } }) : [],
      taskIds.length ? this.prisma.task.findMany({ where: { id: { in: taskIds }, deletedAt: { not: null } }, select: { id: true, title: true, status: true, deletedAt: true, _count: { select: { assignments: true, comments: true, attachments: true, reminders: true, activities: true } } } }) : [],
    ]);
    const detailById = new Map<string, object>([
      ...leads.map(row => [row.id, { label: row.companyName, recordType: row.leadType, status: row.stage, deletedAt: row.deletedAt, dependencies: row._count }] as const),
      ...tasks.map(row => [row.id, { label: row.title, recordType: 'Task', status: row.status, deletedAt: row.deletedAt, dependencies: row._count }] as const),
    ]);
    return {
      data: entries.map(row => ({ ...row, deletedByName: row.deletedBy?.displayName ?? 'Unknown', deletedBy: undefined, record: detailById.get(row.entityId) ?? null })),
      pagination: { page, limit, total, hasMore: page * limit < total, nextPage: page * limit < total ? page + 1 : null },
    };
  }

  private istDateBound(value: string, inclusiveEnd: boolean) {
    const utc = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== value) throw new BadRequestException('Provide a valid deletion date.');
    return new Date(utc.getTime() - 330 * 60_000 + (inclusiveEnd ? 86_400_000 : 0));
  }

  async restore(actor: AuthenticatedUser, id: string) {
    requireAction(actor, 'TRASH', 'restore');
    this.requirePage(actor);
    const entry = await this.findScopedEntry(actor, id);
    const now = new Date();
    await this.prisma.$transaction(async tx => {
      if (entry.entityType === 'Lead') {
        const result = await tx.lead.updateMany({ where: { id: entry.entityId, deletedAt: { not: null } }, data: { deletedAt: null } });
        if (!result.count) throw new NotFoundException('Deleted record was not found.');
      } else if (entry.entityType === 'Task') {
        const current = await tx.task.findFirst({ where: { id: entry.entityId, deletedAt: { not: null } }, select: { lead: { select: { deletedAt: true } }, followUp: { select: { lead: { select: { deletedAt: true } } } } } });
        if (!current) throw new NotFoundException('Deleted record was not found.');
        if (current.lead?.deletedAt || current.followUp?.lead?.deletedAt) throw new ConflictException('Restore the linked Lead before restoring this Task.');
        const result = await tx.task.updateMany({ where: { id: entry.entityId, deletedAt: { not: null } }, data: { deletedAt: null } });
        if (!result.count) throw new NotFoundException('Deleted record was not found.');
      } else throw new NotFoundException('This record type cannot be restored from Trash.');
      await tx.trashEntry.update({ where: { id: entry.id }, data: { restoredAt: now } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'TRASH_RECORD_RESTORED', entityType: entry.entityType, entityId: entry.entityId } });
    });
    return { id: entry.id, entityType: entry.entityType, entityId: entry.entityId, restoredAt: now };
  }

  async permanentlyDelete(actor: AuthenticatedUser, id: string) {
    if (actor.role.key !== 'ADMIN') throw new ForbiddenException('Only an Admin can permanently delete records.');
    const entry = await this.prisma.trashEntry.findFirst({ where: { id, restoredAt: null } });
    if (!entry) throw new NotFoundException('Trash entry was not found.');
    const files = await this.fileReferences(entry.entityType, entry.entityId);
    const targets = files.map(file => this.safeUploadPath(file));
    let dependencies: Record<string, number> = {};
    await this.prisma.$transaction(async tx => {
      if (entry.entityType === 'Lead') {
        const current = await tx.lead.findFirst({ where: { id: entry.entityId, deletedAt: { not: null } }, select: { _count: { select: { contacts: true, stages: true, activities: true, notes: true, followUps: true, calculations: true, attachments: true, plannedVisits: true, fieldVisits: true, tasks: true } } } });
        if (!current) throw new NotFoundException('Deleted lead was not found.');
        dependencies = current._count;
        await tx.lead.delete({ where: { id: entry.entityId } });
      } else if (entry.entityType === 'Task') {
        const current = await tx.task.findFirst({ where: { id: entry.entityId, deletedAt: { not: null } }, select: { _count: { select: { assignments: true, comments: true, attachments: true, reminders: true, activities: true } } } });
        if (!current) throw new NotFoundException('Deleted task was not found.');
        dependencies = current._count;
        await tx.task.delete({ where: { id: entry.entityId } });
      } else throw new BadRequestException('Permanent deletion is not supported for this record type.');
      await tx.trashEntry.delete({ where: { id: entry.id } });
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'TRASH_RECORD_PERMANENTLY_DELETED', entityType: entry.entityType, entityId: entry.entityId, details: { attachmentCount: targets.length, dependencyCounts: dependencies } } });
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2003', 'P2014'].includes(error.code)) throw new BadRequestException('The record has related data that prevents permanent deletion. No records were removed.');
      throw error;
    });
    let removedFiles = 0;
    let missingFiles = 0;
    let failedFiles = 0;
    for (const target of targets) {
      try { await fs.unlink(target); removedFiles++; }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') missingFiles++; else failedFiles++; }
    }
    return { success: true, entityType: entry.entityType, entityId: entry.entityId, dependencies, attachments: { removed: removedFiles, alreadyMissing: missingFiles, cleanupFailed: failedFiles } };
  }

  private async findScopedEntry(actor: AuthenticatedUser, id: string) {
    const entry = await this.prisma.trashEntry.findFirst({ where: { id, restoredAt: null, ...(actor.role.key === 'ADMIN' ? {} : { deletedById: actor.id }) } });
    if (!entry) throw new NotFoundException('Trash entry was not found.');
    return entry;
  }

  private async fileReferences(entityType: string, entityId: string): Promise<FileRef[]> {
    if (entityType === 'Task') {
      const rows = await this.prisma.taskAttachment.findMany({ where: { taskId: entityId }, select: { storageKey: true } });
      return rows.map(row => ({ area: 'tasks', key: row.storageKey }));
    }
    if (entityType === 'Lead') {
      // FieldVisit rows survive lead deletion with leadId set to null. Their
      // attachments belong to that preserved visit history and must remain.
      const attachments = await this.prisma.leadAttachment.findMany({ where: { leadId: entityId }, select: { storageKey: true } });
      return attachments.map(row => ({ area: 'leads' as const, key: row.storageKey }));
    }
    throw new BadRequestException('Permanent deletion is not supported for this record type.');
  }

  private safeUploadPath(file: FileRef) {
    const root = path.resolve(process.cwd(), 'uploads', file.area);
    const target = path.resolve(root, file.key);
    if (!target.startsWith(`${root}${path.sep}`)) throw new BadRequestException('Attachment path is outside the private upload directory.');
    return target;
  }
}
