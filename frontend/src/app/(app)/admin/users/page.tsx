'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';

type UserRow = {
  id: string; email: string | null; phone: string | null; displayName: string; status: 'ACTIVE' | 'INACTIVE' | 'INVITED';
  roleId: string; officeId: string | null; managerId: string | null; isFieldBased: boolean;
  role: { id: string; key: string; name: string }; office: { id: string; name: string } | null;
  manager: { id: string; displayName: string } | null;
};
type Options = { roles: Array<{ id: string; name: string }>; offices: Array<{ id: string; name: string }>; managers: Array<{ id: string; displayName: string }> };
type UserForm = { email: string; password: string; displayName: string; roleId: string; phone: string; officeId: string; managerId: string; isFieldBased: boolean };
const emptyForm: UserForm = { email: '', password: '', displayName: '', roleId: '', phone: '', officeId: '', managerId: '', isFieldBased: false };

export default function AdminUsersPage() {
  const session = useAppSession();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [options, setOptions] = useState<Options>({ roles: [], offices: [], managers: [] });
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const auth = { Authorization: `Bearer ${session.accessToken}` };
    try {
      const query = new URLSearchParams();
      if (search.trim()) query.set('q', search.trim());
      if (statusFilter) query.set('status', statusFilter);
      const [rows, selects] = await Promise.all([
        apiRequest<UserRow[]>(`/admin/users${query.size ? `?${query}` : ''}`, { headers: auth }),
        apiRequest<Options>('/admin/users/options', { headers: auth }),
      ]);
      setUsers(rows); setOptions(selects);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load Members.'); }
  }, [session, search, statusFilter]);

  useEffect(() => { void load(); }, [load]);

  function edit(user: UserRow) {
    setEditing(user.id); setError(''); setNotice('');
    setForm({ email: user.email ?? '', password: '', displayName: user.displayName, roleId: user.roleId, phone: user.phone ?? '', officeId: user.officeId ?? '', managerId: user.managerId ?? '', isFieldBased: user.isFieldBased });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!session) return;
    setBusy(true); setError(''); setNotice('');
    const payload: Record<string, string | boolean> = { email: form.email, displayName: form.displayName, roleId: form.roleId, phone: form.phone, officeId: form.officeId, managerId: form.managerId, isFieldBased: form.isFieldBased };
    if (form.password) payload.password = form.password;
    if (!editing) payload.password = form.password;
    try {
      await apiRequest<UserRow>(editing ? `/admin/users/${editing}` : '/admin/users', {
        method: editing ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify(payload),
      });
      setForm(emptyForm); setEditing(null); setNotice(editing ? 'Member details saved.' : 'Member created.'); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save Member.'); }
    finally { setBusy(false); }
  }

  async function toggleStatus(user: UserRow) {
    if (!session) return;
    setError(''); setNotice('');
    try {
      const status = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await apiRequest(`/admin/users/${user.id}/status`, { method: 'PATCH', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify({ status }) });
      setNotice(`${user.displayName} ${status === 'ACTIVE' ? 'activated' : 'deactivated'}.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update Member status.'); }
  }

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>Users &amp; permissions</h1><p className="page-subtitle">Manage Members, roles, offices and reporting lines.</p></div></header>
    {(error || notice) && <div className={`notice ${error ? 'error-notice' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    <section className="content-card user-form-card"><div className="section-heading"><div><h2>{editing ? 'Edit Member' : 'Add a Member'}</h2><p>Changes are saved to the local Grid database and recorded in System Activity.</p></div>{editing && <button className="secondary-button" type="button" onClick={() => { setEditing(null); setForm(emptyForm); }}>Cancel edit</button>}</div>
      <form className="user-form" onSubmit={(event) => void save(event)}>
        <label>Full name<input required maxLength={180} value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></label>
        <label>Email<input required type="email" maxLength={255} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>{editing ? 'New password (optional)' : 'Temporary password'}<input required={!editing} type="password" minLength={8} maxLength={200} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <label>Role<select required value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}><option value="">Select role</option>{options.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
        <label>Phone<input maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
        <label>Office<select value={form.officeId} onChange={(e) => setForm({ ...form, officeId: e.target.value })}><option value="">No office</option>{options.offices.map((office) => <option key={office.id} value={office.id}>{office.name}</option>)}</select></label>
        <label>Reporting manager<select value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}><option value="">No manager</option>{options.managers.filter((member) => member.id !== editing).map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}</select></label>
        <label className="user-field-based"><input type="checkbox" checked={form.isFieldBased} onChange={(e) => setForm({ ...form, isFieldBased: e.target.checked })} /> Field-based Member (may start a working day and record route points)</label>
        <div className="form-actions"><button disabled={busy || !options.roles.length} type="submit">{busy ? 'Saving…' : editing ? 'Save changes' : 'Create Member'}</button></div>
      </form>
    </section>
    <section className="content-card user-list-card"><div className="section-heading"><div><h2>Members</h2><p>{users.length} matching accounts</p></div></div>
      <div className="user-filters"><label>Search<input placeholder="Name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} /></label><label>Status<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="INVITED">Invited</option></select></label></div>
      <div className="table-scroll"><table className="user-table"><thead><tr><th>Member</th><th>Role</th><th>Field activity</th><th>Office</th><th>Reporting manager</th><th>Status</th><th>Actions</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><strong>{user.displayName}</strong><span>{user.email}</span></td><td>{user.role.name}</td><td>{user.isFieldBased ? 'Field-based' : 'Office-based'}</td><td>{user.office?.name ?? '—'}</td><td>{user.manager?.displayName ?? '—'}</td><td><span className={`status-pill ${user.status === 'ACTIVE' ? 'status-good' : ''}`}>{user.status.toLowerCase()}</span></td><td><div className="row-actions"><button type="button" className="text-button" onClick={() => edit(user)}>Edit</button>{user.id !== session?.user.id && <button type="button" className="text-button" onClick={() => void toggleStatus(user)}>{user.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>}</div></td></tr>)}</tbody></table></div>
      {!users.length && <p className="empty-state">No Members match these filters.</p>}
    </section>
  </div>;
}
