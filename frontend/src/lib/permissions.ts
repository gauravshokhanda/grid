import { SessionUser } from './api';
export function canAction(user: SessionUser | undefined, module: string, action = 'view') {
  if (!user) return false;
  if (user.role.key === 'ADMIN') return true;
  if (['ADMIN_USERS', 'ADMIN_ROLES', 'ADMIN_MASTERS', 'ADMIN_OFFICES', 'REPORTING_TIMINGS', 'ADMIN_SETTINGS', 'PRIORITY_PARAMETERS', 'SYSTEM_ACTIVITY'].includes(module)) return false;
  if (action === 'permanent_delete' || module === 'FIELD_ACTIVITY' && action === 'export') return false;
  if (['MANAGER', 'MEMBER'].includes(user.role.key)) return action !== 'view' || user.permissions.some(p => p.pageKey === module && p.accessLevel > 0);
  const grant = user.grants?.find(g => g.moduleKey === module);
  return !!grant?.actions.includes('view') && grant.actions.includes(action);
}
