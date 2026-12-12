'use client';

import Link from 'next/link';
import { canAction } from '@/lib/permissions';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError, apiRequest, refreshWebSession, SessionUser } from '@/lib/api';

type AppSession = { user: SessionUser; accessToken: string };
const SessionContext = createContext<AppSession | null>(null);
export function useAppSession() { return useContext(SessionContext); }

const navGroups = [
  { title: 'Workspace', links: [
    { href: '/today', label: 'Today', permission: 'TODAY' },
    { href: '/dashboard', label: 'Dashboard', permission: 'DASHBOARD' },
  ] },
  { title: 'Operations', links: [
    { href: '/leads/industrial', label: 'Industrial leads', permission: 'INDUSTRIAL_LEADS' },
    { href: '/leads/retail', label: 'Retail leads', permission: 'RETAIL_LEADS' },
    { href: '/leads/teaas', label: 'TEaaS leads', permission: 'TEAAS_LEADS' },
    { href: '/leads/follow-ups', label: 'Follow-ups', permission: 'FOLLOW_UPS' },
    { href: '/tasks', label: 'Tasks', permission: 'TASKS' },
    { href: '/field-activity', label: 'Field activity', permission: 'FIELD_ACTIVITY' },
  ] },
  { title: 'Admin', links: [
    { href: '/admin/priority-parameters', label: 'Priority parameters', permission: 'PRIORITY_PARAMETERS', adminOnly: true },
    { href: '/admin/teaas-scoring', label: 'TEaaS scoring', permission: 'PRIORITY_PARAMETERS', adminOnly: true },
    { href: '/admin/masters', label: 'Masters', permission: 'ADMIN_MASTERS' },
    { href: '/admin/users', label: 'Users', permission: 'ADMIN_USERS' },
    { href: '/admin/roles', label: 'Roles & permissions', permission: 'ADMIN_ROLES', adminOnly: true },
    { href: '/admin/offices', label: 'Offices', permission: 'ADMIN_OFFICES' },
    { href: '/admin/reporting-timings', label: 'Reporting timings', permission: 'REPORTING_TIMINGS' },
    { href: '/admin/settings', label: 'Settings', permission: 'ADMIN_SETTINGS' },
    { href: '/admin/system-activity', label: 'System activity', permission: 'SYSTEM_ACTIVITY' },
    { href: '/trash', label: 'Trash', permission: 'TRASH' },
  ] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<AppSession | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void refreshWebSession().then(async (result) => {
      const current = await apiRequest<SessionUser>('/auth/me', { headers: { Authorization: `Bearer ${result.accessToken}` } });
      if (active) setSession({ user: current, accessToken: result.accessToken });
    }).catch((cause: unknown) => {
      if (active) { setError(cause instanceof Error ? cause.message : 'Your session has expired.'); router.replace('/login'); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!session) return;
    let active = true;
    async function refreshPermissions() {
      try {
        const user = await apiRequest<SessionUser>('/auth/me', { headers: { Authorization: `Bearer ${session!.accessToken}` } });
        if (active) setSession(old => old && JSON.stringify(old.user) !== JSON.stringify(user) ? { ...old, user } : old);
      } catch (cause) {
        if (!(cause instanceof ApiError) || cause.status !== 401) return;
        try {
          const refreshed = await refreshWebSession();
          if (active) setSession(refreshed);
        } catch (refreshError) {
          if (active && refreshError instanceof ApiError && refreshError.status === 401) {
            setSession(null); router.replace('/login');
          }
        }
      }
    }
    void refreshPermissions();
    const timer = window.setInterval(refreshPermissions, 15000);
    window.addEventListener('focus', refreshPermissions);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refreshPermissions); };
  }, [pathname, session?.accessToken, router]);

  const visibleGroups = useMemo(() => navGroups.map((group) => ({
    ...group,
    links: group.links.filter((link) => link.adminOnly ? session?.user.role.key === 'ADMIN' : (link.href === '/field-activity' ? ['ADMIN', 'MANAGER'].includes(session?.user.role.key ?? '') : canAction(session?.user, link.permission))),
  })).filter((group) => group.links.length), [session]);
  const currentLink = navGroups.flatMap((group) => group.links).find((link) => pathname === link.href || pathname.startsWith(`${link.href}/`));
  const canOpenPage = !currentLink ? false : (currentLink.href === '/field-activity' ? ['ADMIN', 'MANAGER'].includes(session?.user.role.key ?? '') : currentLink.adminOnly ? session?.user.role.key === 'ADMIN' : canAction(session?.user, currentLink.permission, pathname.endsWith('/new') ? 'create' : pathname.endsWith('/edit') ? 'edit' : 'view'));

  async function signOut() {
    if (!session) return;
    try { await apiRequest('/auth/web/logout', { method: 'POST' }); }
    finally { router.replace('/login'); }
  }

  if (loading) return <main className="app-loading">Loading your Grid workspace…</main>;
  if (!session) return <main className="app-loading" role="alert">{error || 'Redirecting to sign in…'}</main>;

  return <SessionContext.Provider value={session}>
    <div className="app-frame">
      <aside className="app-sidebar">
        <Link href="/today" className="brand-lockup" aria-label="Clear Energy Grid V2 home"><span className="brand-mark">CE</span><span><strong>Grid <i>V2</i></strong><small>CLEAR ENERGY</small></span></Link>
        <nav className="app-nav" aria-label="Main navigation">{visibleGroups.map((group) => <section className="nav-group" key={group.title}>
          <h2>{group.title}</h2>{group.links.map((link) => <Link key={link.href} href={link.href} className={`nav-item${pathname === link.href || pathname.startsWith(`${link.href}/`) ? ' active' : ''}`}>{link.label}</Link>)}
        </section>)}</nav>
        <div className="sidebar-profile"><span className="avatar">{session.user.displayName.slice(0, 1).toUpperCase()}</span><span className="profile-name">{session.user.displayName}<small>{session.user.role.name}</small></span><button className="signout" type="button" onClick={() => void signOut()}>Sign out</button></div>
      </aside>
      <main className="app-main">{canOpenPage ? children : <section className="access-denied"><h1>Access restricted</h1><p>Your role does not have access to this page.</p><Link href="/today">Return to Today</Link></section>}</main>
    </div>
  </SessionContext.Provider>;
}
