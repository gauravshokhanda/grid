import { can, recordScope, routePermission } from './access-policy';
import { ownerIds, requireAssignment } from './record-policy';
import { RolesService } from '../admin/roles.service';
import { AuthService } from './auth.service';
import { ForbiddenException } from '@nestjs/common';

const actor = (actions = ['view'], scope: 'OWN' | 'TEAM' | 'ALL' = 'OWN') => ({ id: 'self', role: { key: 'CUSTOM_test', name: 'Custom' }, permissions: [], grants: [{ moduleKey: 'TASKS', actions, scope }], sessionId: 's', email: null, phone: null, displayName: 'Test' });
describe('Dynamic role policy', () => {
  it('denies missing grants and separates actions from visibility', () => {
    expect(can(actor(['view'], 'ALL'), 'TASKS', 'edit')).toBe(false);
    expect(can(actor(['view', 'edit']), 'TASKS', 'edit')).toBe(true);
    expect(can(actor(), 'RETAIL_LEADS')).toBe(false);
    expect(can(actor(['edit']), 'TASKS', 'edit')).toBe(false);
  });
  it.each(['ADMIN_USERS', 'ADMIN_ROLES', 'ADMIN_SETTINGS', 'PRIORITY_PARAMETERS'])('never delegates protected %s', moduleKey => {
    expect(can({ ...actor(), grants: [{ moduleKey, actions: ['view', 'edit'], scope: 'ALL' }] }, moduleKey)).toBe(false);
  });
  it('never delegates permanent deletion or field exports', () => {
    expect(can(actor(), 'TRASH', 'permanent_delete')).toBe(false);
    expect(can(actor(), 'FIELD_ACTIVITY', 'export')).toBe(false);
  });
  it('keeps system-role record scopes', () => {
    for (const [key, scope] of [['ADMIN', 'ALL'], ['MANAGER', 'TEAM'], ['MEMBER', 'OWN']]) expect(recordScope({ ...actor(), role: { key, name: key } }, 'TASKS')).toBe(scope);
  });
  it('resolves own, direct active team, and all scopes independently', async () => {
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([{ id: 'report' }]) } };
    expect(await ownerIds(prisma as never, actor(), 'TASKS')).toEqual(['self']);
    expect(await ownerIds(prisma as never, actor(['view'], 'TEAM'), 'TASKS')).toEqual(['self', 'report']);
    expect(prisma.user.findMany).toHaveBeenCalledWith({ where: { managerId: 'self', status: 'ACTIVE' }, select: { id: true } });
    expect(await ownerIds(prisma as never, actor(['view'], 'ALL'), 'TASKS')).toBeUndefined();
  });
  it('blocks assignment escalation', async () => {
    await expect(requireAssignment({} as never, actor(), 'TASKS', ['self'])).rejects.toBeInstanceOf(ForbiddenException);
    await expect(requireAssignment({} as never, actor(['view', 'assign']), 'TASKS', ['other'])).rejects.toBeInstanceOf(ForbiddenException);
  });
  it.each([
    ['tasks', ':id/assign', 'POST', 'TASKS', 'assign'],
    ['tasks', 'calendar', 'GET', 'TASKS', 'view'],
    ['leads', 'retail/:id/calculate', 'POST', 'RETAIL_LEADS', 'calculate'],
    ['leads', 'retail/import/preview', 'POST', 'RETAIL_LEADS', 'import'],
    ['leads', 'teaas/import/template', 'GET', 'TEAAS_LEADS', 'import'],
    ['leads', 'industrial/export', 'GET', 'INDUSTRIAL_LEADS', 'export'],
    ['field-activity', 'admin/report.xlsx', 'GET', 'FIELD_ACTIVITY', 'export'],
    ['leads', 'follow-ups/:id/complete', 'POST', 'FOLLOW_UPS', 'complete'],
  ])('maps %s/%s %s to an explicit action', (controller, route, method, module, action) => {
    expect(routePermission(controller, route, method)).toEqual([module, action]);
  });
  it('validates grants without mapping the six legacy levels', () => {
    const service = new RolesService({} as never);
    expect(() => service.validate({ name: 'Example', grants: actor().grants })).not.toThrow();
    expect(() => service.validate({ name: 'Example', grants: [{ moduleKey: 'TASKS', actions: ['edit'], scope: 'ALL' }] })).toThrow();
    expect(() => service.validate({ name: 'Example', grants: [{ moduleKey: 'ADMIN_USERS', actions: ['view'], scope: 'ALL' }] })).toThrow();
    expect(() => service.validate({ name: 'Example', grants: [actor().grants[0], actor().grants[0]] })).toThrow();
    expect(() => service.validate({ name: 'Importer', grants: [{moduleKey:'INDUSTRIAL_LEADS',actions:['view','import','export'],scope:'OWN'}] })).not.toThrow();
  });
  it('rejects non-Admin role management before database access', async () => {
    const service = new RolesService({} as never);
    await expect(service.save(actor(), { name: 'Escalation', grants: [] })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.list(actor())).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('reloads grants on the same session and rejects deactivated roles', async () => {
    const user = { ...actor(), status: 'ACTIVE', role: { key: 'CUSTOM_test', name: 'Custom', active: true, permissions: [], grants: actor().grants } };
    const row = { id: 's', userId: 'self', expiresAt: new Date(Date.now() + 60000), user };
    const prisma = { userSession: { findUnique: jest.fn().mockImplementation(() => row) } };
    const service = new AuthService(prisma as never, {} as never, {} as never);
    expect(can(await service.authenticate({ sub: 'self', sid: 's' }), 'TASKS')).toBe(true);
    user.role.grants = [];
    expect(can(await service.authenticate({ sub: 'self', sid: 's' }), 'TASKS')).toBe(false);
    user.role.active = false;
    await expect(service.authenticate({ sub: 'self', sid: 's' })).rejects.toThrow('Session is expired or revoked.');
  });
});
