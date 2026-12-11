'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type FollowUp = {
  id: string;
  dueAt: string;
  description: string | null;
  completedAt: string | null;
  leadId: string;
  lead: {
    id: string;
    companyName: string;
    leadType: string;
    stage: string;
    owner: { displayName: string } | null;
  } | null;
  task: { id: string; title: string; status: string } | null;
};

type ListResponse = { data: FollowUp[]; total: number; page: number; limit: number };

const LEAD_TYPE_PATHS: Record<string, string> = {
  INDUSTRIAL: 'industrial', RETAIL: 'retail', TEAAS: 'teaas',
};

function daysInfo(dueAt: string, completedAt: string | null): { text: string; cls: string } {
  if (completedAt) return { text: 'Completed', cls: '' };
  const diff = Math.ceil((new Date(dueAt).getTime() - Date.now()) / 86_400_000);
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, cls: 'overdue' };
  if (diff === 0) return { text: 'Due today', cls: '' };
  return { text: `In ${diff}d`, cls: '' };
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function FollowUpsPage() {
  const session = useAppSession();
  const [data, setData] = useState<ListResponse | null>(null);
  const [status, setStatus] = useState('pending');
  const [leadType, setLeadType] = useState('');
  const [myOnly, setMyOnly] = useState(false);
  const [queryInitialized, setQueryInitialized] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialStatus = params.get('status') ?? '';
    if (['pending', 'completed', 'overdue', 'today', ''].includes(initialStatus)) setStatus(initialStatus);
    setQueryInitialized(true);
  }, []);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (status) params.set('status', status);
      if (leadType) params.set('leadType', leadType);
      if (myOnly) params.set('ownerId', session.user.id);
      const res = await apiRequest<ListResponse>(`/leads/follow-ups?${params}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load follow-ups.');
    } finally {
      setLoading(false);
    }
  }, [session, page, status, leadType, myOnly]);

  useEffect(() => { if (queryInitialized) void load(); }, [load, queryInitialized]);

  async function markComplete(id: string) {
    if (!session) return;
    try {
      await apiRequest(`/leads/follow-ups/${id}/complete`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      void load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to complete follow-up.');
    }
  }

  const totalPages = data ? Math.ceil(data.total / 20) : 1;

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow">Leads</div>
          <h1>Follow-ups</h1>
        </div>
      </div>

      <div className="leads-filters">
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="completed">Completed</option>
          <option value="today">Due today</option>
          <option value="overdue">Overdue</option>
        </select>
        <select value={leadType} onChange={e => { setLeadType(e.target.value); setPage(1); }}>
          <option value="">All types</option>
          <option value="INDUSTRIAL">Industrial</option>
          <option value="RETAIL">Retail</option>
          <option value="TEAAS">TEaaS</option>
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={myOnly} onChange={e => { setMyOnly(e.target.checked); setPage(1); }} />
          My leads only
        </label>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <div className="loading-state">Loading…</div>
      ) : (
        <>
          <div className="table-wrapper">
            <table className="leads-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Type</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Description</th>
                  <th>Task</th>
                  <th>Owner</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data?.data.length === 0 && (
                  <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)' }}>No follow-ups found.</td></tr>
                )}
                {data?.data.map(fu => {
                  const info = daysInfo(fu.dueAt, fu.completedAt);
                  const leadPath = fu.lead ? `/leads/${LEAD_TYPE_PATHS[fu.lead.leadType] ?? 'industrial'}/${fu.lead.id}` : '#';
                  return (
                    <tr key={fu.id}>
                      <td>
                        {fu.lead
                          ? <Link href={leadPath} className="lead-link"><strong>{fu.lead.companyName}</strong></Link>
                          : '—'}
                      </td>
                      <td style={{ fontSize: '0.8125rem' }}>{fu.lead?.leadType ?? '—'}</td>
                      <td className={info.cls}>
                        {fmtDate(fu.dueAt)}
                        <div style={{ fontSize: '0.75rem', color: info.cls ? 'var(--danger)' : 'var(--muted)' }}>{info.text}</div>
                      </td>
                      <td>
                        {fu.completedAt
                          ? <span className="stage-badge stage-won">Done</span>
                          : <span className="stage-badge stage-new">Pending</span>}
                      </td>
                      <td style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>{fu.description ?? '—'}</td>
                      <td>
                        {fu.task
                          ? <Link href={`/tasks/${fu.task.id}`} style={{ color: 'var(--accent)', fontSize: '0.8125rem' }}>{fu.task.title}</Link>
                          : '—'}
                      </td>
                      <td style={{ fontSize: '0.8125rem' }}>{fu.lead?.owner?.displayName ?? '—'}</td>
                      <td>
                        {!fu.completedAt && (
                          <Permission module="FOLLOW_UPS" action="complete"><button type="button" className="btn btn-secondary" style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem' }} onClick={() => markComplete(fu.id)}>
                            Mark done
                          </button></Permission>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="pagination">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Prev</button>
              <span>Page {page} of {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
