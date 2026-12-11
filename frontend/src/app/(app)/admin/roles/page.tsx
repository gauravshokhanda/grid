'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type Grant = { moduleKey: string; actions: string[]; scope: string };
type Role = { id: string; name: string; description: string | null; isSystem: boolean; active: boolean; grants: Grant[]; _count?: { users: number } };
type Module = { key: string; name: string; actions: string[]; scopes: string[]; adminOnly?: boolean; adminActions?: string[] };
const empty = (): Role => ({ id: '', name: '', description: '', isSystem: false, active: true, grants: [] });
export default function RolesPage() {
  const session = useAppSession();
  const [roles, setRoles] = useState<Role[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [draft, setDraft] = useState<Role | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const headers = { Authorization: `Bearer ${session?.accessToken}` };
  async function load() {
    const result = await apiRequest<{ roles: Role[]; modules: Module[] }>('/admin/roles', { headers });
    setRoles(result.roles); setModules(result.modules);
  }
  useEffect(() => { if (session?.user.role.key === 'ADMIN') void load().catch(e => setError(e.message)); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps
  function allowed(m: Module) { return m.adminOnly ? [] : m.actions.filter(a => !m.adminActions?.includes(a)); }
  function setGrant(m: Module, actions: string[], scope?: string) {
    setDraft(d => d && ({ ...d, grants: [...d.grants.filter(g => g.moduleKey !== m.key), { moduleKey: m.key, actions, scope: scope ?? d.grants.find(g => g.moduleKey === m.key)?.scope ?? m.scopes[0] }] }));
  }
  function all(selected: boolean) {
    setDraft(d => d && ({ ...d, grants: modules.filter(m => !m.adminOnly).map(m => ({ moduleKey: m.key, actions: selected ? allowed(m) : [], scope: d.grants.find(g => g.moduleKey === m.key)?.scope ?? m.scopes[0] })) }));
  }
  async function save() {
    if (!draft) return;
    setBusy(true); setError('');
    try {
      await apiRequest(`/admin/roles${draft.id ? `/${draft.id}` : ''}`, { method: draft.id ? 'PATCH' : 'POST', headers, body: JSON.stringify({ name: draft.name, description: draft.description ?? '', active: draft.active, grants: draft.grants }) });
      await load(); setDraft(null); setNotice('Role saved. Permissions apply to the next API request.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed.'); } finally { setBusy(false); }
  }
  async function duplicate(role: Role) {
    setBusy(true); setError('');
    try {
      const copy = await apiRequest<Role>(`/admin/roles/${role.id}/duplicate`, { method: 'POST', headers, body: JSON.stringify({ name: `${role.name} copy` }) });
      await load(); setDraft(copy); setNotice('Copy created. Edit its name and permissions below.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Duplicate failed.'); } finally { setBusy(false); }
  }
  const count = draft?.grants.reduce((n, g) => n + g.actions.length, 0) ?? 0;
  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">Admin</p><h1>Roles & permissions</h1><p className="page-subtitle">Configure actions and record visibility independently.</p></div><button onClick={() => { setDraft(empty()); setError(''); setNotice(''); }} disabled={busy || !!draft}>Create role</button></header>
    {error && <p role="alert" className="error-notice">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!draft ? <section className="content-card"><table className="user-table"><thead><tr><th>Role</th><th>Description</th><th>Status</th><th>Users</th><th>Actions</th></tr></thead><tbody>{roles.map(r => <tr key={r.id}><td>{r.name}{r.isSystem && ' · System'}</td><td>{r.description || '—'}</td><td>{r.active ? 'Active' : 'Inactive'}</td><td>{r._count?.users ?? 0}</td><td>{r.isSystem ? 'Protected existing access' : <div className="row-actions"><button className="text-button" onClick={() => setDraft(structuredClone(r))}>Edit permissions</button><button className="text-button" disabled={busy} onClick={() => void duplicate(r)}>Duplicate</button></div>}</td></tr>)}</tbody></table><p><Link href="/admin/users">Assign roles to users</Link></p></section> : <>
      <section className="content-card"><div className="user-form"><label>Role name<input maxLength={120} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })}/></label><label>Description<input maxLength={500} value={draft.description ?? ''} onChange={e => setDraft({ ...draft, description: e.target.value })}/></label><label>Status<select value={String(draft.active)} onChange={e => setDraft({ ...draft, active: e.target.value === 'true' })}><option value="true">Active</option><option value="false">Inactive</option></select></label></div><p className="page-subtitle">Inactive roles cannot sign in or make authenticated requests. System roles and Admin-only controls remain protected.</p></section>
      <div className="role-toolbar"><strong>{count} permissions selected</strong><button className="secondary-button" onClick={() => all(true)}>Check All</button><button className="secondary-button" onClick={() => all(false)}>Uncheck All</button></div>
      <div className="role-permissions"><nav aria-label="Permission modules" className="role-module-nav">{modules.map(m => <a key={m.key} href={`#permission-${m.key}`}>{m.name}<small>{draft.grants.find(g => g.moduleKey === m.key)?.actions.length ?? 0}</small></a>)}</nav><div>{modules.map(m => {
        const grant = draft.grants.find(g => g.moduleKey === m.key);
        const actions = grant?.actions ?? [];
        return <section id={`permission-${m.key}`} className="content-card role-module" key={m.key}><div className="section-heading"><h2>{m.name}</h2><span>{actions.length} selected</span></div>{m.adminOnly ? <p className="page-subtitle">Admin-only configuration</p> : <><div className="role-toolbar"><button className="text-button" onClick={() => setGrant(m, allowed(m))}>Select module</button><button className="text-button" onClick={() => setGrant(m, [])}>Deselect module</button></div><div className="role-actions">{m.actions.map(a => <label key={a}><input type="checkbox" disabled={m.adminActions?.includes(a)} checked={actions.includes(a)} onChange={e => setGrant(m, e.target.checked ? [...new Set([...actions, 'view', a])] : a === 'view' ? [] : actions.filter(v => v !== a))}/>{a.replaceAll('_', ' ')}{m.adminActions?.includes(a) && ' (Admin only)'}</label>)}</div><label className="role-scope">Record visibility<select value={grant?.scope ?? m.scopes[0]} onChange={e => setGrant(m, actions, e.target.value)}>{m.scopes.map(scope => <option key={scope} value={scope}>{scope === 'TEAM' ? 'Team (self and active direct reports)' : scope === 'ALL' ? 'All records' : 'Own records'}</option>)}</select></label></>}</section>;
      })}</div></div><div className="role-toolbar"><button disabled={busy || !draft.name.trim()} onClick={() => void save()}>{busy ? 'Saving…' : 'Save permissions'}</button><button className="secondary-button" disabled={busy} onClick={() => { setDraft(null); setError(''); }}>Cancel</button></div>
    </>}
  </div>;
}
