require('dotenv').config({ path: require('node:path').resolve('backend/.env') });
const fs = require('node:fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const db = new URL(process.env.DATABASE_URL || '');
const base = process.env.TRASH_LEAD_TEST_API_URL || 'http://127.0.0.1:5001/api/v1';
if (!['localhost', '127.0.0.1'].includes(db.hostname) || db.pathname.replace(/^\//, '') !== 'grid_v2' || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Requires local grid_v2 and local API only.');
const results = [];
const check = (name, ok, detail) => results.push({ name, status: ok ? 'Pass' : 'Fail', detail });

async function main() {
  let leadId; let taskId; let visitId; let plannedId;
  try {
    const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD }) });
    const session = await login.json().catch(() => null);
    if (!login.ok) throw new Error(`Admin login HTTP ${login.status}`);
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: process.env.SEED_ADMIN_EMAIL }, select: { id: true } });
    const tag = `GRIDV2-TRASH-LEAD-${Date.now()}`;
    const lead = await prisma.lead.create({ data: { leadType: 'INDUSTRIAL', companyName: tag, ownerId: admin.id, industrial: { create: {} } }, select: { id: true } }); leadId = lead.id;
    const task = await prisma.task.create({ data: { title: `${tag} Task`, createdBy: admin.id, leadId }, select: { id: true } }); taskId = task.id;
    const fieldSession = await prisma.fieldSession.create({ data: { userId: admin.id }, select: { id: true } });
    const planned = await prisma.plannedVisit.create({ data: { leadId, memberId: admin.id, createdById: admin.id, scheduledAt: new Date(Date.now() + 3600000), notes: tag }, select: { id: true } }); plannedId = planned.id;
    const visit = await prisma.fieldVisit.create({ data: { sessionId: fieldSession.id, plannedVisitId: plannedId, leadId, memberId: admin.id, notes: tag }, select: { id: true } }); visitId = visit.id;
    await prisma.visitAttachment.create({ data: { visitId, fileName: `${tag}.jpg`, storageKey: `synthetic/${tag}.jpg`, mimeType: 'image/jpeg', sizeBytes: 1n } });
    const call = async (method, path) => { const response = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${session.accessToken}`, 'content-type': 'application/json' } }); return { status: response.status, body: await response.json().catch(() => null) }; };

    const leadDelete = await call('DELETE', `/leads/industrial/${leadId}`);
    const taskDelete = await call('DELETE', `/tasks/${taskId}`);
    check('Synthetic Lead and dependent Task enter Trash', leadDelete.status === 200 && taskDelete.status === 200, `Lead=${leadDelete.status}; Task=${taskDelete.status}`);
    const leadEntry = await prisma.trashEntry.findUnique({ where: { entityType_entityId: { entityType: 'Lead', entityId: leadId } } });
    const taskEntry = await prisma.trashEntry.findUnique({ where: { entityType_entityId: { entityType: 'Task', entityId: taskId } } });
    const rejected = await call('POST', `/trash/${taskEntry.id}/restore`);
    const stillDeleted = await prisma.task.findUnique({ where: { id: taskId }, select: { deletedAt: true } });
    check('Task restore is blocked until linked Lead is restored', rejected.status === 409 && !!stillDeleted.deletedAt, `HTTP ${rejected.status}; still deleted=${!!stillDeleted.deletedAt}`);
    const restoreLead = await call('POST', `/trash/${leadEntry.id}/restore`);
    const restoreTask = await call('POST', `/trash/${taskEntry.id}/restore`);
    check('Lead and Task restore in dependency order', restoreLead.status === 201 && restoreTask.status === 201, `Lead=${restoreLead.status}; Task=${restoreTask.status}`);

    await call('DELETE', `/tasks/${taskId}`);
    await call('DELETE', `/leads/industrial/${leadId}`);
    const currentLeadEntry = await prisma.trashEntry.findUnique({ where: { entityType_entityId: { entityType: 'Lead', entityId: leadId } } });
    const permanent = await call('DELETE', `/trash/${currentLeadEntry.id}`);
    check('Admin permanent delete reports Lead dependencies', permanent.status === 200 && permanent.body?.dependencies?.fieldVisits === 1 && permanent.body?.dependencies?.plannedVisits === 1 && permanent.body?.dependencies?.tasks === 1, `HTTP ${permanent.status}; ${JSON.stringify(permanent.body?.dependencies || {})}`);
    const [removed, visitAfter, plannedAfter, taskAfter, audit] = await Promise.all([
      prisma.lead.findUnique({ where: { id: leadId }, select: { id: true } }),
      prisma.fieldVisit.findUnique({ where: { id: visitId }, select: { leadId: true, _count: { select: { attachments: true } } } }),
      prisma.plannedVisit.findUnique({ where: { id: plannedId }, select: { id: true } }),
      prisma.task.findUnique({ where: { id: taskId }, select: { leadId: true } }),
      prisma.auditEvent.findFirst({ where: { action: 'TRASH_RECORD_PERMANENTLY_DELETED', entityType: 'Lead', entityId: leadId }, select: { details: true } }),
    ]);
    check('FieldVisit and its attachment history survive Lead deletion', !removed && visitAfter?.leadId === null && visitAfter?._count.attachments === 1, `lead removed=${!removed}; visit preserved=${!!visitAfter}; attachments=${visitAfter?._count.attachments}`);
    check('Planned visit cascades and Task lead link is cleared', !plannedAfter && taskAfter?.leadId === null, `planned removed=${!plannedAfter}; task leadId=${taskAfter?.leadId}`);
    check('Permanent-delete audit retains dependency counts', audit?.details?.dependencyCounts?.fieldVisits === 1 && audit?.details?.dependencyCounts?.plannedVisits === 1, `audit=${!!audit}`);
  } finally {
    // Keep incomplete synthetic records soft-deleted in Trash; never hard-delete during cleanup.
    if (leadId) await prisma.lead.findUnique({ where: { id: leadId }, select: { deletedAt: true } }).then(async row => { if (row && !row.deletedAt) { const now = new Date(); await prisma.$transaction([prisma.lead.update({ where: { id: leadId }, data: { deletedAt: now } }), prisma.trashEntry.upsert({ where: { entityType_entityId: { entityType: 'Lead', entityId: leadId } }, create: { entityType: 'Lead', entityId: leadId, deletedAt: now }, update: { deletedAt: now, restoredAt: null } })]); } }).catch(() => {});
    if (taskId) await prisma.task.findUnique({ where: { id: taskId }, select: { deletedAt: true } }).then(async row => { if (row && !row.deletedAt) { const now = new Date(); await prisma.$transaction([prisma.task.update({ where: { id: taskId }, data: { deletedAt: now } }), prisma.trashEntry.upsert({ where: { entityType_entityId: { entityType: 'Task', entityId: taskId } }, create: { entityType: 'Task', entityId: taskId, deletedAt: now }, update: { deletedAt: now, restoredAt: null } })]); } }).catch(() => {});
    const passed = results.filter(r => r.status === 'Pass').length;
    const output = { total: results.length, passed, failed: results.length - passed, results };
    fs.writeFileSync('.tmp/trash-lead-dependency-api-results.json', JSON.stringify(output, null, 2));
    console.log(JSON.stringify(output, null, 2));
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; prisma.$disconnect(); });
