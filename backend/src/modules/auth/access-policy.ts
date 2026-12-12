import { ForbiddenException } from '@nestjs/common';
import { AuthenticatedUser } from './auth.types';

export const ROLE_MODULES = [
  { key: 'TODAY', name: 'Today', actions: ['view'], scopes: ['OWN'] },
  { key: 'DASHBOARD', name: 'Dashboard', actions: ['view', 'export'], scopes: ['OWN', 'TEAM', 'ALL'] },
  ...['INDUSTRIAL', 'RETAIL', 'TEAAS'].map(type => ({ key: `${type}_LEADS`, name: `${type === 'TEAAS' ? 'TEaaS' : type[0] + type.slice(1).toLowerCase()} leads`, actions: ['view', 'create', 'edit', 'delete', 'assign', 'calculate', 'stage', 'note', 'import', 'export'], scopes: ['OWN', 'TEAM', 'ALL'] })),
  { key: 'FOLLOW_UPS', name: 'Follow-ups', actions: ['view', 'complete'], scopes: ['OWN', 'TEAM', 'ALL'] },
  { key: 'TASKS', name: 'Tasks', actions: ['view', 'create', 'edit', 'delete', 'assign', 'status', 'comment', 'reminder', 'attachment', 'download'], scopes: ['OWN', 'TEAM', 'ALL'] },
  { key: 'FIELD_ACTIVITY', name: 'Field activity', actions: ['view', 'create', 'edit', 'upload', 'download', 'sync', 'export'], scopes: ['OWN'], adminActions: ['export'] },
  { key: 'TRASH', name: 'Trash', actions: ['view', 'restore', 'permanent_delete'], scopes: ['OWN'], adminActions: ['permanent_delete'] },
  ...[['ADMIN_USERS', 'Users'], ['ADMIN_ROLES', 'Roles & permissions'], ['ADMIN_MASTERS', 'Masters'], ['ADMIN_OFFICES', 'Offices'], ['REPORTING_TIMINGS', 'Reporting timings'], ['ADMIN_SETTINGS', 'Settings'], ['PRIORITY_PARAMETERS', 'Priority parameters'], ['SYSTEM_ACTIVITY', 'System activity']].map(([key, name]) => ({ key, name, actions: key === 'SYSTEM_ACTIVITY' ? ['view', 'export'] : ['view', 'create', 'edit'], scopes: ['ALL'], adminOnly: true })),
];
export function isCustom(user: AuthenticatedUser) { return !['ADMIN', 'MANAGER', 'MEMBER'].includes(user.role.key); }
export function can(user: AuthenticatedUser, module: string, action = 'view') {
  if (user.role.key === 'ADMIN') return true;
  const definition = ROLE_MODULES.find(m => m.key === module);
  if (!definition || ('adminOnly' in definition && definition.adminOnly) || ('adminActions' in definition && definition.adminActions?.includes(action))) return false;
  if (!isCustom(user)) return true; // Existing system-role policies remain authoritative.
  const grant = user.grants?.find(g => g.moduleKey === module);
  return !!grant?.actions.includes('view') && grant.actions.includes(action);
}
export function requireAction(user: AuthenticatedUser, module: string, action = 'view') {
  if (!can(user, module, action)) throw new ForbiddenException('Your role does not permit this action.');
}
export function recordScope(user: AuthenticatedUser, module: string): 'OWN' | 'TEAM' | 'ALL' {
  if (user.role.key === 'ADMIN') return 'ALL';
  if (!isCustom(user)) return user.role.key === 'MANAGER' ? 'TEAM' : 'OWN';
  return user.grants?.find(g => g.moduleKey === module)?.scope ?? 'OWN';
}

// Route metadata, not user-controlled query parameters, determines the action.
export function routePermission(controller: string, route: string, method: string): [string, string] | null {
  if (controller === 'auth') return null;
  let module = '';
  if (controller === 'leads') {
    const first = route.split('/')[0];
    module = ({ industrial: 'INDUSTRIAL_LEADS', retail: 'RETAIL_LEADS', teaas: 'TEAAS_LEADS', 'follow-ups': 'FOLLOW_UPS' } as Record<string, string>)[first] ?? 'PRIORITY_PARAMETERS';
  } else module = ({ tasks: 'TASKS', today: 'TODAY', dashboard: 'DASHBOARD', 'field-activity': 'FIELD_ACTIVITY', trash: 'TRASH', 'admin/roles': 'ADMIN_ROLES', 'admin/users': 'ADMIN_USERS', 'admin/masters': 'ADMIN_MASTERS', 'admin/offices': 'ADMIN_OFFICES', 'admin/reporting-timings': 'REPORTING_TIMINGS', 'admin/settings': 'ADMIN_SETTINGS', 'admin/system-activity': 'SYSTEM_ACTIVITY' } as Record<string, string>)[controller] ?? 'ADMIN_SETTINGS';
  let action = method === 'GET' ? 'view' : method === 'DELETE' ? 'delete' : method === 'POST' ? 'create' : 'edit';
  if (/import/.test(route)) action = 'import';
  else if (/report\.|export/.test(route)) action = 'export';
  else if (module === 'TRASH' && method === 'DELETE') action = 'permanent_delete';
  else if (/download/.test(route)) action = 'download';
  else if (/permanent/.test(route)) action = 'permanent_delete';
  else if (method !== 'GET') {
    for (const [pattern, value] of [['assign', 'assign'], ['restore', 'restore'], ['complete', 'complete'], ['calculate', 'calculate'], ['stage', 'stage'], ['notes', 'note'], ['status', 'status'], ['comments', 'comment'], ['reminders', 'reminder'], ['attachments', 'attachment'], ['media', 'upload'], ['gps', 'sync']] as const) {
      if (route.split('/').some(part => part.includes(pattern))) { action = value; break; }
    }
    if (module === 'FIELD_ACTIVITY' && /check-out|session\/end/.test(route)) action = 'edit';
  }
  return [module, action];
}
