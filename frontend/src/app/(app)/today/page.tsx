'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';

type TaskItem = {
  id: string; title: string; dueAt: string | null; priority: string; status: string;
  lead: { id: string; companyName: string; leadType?: string } | null;
};

type FollowUpItem = {
  id: string; dueAt: string; description: string | null;
  lead: { id: string; companyName: string; leadType: string } | null;
  task: { id: string; title: string } | null;
};

type TodayData = {
  openTasks: number;
  overdueTasks: number;
  tasksDueToday: number;
  followUpsDue: number;
  checkedIn: boolean;
  checkInAt: string | null;
  upcomingTasks: TaskItem[];
  followUpsDueList: FollowUpItem[];
};

const PRIORITY_COLORS: Record<string, string> = { HIGH: 'priority-high', NORMAL: 'priority-medium', LOW: 'priority-low' };
const LEAD_TYPE_PATH: Record<string, string> = { INDUSTRIAL: 'industrial', RETAIL: 'retail', TEAAS: 'teaas' };

function formatDue(dueAt: string | null): { text: string; overdue: boolean } {
  if (!dueAt) return { text: 'No due date', overdue: false };
  const diff = Math.ceil((new Date(dueAt).getTime() - Date.now()) / 86_400_000);
  if (diff < 0) return { text: `${Math.abs(diff)}d overdue`, overdue: true };
  if (diff === 0) return { text: 'Due today', overdue: false };
  return {
    text: new Date(dueAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    overdue: false,
  };
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export default function TodayPage() {
  const session = useAppSession();
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState('');

  function load() {
    if (!session) return;
    void apiRequest<TodayData>('/today', { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load your day.'));
  }

  useEffect(() => { load(); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = fmtDate(new Date().toISOString());

  return (
    <div className="page-content">
      <header className="page-header">
        <div>
          <p className="eyebrow">CLEAR ENERGY &middot; GRID V2</p>
          <h1>Today</h1>
          <p className="page-subtitle">{today}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span className={`status-pill ${data?.checkedIn ? 'status-good' : ''}`}>
            {data?.checkedIn
              ? `Checked in${data.checkInAt ? ' ' + fmtTime(data.checkInAt) : ''}`
              : 'Not checked in'}
          </span>
          <button className="btn btn-secondary" onClick={load} style={{ fontSize: '0.8125rem' }}>Refresh</button>
        </div>
      </header>

      {error && <div className="notice error-notice" role="alert">{error}</div>}

      {!data && !error ? (
        <p className="loading-copy">Loading today&rsquo;s activity&hellip;</p>
      ) : data && (
        <>
          {/* Stat cards */}
          <section className="stat-grid" aria-label="Today's work summary">
            <article className="stat-card">
              <span>Open tasks</span>
              <strong>{data.openTasks}</strong>
              <Link href="/tasks?status=OPEN" style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '0.25rem' }}>View</Link>
            </article>
            <article className="stat-card">
              <span>Overdue tasks</span>
              <strong style={{ color: data.overdueTasks > 0 ? 'var(--danger)' : 'inherit' }}>{data.overdueTasks}</strong>
              {data.overdueTasks > 0 && (
                <Link href="/tasks" style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '0.25rem' }}>View</Link>
              )}
            </article>
            <article className="stat-card">
              <span>Follow-ups due</span>
              <strong style={{ color: data.followUpsDue > 0 ? 'var(--warning, #d97706)' : 'inherit' }}>{data.followUpsDue}</strong>
              {data.followUpsDue > 0 && (
                <Link href="/leads/follow-ups?status=pending" style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '0.25rem' }}>View</Link>
              )}
            </article>
          </section>

          {/* Follow-ups due today */}
          {data.followUpsDueList.length > 0 && (
            <section className="content-card">
              <div className="section-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: '1rem' }}>Follow-ups due today</h2>
                <Link href="/leads/follow-ups?status=pending" className="btn btn-secondary" style={{ fontSize: '0.8125rem' }}>All follow-ups</Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.5rem' }}>
                {data.followUpsDueList.map(fu => {
                  const leadPath = fu.lead
                    ? `/leads/${LEAD_TYPE_PATH[fu.lead.leadType] ?? 'industrial'}/${fu.lead.id}`
                    : null;
                  return (
                    <div key={fu.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {leadPath
                          ? <Link href={leadPath} style={{ fontWeight: 500, color: 'var(--accent)', textDecoration: 'none' }}>{fu.lead?.companyName}</Link>
                          : <span style={{ fontWeight: 500 }}>Unknown lead</span>}
                        {fu.description && <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{fu.description}</div>}
                      </div>
                      {fu.task && (
                        <Link href={`/tasks/${fu.task.id}`} style={{ fontSize: '0.8125rem', color: 'var(--accent)' }}>Task</Link>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Upcoming tasks */}
          <section className="content-card">
            <div className="section-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1rem' }}>Your tasks</h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem', color: 'var(--muted)' }}>Open and in-progress, ordered by due date.</p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Link href="/tasks/kanban" className="btn btn-secondary" style={{ fontSize: '0.8125rem' }}>Kanban</Link>
                <Link href="/tasks" className="btn btn-secondary" style={{ fontSize: '0.8125rem' }}>All tasks</Link>
                <Link href="/tasks/new" className="btn btn-primary" style={{ fontSize: '0.8125rem' }}>+ New</Link>
              </div>
            </div>

            {data.upcomingTasks.length === 0 ? (
              <p className="empty-state">No open tasks assigned to you.</p>
            ) : (
              <div className="task-list">
                {data.upcomingTasks.map(task => {
                  const due = formatDue(task.dueAt);
                  const leadPath = task.lead?.leadType
                    ? `/leads/${LEAD_TYPE_PATH[task.lead.leadType] ?? 'industrial'}/${task.lead.id}`
                    : null;
                  return (
                    <article
                      className="task-row"
                      key={task.id}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0', borderBottom: '1px solid var(--border)' }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Link href={`/tasks/${task.id}`} style={{ fontWeight: 500, color: 'inherit', textDecoration: 'none', display: 'block' }}>
                          {task.title}
                        </Link>
                        {task.lead && leadPath && (
                          <Link href={leadPath} style={{ fontSize: '0.75rem', color: 'var(--accent)' }}>{task.lead.companyName}</Link>
                        )}
                      </div>
                      <span className={`priority-badge ${PRIORITY_COLORS[task.priority] ?? ''}`} style={{ fontSize: '0.7rem' }}>
                        {task.priority[0]}
                      </span>
                      <time style={{ fontSize: '0.8125rem', color: due.overdue ? 'var(--danger)' : 'var(--muted)', whiteSpace: 'nowrap' }}>
                        {due.text}
                      </time>
                      <span className="status-pill" style={{ fontSize: '0.75rem' }}>
                        {task.status.replace(/_/g, ' ').toLowerCase()}
                      </span>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Quick links */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="content-card" style={{ padding: '1rem' }}>
              <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Quick Links</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.875rem' }}>
                <Link href="/leads/follow-ups?status=pending" style={{ color: 'var(--accent)' }}>Pending follow-ups &rarr;</Link>
                <Link href="/tasks/calendar" style={{ color: 'var(--accent)' }}>Task calendar &rarr;</Link>
                <Link href="/dashboard" style={{ color: 'var(--accent)' }}>Dashboard &rarr;</Link>
                <Link href="/leads/industrial" style={{ color: 'var(--accent)' }}>Industrial leads &rarr;</Link>
                <Link href="/leads/retail" style={{ color: 'var(--accent)' }}>Retail leads &rarr;</Link>
                <Link href="/leads/teaas" style={{ color: 'var(--accent)' }}>TEaaS leads &rarr;</Link>
              </div>
            </div>
            <div className="content-card" style={{ padding: '1rem', opacity: 0.6 }}>
              <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Field Activity</div>
              <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
                Attendance, check-ins and site visits will appear here when Field Activity is active.
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
