'use client';
import { Permission } from '@/components/permission';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type TrashRecord = {
  id: string; entityType: string; entityId: string; deletedAt: string;
  deletedByName: string; record: { label?: string; recordType?: string; status?: string; dependencies?: Record<string, number> } | null;
};
type Result = { data: TrashRecord[]; pagination: { page: number; hasMore: boolean; nextPage: number | null; total: number } };

export default function TrashPage() {
  const session = useAppSession();
  const isAdmin = session?.user.role.key === 'ADMIN';
  const [result, setResult] = useState<Result | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [deletedById, setDeletedById] = useState('');
  const [actors, setActors] = useState<{ id: string; displayName: string }[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (event?: FormEvent) => {
    event?.preventDefault();
    if (!session) return;
    setLoading(true); setError('');
    const params = new URLSearchParams({ page: String(page), limit: '50' });
    if (query.trim()) params.set('q', query.trim());
    if (type) params.set('entityType', type);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (deletedById && isAdmin) params.set('deletedById', deletedById);
    try { setResult(await apiRequest<Result>(`/trash?${params}`, { headers: { Authorization: `Bearer ${session.accessToken}` } })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load Trash.'); }
    finally { setLoading(false); }
  }, [session, page, query, type, from, to, deletedById, isAdmin]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!session || !isAdmin) return;
    void apiRequest<{ managers: { id: string; displayName: string }[] }>('/admin/users/options', { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then(options => setActors(options.managers))
      .catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load deletion user filters.'));
  }, [session, isAdmin]);

  async function restore(row: TrashRecord) {
    if (!session || !window.confirm(`Restore “${row.record?.label ?? row.entityId}”?`)) return;
    setBusyId(row.id); setError(''); setNotice('');
    try { await apiRequest(`/trash/${encodeURIComponent(row.id)}/restore`, { method: 'POST', headers: { Authorization: `Bearer ${session.accessToken}` } }); setNotice('Record restored.'); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to restore this record.'); }
    finally { setBusyId(''); }
  }
  async function permanentlyDelete(row: TrashRecord) {
    const counts = Object.entries(row.record?.dependencies ?? {}).filter(([, count]) => count > 0);
    const dependencyImpact = counts.length ? `\nRelated records: ${counts.map(([key, count]) => `${count} ${key}`).join(', ')}.` : '\nNo related records were found.';
    const retained = row.entityType === 'Lead' ? '\nLinked Tasks and Field Visits remain in history with the lead link removed.' : '';
    if (!session || !window.confirm(`Permanently delete “${row.record?.label ?? row.entityId}”? This cannot be undone.${dependencyImpact}${retained}`)) return;
    setBusyId(row.id); setError(''); setNotice('');
    try { await apiRequest(`/trash/${encodeURIComponent(row.id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.accessToken}` } }); setNotice('Record permanently deleted.'); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to permanently delete this record.'); }
    finally { setBusyId(''); }
  }

  function clear() { setQuery(''); setType(''); setFrom(''); setTo(''); setDeletedById(''); setPage(1); }

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>Trash</h1><p className="page-subtitle">Restore deleted leads and tasks. Only Admin can permanently delete records.</p></div></header>
    {error && <div className="notice error-notice" role="alert">{error}</div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    <section className="content-card"><form className="user-filters" onSubmit={event => { event.preventDefault(); if (page !== 1) setPage(1); else void load(event); }}>
      <label>Search<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Record name or ID" /></label>
      <label>Record type<select value={type} onChange={event => { setType(event.target.value); setPage(1); }}><option value="">All types</option><option value="Lead">Lead</option><option value="Task">Task</option></select></label>
      <label>Deleted from (IST)<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label><label>Deleted to (IST)<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
      {isAdmin && <label>Deleted by<select value={deletedById} onChange={event => setDeletedById(event.target.value)}><option value="">All users</option>{actors.map(actor => <option key={actor.id} value={actor.id}>{actor.displayName}</option>)}</select></label>}
      <div className="form-actions"><button type="submit" disabled={loading}>Apply filters</button><button className="secondary-button" type="button" onClick={clear}>Clear</button></div>
    </form></section>
    <section className="content-card"><div className="section-heading"><div><h2>Deleted records</h2><p>{loading ? 'Loading…' : `${result?.pagination.total ?? 0} records`}</p></div></div>
      {loading && !result && <p className="empty-state" role="status">Loading Trash…</p>}
      {!loading && !error && result?.data.length === 0 && <p className="empty-state">Trash is empty for these filters.</p>}
      {!!result?.data.length && <div className="table-scroll"><table className="user-table"><thead><tr><th>Record</th><th>Type</th><th>Status</th><th>Deleted</th><th>Deleted by</th><th>Actions</th></tr></thead><tbody>
        {result.data.map(row => <tr key={row.id}><td>{row.record?.label ?? row.entityId}<small>{row.entityId}</small></td><td>{row.record?.recordType ?? row.entityType}</td><td>{row.record?.status ?? '—'}</td><td>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(row.deletedAt))}</td><td>{row.deletedByName}</td><td><div className="form-actions"><Permission module="TRASH" action="restore"><button type="button" disabled={busyId === row.id} onClick={() => void restore(row)}>Restore</button></Permission>{isAdmin && <button type="button" className="danger-button" disabled={busyId === row.id} onClick={() => void permanentlyDelete(row)}>Delete permanently</button>}</div></td></tr>)}
      </tbody></table></div>}
      <div className="form-actions" style={{ justifyContent: 'space-between', marginTop: 14 }}><span>Page {result?.pagination.page ?? page}</span><button className="secondary-button" type="button" disabled={loading || page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button type="button" disabled={loading || !result?.pagination.hasMore} onClick={() => setPage(value => value + 1)}>Next</button></div>
    </section>
  </div>;
}
