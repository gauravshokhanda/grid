'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type TaskCard = {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  priority: string;
  dueAt: string | null;
  lead: { id: string; companyName: string } | null;
  assignments: { user: { displayName: string } }[];
};

type KanbanData = {
  OPEN: TaskCard[];
  IN_PROGRESS: TaskCard[];
  COMPLETED: TaskCard[];
};

const COLUMNS = [
  { key: 'OPEN', label: 'To-Do', color: 'stage-new' },
  { key: 'IN_PROGRESS', label: 'In Progress', color: 'stage-survey' },
  { key: 'COMPLETED', label: 'Done', color: 'stage-won' },
] as const;

const PRIORITY_COLORS: Record<string, string> = { HIGH: 'priority-high', NORMAL: 'priority-medium', LOW: 'priority-low' };

function isOverdue(dueAt: string | null) {
  return dueAt && new Date(dueAt) < new Date();
}

export default function KanbanPage() {
  const session = useAppSession();
  const [data, setData] = useState<KanbanData | null>(null);
  const [myOnly, setMyOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (myOnly) params.set('assigneeId', session.user.id);
      const res = await apiRequest<KanbanData>(`/tasks/kanban?${params}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load kanban.');
    } finally {
      setLoading(false);
    }
  }, [session, myOnly]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/tasks">Tasks</Link></div>
          <h1>Kanban Board</h1>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.875rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={myOnly} onChange={e => setMyOnly(e.target.checked)} />
            My tasks only
          </label>
          <Permission module="TASKS" action="create"><Link href="/tasks/new" className="btn btn-primary">+ New Task</Link></Permission>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <div className="loading-state">Loading…</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', alignItems: 'start' }}>
          {COLUMNS.map(col => {
            const cards = data?.[col.key] ?? [];
            return (
              <div key={col.key} className="content-card" style={{ padding: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <span className={`stage-badge ${col.color}`}>{col.label}</span>
                  <span style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>{cards.length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {cards.length === 0 && (
                    <div style={{ color: 'var(--muted)', fontSize: '0.8125rem', textAlign: 'center', padding: '1rem 0' }}>
                      No tasks
                    </div>
                  )}
                  {cards.map(task => (
                    <Link key={task.id} href={`/tasks/${task.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                      <div style={{
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.5rem',
                        padding: '0.75rem',
                        cursor: 'pointer',
                      }}>
                        <div style={{ fontWeight: 500, fontSize: '0.875rem', marginBottom: '0.4rem' }}>{task.title}</div>
                        {task.lead && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: '0.35rem' }}>
                            {task.lead.companyName}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className={`priority-badge ${PRIORITY_COLORS[task.priority] ?? ''}`} style={{ fontSize: '0.7rem' }}>
                            {task.priority[0]}
                          </span>
                          {task.dueAt && (
                            <span style={{
                              fontSize: '0.75rem',
                              color: isOverdue(task.dueAt) ? 'var(--danger)' : 'var(--muted)',
                            }}>
                              {new Date(task.dueAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                            </span>
                          )}
                          {task.assignments.length > 0 && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--muted)', marginLeft: 'auto' }}>
                              {task.assignments.map(a => a.user.displayName.split(' ')[0]).join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
