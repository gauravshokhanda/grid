const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const base = process.env.FIELD_ACTIVITY_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const fixture = JSON.parse(fs.readFileSync('.tmp/dashboard-test-fixture.json', 'utf8'));
const evidence = { baseUrl: base, startedAt: new Date().toISOString(), results: [], assertions: 0, passed: 0, failed: 0 };
const tokens = {};

function check(name, ok, detail) {
  evidence.assertions++;
  if (ok) evidence.passed++; else evidence.failed++;
  evidence.results.push({ name, status: ok ? 'Pass' : 'Fail', detail });
  if (!ok) throw new Error(`${name}: ${detail}`);
}
function haversineMeters(a, b) {
  const rad = value => value * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLng = rad(b.longitude - a.longitude);
  const term = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(Math.min(1, term)));
}
async function login(key) {
  const account = key === 'admin' ? { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD } : accounts[key];
  if (!account?.email || !account?.password) throw new Error(`Local synthetic ${key} login settings are missing.`);
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: account.email, password: account.password }) });
  const body = await response.json();
  if (!response.ok) throw new Error(`Synthetic ${key} login returned ${response.status}.`);
  tokens[key] = body.accessToken;
}
async function api(key, route, method = 'GET', payload) {
  const response = await fetch(`${base}${route}`, { method, headers: { Authorization: `Bearer ${tokens[key]}`, 'Content-Type': 'application/json' }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) });
  return { status: response.status, body: await response.json().catch(() => null) };
}
function status(name, result, expected, detail) { check(name, result.status === expected, `HTTP ${result.status}, expected ${expected}; ${detail}${result.status === expected ? '' : `; ${Array.isArray(result.body?.message) ? result.body.message.join('; ') : result.body?.message ?? ''}`}`); }

async function main() {
  // Restore only this named local synthetic Member's today row so reruns can exercise check-in/out.
  const memberFixture = accounts['member-a'];
  if (!memberFixture?.email?.endsWith('@example.test')) throw new Error('Expected the named local synthetic Member account.');
  const fixtureUser = await prisma.user.findUnique({ where: { email: memberFixture.email }, select: { id: true, isFieldBased: true } });
  if (!fixtureUser?.isFieldBased) throw new Error('Named synthetic field Member fixture is unavailable.');
  const shifted = new Date(Date.now() + 330 * 60_000);
  const workDate = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
  await prisma.attendance.updateMany({ where: { userId: fixtureUser.id, workDate }, data: { checkOutAt: null, checkOutLat: null, checkOutLng: null } });
  for (const key of ['admin','manager-a','manager-b','member-a','member-b']) await login(key);
  const current = await api('member-a', '/field-activity/session');
  status('Member current session', current, 200, 'Personal working-session lookup.');
  const started = await api('member-a', '/field-activity/session/start', 'POST', {});
  status('Start working day', started, 201, 'Creates or returns the active synthetic session.');
  const sessionId = started.body?.session?.id;
  check('Active session payload', Boolean(sessionId && started.body.active), 'Session ID and active state are present.');
  const startedAgain = await api('member-a', '/field-activity/session/start', 'POST', {});
  check('Repeated start is idempotent', startedAgain.status === 201 && startedAgain.body.session.id === sessionId && startedAgain.body.alreadyActive, 'Same active session returned.');
  status('Non-field Member start denied', await api('member-b', '/field-activity/session/start', 'POST', {}), 403, 'Field-based account flag enforced.');

  const center = { latitude: 17, longitude: 78, accuracyMeters: 8 };
  status('Office radius rejects outside point', await api('member-a', '/field-activity/attendance/check-in', 'POST', { latitude: 18, longitude: 79, accuracyMeters: 8 }), 400, 'Outside the signed 200 m office radius.');
  status('Office check-in', await api('member-a', '/field-activity/attendance/check-in', 'POST', center), 201, 'Synthetic member is within saved office radius.');
  status('Office check-out', await api('member-a', '/field-activity/attendance/check-out', 'POST', center), 201, 'Saved check-in is closed.');
  const checkoutAgain = await api('member-a', '/field-activity/attendance/check-out', 'POST', center);
  check('Repeated office checkout', checkoutAgain.status === 201 && checkoutAgain.body.alreadyCheckedOut, 'First checkout timestamp preserved.');
  const history = await api('member-a', `/field-activity/attendance/history?from=${fixture.workDateIst}&to=${fixture.workDateIst}`);
  check('Attendance history personal and date-filtered', history.status === 200 && history.body.length === 1, 'One synthetic row returned.');

  const leadId = fixture.ids['Industrial New'];
  const planned = await api('member-a', '/field-activity/planned-visits', 'POST', { leadId, scheduledAt: new Date(Date.now() + 600_000).toISOString(), notes: 'Synthetic local Field Activity API test' });
  status('Planned visit creation', planned, 201, 'Owned lead and Member scope accepted.');
  const checkIn = await api('member-a', '/field-activity/visits/check-in', 'POST', { leadId, plannedVisitId: planned.body.id, latitude: 17.0005, longitude: 78.0005, accuracyMeters: 8 });
  status('Customer site check-in in 200 m', checkIn, 201, 'Visit linked to active session.');
  const visitId = checkIn.body.visit.id;
  const duplicateCheckIn = await api('member-a', '/field-activity/visits/check-in', 'POST', { leadId, plannedVisitId: planned.body.id, latitude: 17.0005, longitude: 78.0005, accuracyMeters: 8 });
  check('Repeated site check-in', duplicateCheckIn.status === 201 && duplicateCheckIn.body.alreadyCheckedIn, 'Existing open visit returned.');
  status('Foreign Member checkout denied', await api('member-b', `/field-activity/visits/${visitId}/check-out`, 'POST', { outcome: 'TECHNICAL_AGREEMENT', nextStep: 'Unauthorized' }), 404, 'Foreign visit hidden.');

  const now = Date.now();
  const routeBeforeBatch = await api('member-a', `/field-activity/sessions/${sessionId}/route`);
  const previousPointCount = routeBeforeBatch.status === 200 ? routeBeforeBatch.body.points.length : 0;
  const nextSequenceNo = routeBeforeBatch.status === 200 ? Math.max(-1, ...routeBeforeBatch.body.points.map(point => point.sequenceNo ?? -1)) + 1 : 0;
  const earlier = new Date(Math.max(now - 60_000, new Date(started.body.session.startedAt).getTime() + 1));
  const batch = { sessionId, points: [
    { clientEventId: `field-event-${now}-b`, sequenceNo: nextSequenceNo + 1, capturedAt: new Date(now).toISOString(), latitude: 17.0006, longitude: 78.0006, accuracy: 8, altitude: 512, speed: 0, heading: 90 },
    { clientEventId: `field-event-${now}-a`, sequenceNo: nextSequenceNo, capturedAt: earlier.toISOString(), latitude: 17.0005, longitude: 78.0005, accuracy: 9 },
  ] };
  const synced = await api('member-a', '/field-activity/gps/batch', 'POST', batch);
  status('GPS batch ingestion with out-of-order delivery', synced, 201, 'Session, location and client IDs validated.');
  check('GPS batch acknowledges two inserts', synced.body.inserted === 2 && synced.body.acknowledgedEventIds.length === 2 && batch.points.every(point => synced.body.acknowledgedEventIds.includes(point.clientEventId)), `Both events persisted; inserted=${synced.body.inserted}; acknowledgements=${synced.body.acknowledgedEventIds.length}.`);
  const sequenceConflict = await api('member-a', '/field-activity/gps/batch', 'POST', { sessionId, points: [{ ...batch.points[0], clientEventId: `field-event-conflict-${now}` }] });
  check('GPS conflicting sequence is rejected', sequenceConflict.status === 409 && sequenceConflict.body?.message?.includes('sequence'), `HTTP ${sequenceConflict.status}; different event cannot reuse sequence ${batch.points[0].sequenceNo}.`);
  const duplicateBatch = await api('member-a', '/field-activity/gps/batch', 'POST', batch);
  check('GPS duplicate batch', duplicateBatch.status === 201 && duplicateBatch.body.inserted === 0 && duplicateBatch.body.duplicates === 2, 'Replay created no duplicates.');
  status('Member cannot access foreign route', await api('member-b', `/field-activity/sessions/${sessionId}/route`), 404, 'Other Member route hidden.');
  status('Other Manager route denied', await api('manager-b', `/field-activity/sessions/${sessionId}/route`), 404, 'No cross-team access.');
  status('Direct Manager route permitted', await api('manager-a', `/field-activity/sessions/${sessionId}/route`), 200, 'Direct-report route access.');
  status('Admin route permitted', await api('admin', `/field-activity/sessions/${sessionId}/route`), 200, 'Organization route access.');
  const route = await api('member-a', `/field-activity/sessions/${sessionId}/route`);
  const currentBatchIds = new Set(batch.points.map(point => point.clientEventId));
  check('Route reads persisted points and labels distance', route.status === 200 && route.body.points.length === previousPointCount + 2 && route.body.points.filter(point => currentBatchIds.has(point.syncKey)).length === 2 && route.body.distanceMeaning.includes('not road-network'), 'Both new points are present alongside any previously saved route history.');
  const overview = await api('admin', '/field-activity/admin/overview');
  status('Admin organization overview', overview, 200, 'Admin-only overview reads saved field activity.');
  const overviewDate = new Date(`${overview.body.date}T00:00:00.000Z`);
  const overviewFrom = new Date(overviewDate.getTime() - 330 * 60_000), overviewTo = new Date(overviewFrom.getTime() + 86_400_000);
  const fieldMemberIds = overview.body.members.map(item => item.member.id);
  const [dbFieldMembers, dbVisits, dbStops] = await Promise.all([
    prisma.user.count({ where: { status: 'ACTIVE', isFieldBased: true, role: { key: 'MEMBER' } } }),
    fieldMemberIds.length ? prisma.fieldVisit.count({ where: { memberId: { in: fieldMemberIds }, checkInAt: { gte: overviewFrom, lt: overviewTo }, lead: { deletedAt: null } } }) : Promise.resolve(0),
    overview.body.members.reduce(async (promise, item) => (await promise) + (item.session ? await prisma.fieldStop.count({ where: { sessionId: item.session.id, stopType: 'UNPLANNED', startedAt: { gte: overviewFrom, lt: overviewTo } } }) : 0), Promise.resolve(0)),
  ]);
  check('Admin field Member total matches MySQL', overview.body.summary.fieldMembers === dbFieldMembers && overview.body.members.length === dbFieldMembers, `API=${overview.body.summary.fieldMembers}; MySQL=${dbFieldMembers}.`);
  check('Admin visit total matches MySQL', overview.body.summary.visits === dbVisits, `API=${overview.body.summary.visits}; MySQL=${dbVisits}.`);
  check('Admin unplanned-stop total matches MySQL', overview.body.summary.unplannedStops === dbStops, `API=${overview.body.summary.unplannedStops}; MySQL=${dbStops}.`);
  let routeDistanceMatches = true, routeDistanceExpected = 0;
  for (const item of overview.body.members) {
    let distance = 0;
    if (item.session) {
      const points = await prisma.gpsPoint.findMany({ where: { sessionId: item.session.id, capturedAt: { gte: overviewFrom, lt: overviewTo } }, orderBy: [{ capturedAt: 'asc' }, { sequenceNo: 'asc' }], select: { latitude: true, longitude: true } });
      for (let i = 1; i < points.length; i++) distance += haversineMeters({ latitude: Number(points[i-1].latitude), longitude: Number(points[i-1].longitude) }, { latitude: Number(points[i].latitude), longitude: Number(points[i].longitude) });
    }
    const expectedMeters = Math.round(distance);
    routeDistanceExpected += expectedMeters;
    if ((item.route?.recordedPathDistanceMeters ?? 0) !== expectedMeters) routeDistanceMatches = false;
  }
  check('Admin recorded path KPI matches saved GPS rows', routeDistanceMatches && overview.body.summary.distanceMeters === routeDistanceExpected, `API=${overview.body.summary.distanceMeters}; independently calculated from MySQL=${routeDistanceExpected} m.`);
  check('Overview discloses map provider limitation', overview.body.map?.available === false && overview.body.map.message.includes('fabricated'), 'Only recorded coordinates are returned without a configured map provider.');
  const managerOverview = await api('manager-a', '/field-activity/admin/overview');
  status('Manager direct-team overview', managerOverview, 200, 'Manager sees the team monitor for direct reports only.');
  const managerExpected = await prisma.user.count({ where: { status: 'ACTIVE', isFieldBased: true, role: { key: 'MEMBER' }, managerId: accounts['manager-a'].id } });
  check('Manager overview excludes other teams', managerOverview.body.summary.fieldMembers === managerExpected && managerOverview.body.members.every(item => item.member.manager?.id === accounts['manager-a'].id), `API=${managerOverview.body.summary.fieldMembers}; direct active field Members=${managerExpected}.`);
  status('Member denied Admin organization overview', await api('member-a', '/field-activity/admin/overview'), 403, 'Organization overview is Admin-only.');
  status('Admin office configuration list', await api('admin', '/admin/offices'), 200, 'Admin configuration access.');
  status('Manager denied office configuration', await api('manager-a', '/admin/offices'), 403, 'Office configuration is Admin-only.');
  status('Member denied office configuration', await api('member-a', '/admin/offices'), 403, 'Office configuration is Admin-only.');
  for (const format of ['xlsx','pdf']) {
    const response = await fetch(`${base}/field-activity/admin/report.${format}`, { headers: { Authorization: `Bearer ${tokens.admin}` } });
    const bytes = Buffer.from(await response.arrayBuffer());
    const signature = format === 'xlsx' ? bytes.subarray(0,2).toString('ascii') === 'PK' : bytes.subarray(0,4).toString('ascii') === '%PDF';
    check(`Admin ${format.toUpperCase()} report signature`, response.status === 200 && signature, `HTTP ${response.status}; valid ${format.toUpperCase()} file signature.`);
    const managerDenied = await fetch(`${base}/field-activity/admin/report.${format}`, { headers: { Authorization: `Bearer ${tokens['manager-a']}` } });
    check(`Manager denied ${format.toUpperCase()} report`, managerDenied.status === 403, `HTTP ${managerDenied.status}; reports are Admin-only.`);
    const denied = await fetch(`${base}/field-activity/admin/report.${format}`, { headers: { Authorization: `Bearer ${tokens['member-b']}` } });
    check(`Member denied ${format.toUpperCase()} report`, denied.status === 403, `HTTP ${denied.status}; reports are Admin-only.`);
  }

  const checkedOut = await api('member-a', `/field-activity/visits/${visitId}/check-out`, 'POST', { outcome: 'TECHNICAL_AGREEMENT', nextStep: 'Share technical proposal', followUpAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), latitude: 17.001, longitude: 78.001, accuracyMeters: 12, notes: 'Synthetic API test' });
  status('Site checkout creates activity/follow-up', checkedOut, 201, 'Visit, lead activity and follow-up persisted.');
  const repeatVisitCheckout = await api('member-a', `/field-activity/visits/${visitId}/check-out`, 'POST', { outcome: 'TECHNICAL_AGREEMENT', nextStep: 'retry' });
  check('Repeated site checkout', repeatVisitCheckout.status === 201 && repeatVisitCheckout.body.alreadyCheckedOut, 'No duplicate follow-up.');
  const form = new FormData();
  form.append('file', new Blob([Buffer.from([0xff,0xd8,0xff,0xd9])], { type: 'image/jpeg' }), 'synthetic-field-visit.jpg');
  const upload = await fetch(`${base}/field-activity/visits/${visitId}/media`, { method: 'POST', headers: { Authorization: `Bearer ${tokens['member-a']}` }, body: form });
  const attachment = await upload.json().catch(() => null);
  check('Visit media valid upload', upload.status === 201 && attachment?.mimeType === 'image/jpeg', `HTTP ${upload.status}; supported JPEG accepted.`);
  const mediaList = await api('member-a', `/field-activity/visits/${visitId}/media`);
  check('Visit media attachment listed', mediaList.status === 200 && mediaList.body.some(item => item.id === attachment?.id), `HTTP ${mediaList.status}; uploaded attachment is listed for the visit owner.`);
  const download = await fetch(`${base}/field-activity/media/${attachment?.id}/download`, { headers: { Authorization: `Bearer ${tokens['member-a']}` } });
  const downloaded = Buffer.from(await download.arrayBuffer());
  check('Visit media authorized download', download.status === 200 && downloaded.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff])), `HTTP ${download.status}; stored bytes stream to owner.`);
  const foreignDownload = await fetch(`${base}/field-activity/media/${attachment?.id}/download`, { headers: { Authorization: `Bearer ${tokens['member-b']}` } });
  check('Foreign Member media download denied', foreignDownload.status === 404, `HTTP ${foreignDownload.status}; visit access is rechecked.`);
  const ended = await api('member-a', '/field-activity/session/end', 'POST', {});
  status('End working day', ended, 201, 'Active session ended.');
  status('Repeated working-day end', await api('member-a', '/field-activity/session/end', 'POST', {}), 404, 'No active session remains.');

  evidence.finishedAt = new Date().toISOString();
  fs.writeFileSync('.tmp/field-activity-api-evidence.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ assertions: evidence.assertions, passed: evidence.passed, failed: evidence.failed, evidenceFile: '.tmp/field-activity-api-evidence.json' }));
  for (const [key, token] of Object.entries(tokens)) await fetch(`${base}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => undefined);
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Field Activity API verification failed.'); process.exitCode = 1; }).finally(async () => prisma.$disconnect());
