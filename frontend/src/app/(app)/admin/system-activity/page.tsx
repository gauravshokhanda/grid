'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type EventRow = {
  id: string; actorId: string | null; actor: { displayName: string } | null;
  action: string; module: string; entityType: string; entityId: string | null; details: unknown; createdAt: string;
};
type Result = { data: EventRow[]; pagination: { page: number; limit: number; hasMore: boolean; nextPage: number | null } };
type ActorOption = { id: string; displayName: string };

export default function SystemActivityPage() {
  const session = useAppSession();
  const [result, setResult] = useState<Result | null>(null);
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [actorId, setActorId] = useState('');
  const [actors, setActors] = useState<ActorOption[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (event?: FormEvent) => {
    event?.preventDefault();
    if (!session) return;
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), limit: '50' });
    if (q.trim()) params.set('q', q.trim());
    if (action.trim()) params.set('action', action.trim());
    if (entityType.trim()) params.set('module', entityType.trim());
    if (actorId) params.set('actorId', actorId);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    try {
      setResult(await apiRequest<Result>(`/admin/system-activity?${params}`, { headers: { Authorization: `Bearer ${session.accessToken}` } }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load System Activity.'); }
    finally { setLoading(false); }
  }, [session, page, q, action, entityType, actorId, from, to]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!session) return;
    void apiRequest<{ managers: ActorOption[] }>('/admin/users/options', { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then(options => setActors(options.managers))
      .catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load activity user filters.'));
  }, [session]);

  function submit(event: FormEvent) { event.preventDefault(); if (page !== 1) setPage(1); else void load(); }
  function clear() { setQ(''); setAction(''); setEntityType(''); setActorId(''); setFrom(''); setTo(''); setPage(1); }

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>System Activity</h1><p className="page-subtitle">Review recorded changes and actions. Sensitive credential fields are redacted.</p></div></header>
    {error && <div className="notice error-notice" role="alert">{error}</div>}
    <section className="content-card">
      <form className="user-filters" onSubmit={submit}>
        <label>Search<input value={q} onChange={e => setQ(e.target.value)} placeholder="Action, record, or actor" /></label>
        <label>Action<input value={action} onChange={e => setAction(e.target.value)} placeholder="e.g. USER_UPDATED" /></label>
        <label>Module<select value={entityType} onChange={e => setEntityType(e.target.value)}><option value="">All modules</option>{['Leads', 'Tasks', 'Users', 'Roles & permissions', 'Offices', 'Reporting timings', 'Priority parameters', 'Price basis', 'Retail price list', 'Masters', 'Field activity'].map(module => <option key={module}>{module}</option>)}</select></label>
        <label>Acting user<select value={actorId} onChange={e => setActorId(e.target.value)}><option value="">All users</option>{actors.map(actor => <option key={actor.id} value={actor.id}>{actor.displayName}</option>)}</select></label>
        <label>From (IST)<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label>To (IST)<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        <div className="form-actions"><button type="submit" disabled={loading}>Apply filters</button><button className="secondary-button" type="button" onClick={clear}>Clear</button></div>
      </form>
    </section>
    <section className="content-card">
      <div className="section-heading"><div><h2>Activity log</h2><p>{loading ? 'Loading events…' : `${result?.data.length ?? 0} events on this page`}</p></div></div>
      {loading && !result && <p className="empty-state" role="status">Loading activity…</p>}
      {!loading && !error && result?.data.length === 0 && <p className="empty-state">No activity matches these filters.</p>}
      {!!result?.data.length && <div className="table-scroll"><table className="user-table"><thead><tr><th>Date and time</th><th>Member</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>
        {result.data.map(row => <tr key={row.id}><td>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(row.createdAt))}</td><td>{row.actor?.displayName ?? 'System'}</td><td>{row.action}</td><td>{row.module}<span>{row.entityType}{row.entityId ? ` · ${row.entityId}` : ''}</span></td><td><details><summary>View details</summary><code style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(row.details ?? {}, null, 2)}</code></details></td></tr>)}
      </tbody></table></div>}
      <div className="form-actions" style={{ justifyContent: 'space-between', marginTop: 14 }}><span>Page {result?.pagination.page ?? page}</span><button type="button" className="secondary-button" disabled={loading || page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button type="button" disabled={loading || !result?.pagination.hasMore} onClick={() => setPage(value => value + 1)}>Next</button></div>
    </section>
  </div>;
}
