const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve('backend/.env'), quiet: true });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const accounts = JSON.parse(fs.readFileSync('.tmp/dashboard-test-accounts.json', 'utf8')).accounts;
const account = accounts['manager-a'];
const base = process.env.AUTH_TEST_API_URL || 'http://127.0.0.1:5000/api/v1';
const evidence = [];

function check(name, ok) {
  evidence.push({ name, status: ok ? 'Pass' : 'Fail' });
  if (!ok) throw new Error(`${name} failed (status only; no credentials or tokens are logged).`);
}
function tokenFrom(response) {
  const value = response.headers.get('set-cookie')?.split(';')[0] ?? '';
  return value.startsWith('grid_v2_refresh=') ? value.slice('grid_v2_refresh='.length) : '';
}

async function main() {
  if (!account?.email.endsWith('@example.test')) throw new Error('Expected a named synthetic Manager account.');
  const login = await fetch(`${base}/auth/web/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: account.email, password: account.password }) });
  check('Web email/password login', login.status === 201);
  check('Web login returns HttpOnly refresh cookie and access token', Boolean(tokenFrom(login)) && login.headers.get('set-cookie').includes('HttpOnly') && (await login.clone().json()).accessToken);
  let refresh = tokenFrom(login);
  const rotated = await fetch(`${base}/auth/web/refresh`, { method: 'POST', headers: { Cookie: `grid_v2_refresh=${refresh}` } });
  check('Web refresh rotates session token', rotated.status === 201 && Boolean(tokenFrom(rotated)));
  const body = await rotated.json();
  refresh = tokenFrom(rotated);
  const me = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${body.accessToken}` } });
  check('Authenticated identity endpoint', me.status === 200);
  const denied = await fetch(`${base}/field-activity/admin/overview`);
  check('Protected API denies anonymous access', denied.status === 401);

  const user = await prisma.user.findUnique({ where: { email: account.email }, select: { id: true, status: true } });
  if (!user || user.status !== 'ACTIVE') throw new Error('Named synthetic account is not active; no account was changed.');
  try {
    await prisma.user.update({ where: { id: user.id }, data: { status: 'INACTIVE' } });
    const inactiveMe = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${body.accessToken}` } });
    check('Inactive account access is revoked immediately', inactiveMe.status === 401);
    const inactiveRefresh = await fetch(`${base}/auth/web/refresh`, { method: 'POST', headers: { Cookie: `grid_v2_refresh=${refresh}` } });
    check('Inactive account refresh is denied', inactiveRefresh.status === 401);
  } finally {
    await prisma.user.update({ where: { id: user.id }, data: { status: user.status } });
  }

  const logout = await fetch(`${base}/auth/web/logout`, { method: 'POST', headers: { Cookie: `grid_v2_refresh=${refresh}` } });
  check('Logout succeeds without access token and clears cookie', logout.status === 201 && /grid_v2_refresh=.*(?:Expires|Max-Age=0)/i.test(logout.headers.get('set-cookie') ?? ''));
  const replay = await fetch(`${base}/auth/web/refresh`, { method: 'POST', headers: { Cookie: `grid_v2_refresh=${refresh}` } });
  check('Revoked refresh token cannot be replayed', replay.status === 401);
  console.log(JSON.stringify({ assertions: evidence.length, passed: evidence.filter(x => x.status === 'Pass').length, failed: evidence.filter(x => x.status === 'Fail').length, evidence }));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
