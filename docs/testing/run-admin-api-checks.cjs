const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const base = process.env.ADMIN_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const evidence = { baseUrl: base, startedAt: new Date().toISOString(), results: [], assertions: 0, passed: 0, failed: 0 };
const tokens = {};
let syntheticTaskId = null;

function check(name, ok, detail) {
  evidence.assertions++;
  if (ok) evidence.passed++; else evidence.failed++;
  evidence.results.push({ name, status: ok ? 'Pass' : 'Fail', detail });
  if (!ok) throw new Error(`${name}: ${detail}`);
}
async function login(key) {
  const account = key === 'admin' ? { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD } : accounts[key];
  if (!account?.email || !account?.password) throw new Error(`Local synthetic ${key} login settings are missing.`);
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: account.email, password: account.password }) });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Synthetic ${key} login returned ${response.status}.`);
  tokens[key] = body.accessToken;
}
async function api(key, route, method = 'GET', payload) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { ...(key ? { Authorization: `Bearer ${tokens[key]}` } : {}), 'Content-Type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
function hasUnredactedSecret(value) {
  if (Array.isArray(value)) return value.some(hasUnredactedSecret);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, nested]) => /password|token|otp|secret|authorization|cookie/i.test(key)
    ? nested !== '[REDACTED]' : hasUnredactedSecret(nested));
}
async function expectStatus(name, key, route, expected, method, payload) {
  const result = await api(key, route, method, payload);
  check(name, result.status === expected, `HTTP ${result.status}; expected ${expected}.`);
  return result;
}

(async()=>{
  try {
    for (const key of ['admin','manager-a','member-a','member-b']) await login(key);
    check('Admin user list allowed', (await expectStatus('Admin users list', 'admin', '/admin/users', 200)).body instanceof Array, 'Admin receives a user list.');
    await expectStatus('Manager user list denied', 'manager-a', '/admin/users', 403);
    await expectStatus('Member user list denied', 'member-a', '/admin/users', 403);
    const feed = await expectStatus('Admin System Activity allowed', 'admin', '/admin/system-activity?page=1&limit=2', 200);
    check('System Activity page shape and cap', Array.isArray(feed.body?.data) && feed.body.data.length <= 2 && feed.body.pagination?.limit === 2, 'Paginated response is bounded to requested limit.');
    check('System Activity includes module, actor identity, timestamp and record identity', feed.body?.data.every(row => typeof row.module === 'string' && (row.actorId === null || row.actor?.displayName) && row.createdAt && row.entityType), 'Each returned event identifies its module and audit context; scheduled system events may have no user actor.');
    await expectStatus('System Activity module filter accepted', 'admin', '/admin/system-activity?module=Tasks', 200);
    await expectStatus('System Activity is append-only through normal APIs', 'admin', '/admin/system-activity', 404, 'POST', { action: 'TAMPER' });
    check('System Activity details contain no unredacted credential keys', !hasUnredactedSecret(feed.body?.data), 'Credential-like audit keys are recursively redacted.');
    await expectStatus('Manager System Activity denied', 'manager-a', '/admin/system-activity', 403);
    await expectStatus('Member System Activity denied', 'member-a', '/admin/system-activity', 403);
    await expectStatus('System Activity requires authentication', null, '/admin/system-activity', 401);
    await expectStatus('Invalid IST date rejected', 'admin', '/admin/system-activity?from=2026-02-30', 400);
    await expectStatus('Reversed IST range rejected', 'admin', '/admin/system-activity?from=2026-12-12&to=2026-12-11', 400);
    const offices = await expectStatus('Admin office list allowed', 'admin', '/admin/offices', 200);
    check('Office records use the contractual 200 m radius', Array.isArray(offices.body) && offices.body.every(row => row.checkInRadiusMeters === 200), 'Every returned office is configured at 200 m.');
    await expectStatus('Manager office list denied', 'manager-a', '/admin/offices', 403);
    await expectStatus('Member office list denied', 'member-a', '/admin/offices', 403);
    await expectStatus('Admin Master list allowed', 'admin', '/admin/masters/plant-types', 200);
    await expectStatus('Manager Master list denied', 'manager-a', '/admin/masters/plant-types', 403);
    await expectStatus('Member Master list denied', 'member-a', '/admin/masters/plant-types', 403);
    await expectStatus('Admin price-basis history allowed', 'admin', '/leads/pricing-parameters', 200);
    await expectStatus('Manager price-basis history denied', 'manager-a', '/leads/pricing-parameters', 403);
    await expectStatus('Member price-basis history denied', 'member-a', '/leads/pricing-parameters', 403);
    await expectStatus('Admin current price basis allowed', 'admin', '/leads/pricing-parameters/current', 200);
    await expectStatus('Manager current price basis denied', 'manager-a', '/leads/pricing-parameters/current', 403);
    await expectStatus('Member current price basis denied', 'member-a', '/leads/pricing-parameters/current', 403);
    const payload = { effectiveFrom: '2026-12-11', lpgPricePerKg: 100, reason: 'Synthetic authorization check' };
    await expectStatus('Manager price-basis write denied before mutation', 'manager-a', '/leads/pricing-parameters', 403, 'POST', payload);
    await expectStatus('Member price-basis write denied before mutation', 'member-a', '/leads/pricing-parameters', 403, 'POST', payload);
    await expectStatus('Admin Trash list allowed', 'admin', '/trash', 200);
    const memberTrash = await expectStatus('Member Trash list allowed', 'member-a', '/trash', 200);
    const managerTrash = await expectStatus('Manager Trash list allowed', 'manager-a', '/trash', 200);
    await expectStatus('Trash date and deleted-by filters accepted', 'admin', '/trash?from=2026-01-01&to=2026-12-31&deletedById=' + encodeURIComponent(accounts['member-a'].id), 200);
    await expectStatus('Trash rejects reversed deletion dates', 'admin', '/trash?from=2026-12-12&to=2026-12-11', 400);
    const tamperedTrash = await expectStatus('Member cannot broaden Trash with another deleted-by filter', 'member-a', '/trash?deletedById=' + encodeURIComponent(accounts['manager-a'].id), 200);
    check('Trash deleted-by query tampering stays scoped', tamperedTrash.body?.data?.every(row => row.deletedById === accounts['member-a'].id), 'Non-Admin deleted-by query input cannot widen the caller’s Trash scope.');
    check('Standard-role Trash results are scoped to deleter',
      memberTrash.body?.data?.every(row => row.deletedById === accounts['member-a'].id)
        && managerTrash.body?.data?.every(row => row.deletedById === accounts['manager-a'].id),
      'Each returned Trash entry was deleted by the authenticated role account.');
    await expectStatus('Member cannot permanently delete', 'member-a', '/trash/nonexistent-entry', 403, 'DELETE');
    await expectStatus('Manager cannot permanently delete', 'manager-a', '/trash/nonexistent-entry', 403, 'DELETE');
    await expectStatus('Member foreign restore is hidden', 'member-a', '/trash/nonexistent-entry/restore', 404, 'POST');
    const syntheticTitle = `GRIDV2-TRASH-UAT-${Date.now()}`;
    const createdTask = await expectStatus('Member creates disposable Trash task', 'member-a', '/tasks', 201, 'POST', { title: syntheticTitle, assigneeIds: [accounts['member-a'].id] });
    const taskId = createdTask.body?.id;
    syntheticTaskId = taskId || null;
    check('Disposable Trash task has an ID', typeof taskId === 'string' && taskId.length > 0, 'The task was created through the authenticated application API.');
    if (taskId) {
      await expectStatus('Synthetic task edit succeeds', 'member-a', `/tasks/${taskId}`, 200, 'PATCH', { title: `${syntheticTitle} edited` });
      await expectStatus('Synthetic task status change succeeds', 'member-a', `/tasks/${taskId}/status`, 201, 'POST', { status: 'IN_PROGRESS' });
      await expectStatus('Synthetic task assignment succeeds', 'member-a', `/tasks/${taskId}/assign`, 201, 'POST', { userId: accounts['member-b'].id });
      await expectStatus('Synthetic task unassignment succeeds', 'member-a', `/tasks/${taskId}/assign/${accounts['member-b'].id}`, 200, 'DELETE');
      await expectStatus('Synthetic task comment creation succeeds', 'member-a', `/tasks/${taskId}/comments`, 201, 'POST', { body: 'Disposable audit coverage comment.' });
      const attachmentForm = new FormData();
      attachmentForm.append('file', new Blob([Buffer.from('Synthetic attachment audit regression only.')], { type: 'text/plain' }), 'synthetic-audit.txt');
      const attachmentUpload = await fetch(`${base}/tasks/${taskId}/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${tokens['member-a']}` }, body: attachmentForm });
      const attachment = await attachmentUpload.json().catch(() => null);
      check('Synthetic attachment upload succeeds', attachmentUpload.status === 201 && typeof attachment?.id === 'string', `HTTP ${attachmentUpload.status}; disposable task only.`);
      if (attachment?.id) {
        const fileRead = await fetch(`${base}/tasks/attachments/${attachment.id}/download`, { headers: { Authorization: `Bearer ${tokens['member-a']}` } });
        check('Task attachment download is authorized', fileRead.status === 200 && (await fileRead.text()).includes('Synthetic attachment audit regression only.'), `HTTP ${fileRead.status}; owner scope.`);
        const foreignRead = await fetch(`${base}/tasks/attachments/${attachment.id}/download`, { headers: { Authorization: `Bearer ${tokens['member-b']}` } });
        check('Foreign Member cannot download task attachment', foreignRead.status === 404, `HTTP ${foreignRead.status}; cross-user scope.`);
        await expectStatus('Synthetic task attachment removal succeeds', 'member-a', `/tasks/${taskId}/attachments/${attachment.id}`, 200, 'DELETE');
      }
      const reminder = await expectStatus('Synthetic task reminder creation succeeds', 'member-a', `/tasks/${taskId}/reminders`, 201, 'POST', { remindAt: new Date(Date.now() + 60 * 60_000).toISOString(), recipientId: accounts['member-a'].id });
      if (reminder.body?.id) await expectStatus('Synthetic task reminder deletion succeeds', 'member-a', `/tasks/${taskId}/reminders/${reminder.body.id}`, 200, 'DELETE');
      const taskAuditActions = await prisma.auditEvent.findMany({ where: { entityType: 'Task', entityId: taskId }, select: { action: true, actorId: true } });
      for (const action of ['TASK_CREATED', 'TASK_UPDATED', 'TASK_STATUS_CHANGED', 'TASK_ASSIGNEE_ADDED', 'TASK_ASSIGNEE_REMOVED', 'TASK_COMMENT_ADDED', 'TASK_ATTACHMENT_ADDED', 'TASK_ATTACHMENT_REMOVED', 'TASK_REMINDER_CREATED', 'TASK_REMINDER_DELETED']) {
        check(`Task mutation audit ${action}`, taskAuditActions.some(row => row.action === action && row.actorId === accounts['member-a'].id), `AuditEvent records ${action} for the exact synthetic task and actor.`);
      }
      await expectStatus('Owner soft-deletes disposable task', 'member-a', `/tasks/${taskId}`, 200, 'DELETE');
      const deletedList = await expectStatus('Owner sees own deleted task in Trash', 'member-a', `/trash?q=${encodeURIComponent(syntheticTitle)}`, 200);
      const trashRow = deletedList.body?.data?.find(row => row.entityId === taskId);
      check('Deleted task is listed for its owner', Boolean(trashRow), 'Soft-deleted task is hidden from active list and visible in its owner Trash scope.');
      check('Trash dependency impact is visible before Admin delete', Boolean(trashRow?.record?.dependencies && typeof trashRow.record.dependencies.comments === 'number' && typeof trashRow.record.dependencies.assignments === 'number'), 'Trash reports related Task records for confirmation and preflight.');
      if (trashRow) {
        await expectStatus('Manager cannot restore another role Trash entry', 'manager-a', `/trash/${trashRow.id}/restore`, 404, 'POST');
        await expectStatus('Member cannot permanently delete owned Trash entry', 'member-a', `/trash/${trashRow.id}`, 403, 'DELETE');
        await expectStatus('Owner restores disposable task', 'member-a', `/trash/${trashRow.id}/restore`, 201, 'POST');
        const activeList = await expectStatus('Restored task returns to active list', 'member-a', `/tasks?search=${encodeURIComponent(syntheticTitle)}`, 200);
        check('Restored disposable task is active', activeList.body?.data?.some(row => row.id === taskId), 'Restored task appears in the owner task list.');
        const redelete = await expectStatus('Owner returns disposable task to Trash', 'member-a', `/tasks/${taskId}`, 200, 'DELETE');
        const freshEntry = await prisma.trashEntry.findUnique({ where: { entityType_entityId: { entityType: 'Task', entityId: taskId } }, select: { id: true } });
        check('Disposable task re-enters Trash', Boolean(freshEntry), 'The task was soft-deleted again for the Admin purge test.');
        if (freshEntry) {
          const purge = await expectStatus('Admin permanently deletes isolated synthetic task', 'admin', `/trash/${freshEntry.id}`, 200, 'DELETE');
          const remains = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true } });
          const audit = await prisma.auditEvent.findFirst({ where: { action: 'TRASH_RECORD_PERMANENTLY_DELETED', entityType: 'Task', entityId: taskId }, select: { id: true, details: true } });
          check('Admin purge removes only the disposable task and retains dependency audit', purge.body?.success === true && remains === null && Boolean(audit) && purge.body?.dependencies?.comments === 1 && audit?.details?.dependencyCounts?.comments === 1, 'Exact disposable Task was removed after dependency counts were captured; the audit row remains with the same summary.');
        }
      }
    }
    const officeGroups = await prisma.office.groupBy({ by: ['checkInRadiusMeters'], _count: { _all: true } });
    check('Direct MySQL office radius check', officeGroups.every(row => row.checkInRadiusMeters === 200), JSON.stringify(officeGroups.map(row => ({ meters: row.checkInRadiusMeters, count: row._count._all }))));
    evidence.finishedAt = new Date().toISOString();
    const file = path.resolve('.tmp/admin-verification-evidence.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(evidence, null, 2));
    console.log(JSON.stringify({ assertions: evidence.assertions, passed: evidence.passed, failed: evidence.failed, evidence: '.tmp/admin-verification-evidence.json' }));
  } finally {
    if (syntheticTaskId) {
      try {
        let task = await prisma.task.findUnique({ where: { id: syntheticTaskId }, select: { deletedAt: true } });
        if (task && !task.deletedAt) {
          await api('member-a', `/tasks/${syntheticTaskId}`, 'DELETE');
          task = await prisma.task.findUnique({ where: { id: syntheticTaskId }, select: { deletedAt: true } });
        }
        if (task?.deletedAt) {
          const entry = await prisma.trashEntry.findUnique({ where: { entityType_entityId: { entityType: 'Task', entityId: syntheticTaskId } }, select: { id: true } });
          if (entry) await api('admin', `/trash/${entry.id}`, 'DELETE');
        }
      } catch { /* Preserve primary test outcome; the unique synthetic prefix makes any cleanup issue diagnosable. */ }
    }
    await prisma.$disconnect();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
