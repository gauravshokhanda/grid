'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';

type TodayData = {
  openTasks: number; overdueTasks: number; followUpsDue: number; checkedIn: boolean;
  upcomingTasks: Array<{ id: string; title: string; dueAt: string | null; priority: string; status: string; lead: { id: string; companyName: string } | null }>;
};

export default function TodayPage() {
  const session = useAppSession();
  const [data, setData] = useState<TodayData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!session) return;
    void apiRequest<TodayData>('/today', { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load your day.'));
  }, [session]);

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">CLEAR ENERGY · GRID V2</p><h1>Today</h1><p className="page-subtitle">Your tasks and follow-ups for the day.</p></div><span className={`status-pill ${data?.checkedIn ? 'status-good' : ''}`}>{data?.checkedIn ? 'Checked in' : 'Not checked in'}</span></header>
    {error && <div className="notice error-notice" role="alert">{error}</div>}
    {!data && !error ? <p className="loading-copy">Loading today’s activity…</p> : data && <>
      <section className="stat-grid" aria-label="Today's work summary">
        <article className="stat-card"><span>Open tasks</span><strong>{data.openTasks}</strong></article>
        <article className="stat-card"><span>Overdue tasks</span><strong>{data.overdueTasks}</strong></article>
        <article className="stat-card"><span>Follow-ups due</span><strong>{data.followUpsDue}</strong></article>
      </section>
      <section className="content-card"><div className="section-heading"><div><h2>Upcoming tasks</h2><p>Assigned to you and ordered by due time.</p></div><Link href="/tasks">View tasks</Link></div>
        {data.upcomingTasks.length ? <div className="task-list">{data.upcomingTasks.map((task) => <article className="task-row" key={task.id}><div><strong>{task.title}</strong><span>{task.lead?.companyName ?? 'No linked lead'}</span></div><time>{task.dueAt ? new Date(task.dueAt).toLocaleString() : 'No due date'}</time><span className="status-pill">{task.status.replace('_', ' ').toLowerCase()}</span></article>)}</div> : <p className="empty-state">No upcoming assigned tasks. New tasks assigned to you will appear here.</p>}
      </section>
    </>}
  </div>;
}
