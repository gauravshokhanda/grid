import { PermissionsGuard } from './permissions.guard';

const requirement = { pageKey: 'INDUSTRIAL_LEADS', minimumLevel: 2 };

function canActivate(roleKey: string, permissions: Array<{ pageKey: string; accessLevel: number }>) {
  const reflector = { getAllAndOverride: () => requirement };
  const guard = new PermissionsGuard(reflector as never);
  const request = { authUser: { role: { key: roleKey }, permissions } };
  const context = {
    getHandler: () => ({}), getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return guard.canActivate(context as never);
}

describe('PermissionsGuard', () => {
  it('allows Admin regardless of page mapping', () => {
    expect(canActivate('ADMIN', [])).toBe(true);
  });

  it('requires the page permission to meet the requested access level', () => {
    expect(canActivate('MEMBER', [{ pageKey: 'INDUSTRIAL_LEADS', accessLevel: 2 }])).toBe(true);
    expect(canActivate('MEMBER', [{ pageKey: 'INDUSTRIAL_LEADS', accessLevel: 1 }])).toBe(false);
    expect(canActivate('MEMBER', [{ pageKey: 'TASKS', accessLevel: 3 }])).toBe(false);
  });

  it('allows a Member with Dashboard permission and blocks a Member without it', () => {
    const dashboardRequirement = { pageKey: 'DASHBOARD', minimumLevel: 1 };
    const check = (permissions: Array<{ pageKey: string; accessLevel: number }>) => {
      const reflector = { getAllAndOverride: () => dashboardRequirement };
      const guard = new PermissionsGuard(reflector as never);
      const context = {
        getHandler: () => ({}), getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ authUser: { role: { key: 'MEMBER' }, permissions } }) }),
      };
      return guard.canActivate(context as never);
    };

    expect(check([{ pageKey: 'DASHBOARD', accessLevel: 1 }])).toBe(true);
    expect(check([])).toBe(false);
    expect(check([{ pageKey: 'DASHBOARD', accessLevel: 0 }])).toBe(false);
  });
});
