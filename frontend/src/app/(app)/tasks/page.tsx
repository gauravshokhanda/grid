'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type TaskRow = {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  priority: string;
  dueAt: string | null;
  createdAt: string;
  lead: { id: string; companyName: string; leadType: string } | null;
  assignments: { userId: string; user: { id: string; displayName: string } }[];
  _count: { comments: number; attachments: number };
};

type ListResponse = { data: TaskRow[]; total: number; page: number; limit: number };

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'stage-new', IN_PROGRESS: 'stage-survey', COMPLETED: 'stage-won', CANCELLED: 'stage-lost',
};
const PRIORITY_COLORS: Record<string, string> = { HIGH: 'priority-high', NORMAL: 'priority-medium', LOW: 'priority-low' };

const STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'OPEN', label: 'To-Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Done' },
  { value: 'CANCELLED', label: 'Cancelled' },
];
const PRIORITIES = [
  { value: '', label: 'All priorities' },
  { value: 'HIGH', label: 'High' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'LOW', label: 'Low' },
];

function daysUntil(dateStr: string | null): { text: string; overdue: boolean } {
  if (!dateStr) return { text: '—', overdue: false };
  const diff = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, overdue: true };
  if (diff === 0) return { text: 'Today', overdue: false };
  return { text: `In ${diff}d`, overdue: false };
}

export default function TasksPage() {
  const session = useAppSession();
  const [data, setData] = useState<ListResponse | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [queryInitialized, setQueryInitialized] = useState(false);
  const [myOnly, setMyOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialStatus = params.get('status') ?? '';
    if (STATUSES.some((item) => item.value === initialStatus)) setStatus(initialStatus);
    if (params.get('overdueOnly') === 'true') setOverdueOnly(true);
    setQueryInitialized(true);
  }, []);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      if (overdueOnly) params.set('overdueOnly', 'true');
      if (myOnly) params.set('assigneeId', session.user.id);
      const res = await apiRequest<ListResponse>(`/tasks?${params}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [session, page, search, status, priority, myOnly, overdueOnly]);

  useEffect(() => { if (queryInitialized) void load(); }, [load, queryInitialized]);

  const totalPages = data ? Math.ceil(data.total / 20) : 1;

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow">Tasks</div>
          <h1>All Tasks</h1>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Link href="/tasks/kanban" className="btn btn-secondary">Kanban</Link>
          <Link href="/tasks/calendar" className="btn btn-secondary">Calendar</Link>
          <Permission module="TASKS" action="create"><Link href="/tasks/new" className="btn btn-primary">+ New Task</Link></Permission>
        </div>
      </div>

      <div className="leads-filters">
        <input
          className="search-input" type="search" placeholder="Search tasks…"
          value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
        />
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select value={priority} onChange={e => { setPriority(e.target.value); setPage(1); }}>
          {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={myOnly} onChange={e => { setMyOnly(e.target.checked); setPage(1); }} />
          My tasks
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={overdueOnly} onChange={e => { setOverdueOnly(e.target.checked); setPage(1); }} />
          Overdue only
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
                  <th>Title</th>
                  <th>Lead</th>
                  <th>Priority</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Assignees</th>
                  <th>Comments</th>
                </tr>
              </thead>
              <tbody>
                {data?.data.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)' }}>No tasks found.</td></tr>
                )}
                {data?.data.map(task => {
                  const due = daysUntil(task.dueAt);
                  return (
                    <tr key={task.id}>
                      <td>
                        <Link href={`/tasks/${task.id}`} className="lead-link">
                          <strong>{task.title}</strong>
                        </Link>
                      </td>
                      <td>
                        {task.lead
                          ? <Link href={`/leads/${task.lead.leadType?.toLowerCase?.() ?? 'industrial'}/${task.lead.id}`} style={{ color: 'var(--accent)' }}>{task.lead.companyName}</Link>
                          : '—'}
                      </td>
                      <td>
                        <span className={`priority-badge ${PRIORITY_COLORS[task.priority] ?? ''}`}>{task.priority}</span>
                      </td>
                      <td className={due.overdue ? 'overdue' : ''}>{due.text}</td>
                      <td>
                        <span className={`stage-badge ${STATUS_COLORS[task.status] ?? ''}`}>{task.statusLabel}</span>
                      </td>
                      <td style={{ fontSize: '0.8125rem' }}>
                        {task.assignments.map(a => a.user.displayName).join(', ') || '—'}
                      </td>
                      <td>{task._count.comments > 0 ? task._count.comments : '—'}</td>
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
