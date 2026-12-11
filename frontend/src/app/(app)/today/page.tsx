'use client';
import { Permission } from '@/components/permission';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';
import styles from './today.module.css';

type LeadLink = { id: string; companyName: string; leadType: string } | null;
type TaskItem = { id: string; title: string; dueAt: string | null; priority: string; status: string; lead: LeadLink };
type FollowUpItem = { id: string; dueAt: string; description: string | null; lead: LeadLink; task: { id: string; title: string } | null };
type TodayData = {
  date: string; timezone: string;
  summary: { openTasks: number; overdueTasks: number; tasksDueToday: number; overdueFollowUps: number; followUpsDueToday: number; siteVisits: number };
  attendance: { available: boolean; checkedIn: boolean; status: string | null; checkInAt: string | null; checkOutAt: string | null; officeName: string | null };
  reportingSchedule: { officeCheckIn: string | null; reportDue: string | null; workStart: string | null; workEnd: string | null; graceMinutes: number; activeDaysMask: number; timezone: string } | null;
  tasks: TaskItem[]; followUps: FollowUpItem[];
  reminders: { id: string; remindAt: string; channel: string; sentAt: string | null; task: { id: string; title: string } }[];
  visits: { id: string; checkInAt: string; checkOutAt: string | null; outcome: string | null; nextStep: string | null; lead: LeadLink }[];
  timeline: { id: string; type: string; at: string; title: string; taskId?: string | null; leadId?: string | null; leadType?: string | null; status?: string; completedAt?: string | null }[];
  fieldActivity: { available: boolean; activeSession: { id: string; startedAt: string; status: string } | null; message: string };
};

const LEAD_TYPE_PATH: Record<string, string> = { INDUSTRIAL: 'industrial', RETAIL: 'retail', TEAAS: 'teaas' };
const formatTime = (value: string | null) => value ? new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—';
const formatDateTime = (value: string) => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const formatDate = (value: string) => new Date(`${value}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const leadHref = (lead: LeadLink) => lead ? `/leads/${LEAD_TYPE_PATH[lead.leadType] ?? 'industrial'}/${lead.id}` : null;

export default function TodayPage() {
  const session = useAppSession();
  const [data, setData] = useState<TodayData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      setData(await apiRequest<TodayData>('/today', { headers: { Authorization: `Bearer ${session.accessToken}` } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load your day.');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  async function completeTask(task: TaskItem) {
    if (!session) return;
    setBusyId(task.id); setError('');
    try {
      await apiRequest(`/tasks/${task.id}/status`, { method: 'POST', headers: { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'COMPLETED' }) });
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to complete this task.'); }
    finally { setBusyId(''); }
  }

  async function completeFollowUp(item: FollowUpItem) {
    if (!session) return;
    setBusyId(item.id); setError('');
    try {
      await apiRequest(`/leads/follow-ups/${item.id}/complete`, { method: 'POST', headers: { Authorization: `Bearer ${session.accessToken}` } });
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to complete this follow-up.'); }
    finally { setBusyId(''); }
  }

  const date = data?.date ? formatDate(data.date) : '';
  const dueTasks = data?.tasks ?? [];
  const leadUrl = (id?: string | null, type?: string | null) => id ? `/leads/${LEAD_TYPE_PATH[type ?? ''] ?? 'industrial'}/${id}` : null;

  return <div className={`page-content ${styles.today}`}>
    <header className="page-header">
      <div><p className="eyebrow">CLEAR ENERGY · GRID V2</p><h1>Today</h1><p className="page-subtitle">{date || 'Your personal day'}</p></div>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <span className={`status-pill ${data?.attendance.checkedIn ? 'status-good' : ''}`}>
          {data?.attendance.checkedIn ? `Checked in ${formatTime(data.attendance.checkInAt)}` : 'Not checked in'}
        </span>
        <button className="btn btn-secondary" onClick={() => void load()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
    </header>

    {error && <div className="notice error-notice" role="alert">{error}<button className="btn btn-secondary" onClick={() => void load()} style={{ marginLeft: '0.75rem' }}>Retry</button></div>}
    {loading && !data ? <p className="loading-copy" role="status">Loading today&rsquo;s activity…</p> : null}
    {!loading && !data && !error ? <div className="content-card"><p className="empty-state">Today could not be loaded.</p><button className="btn btn-primary" onClick={() => void load()}>Try again</button></div> : null}

    {data && <>
      <section className="stat-grid" aria-label="Your day summary">
        <article className="stat-card"><span>Open tasks</span><strong>{data.summary.openTasks}</strong><Link href="/tasks" className="today-card-link">View tasks</Link></article>
        <article className="stat-card"><span>Overdue tasks</span><strong style={{ color: data.summary.overdueTasks ? 'var(--danger)' : 'inherit' }}>{data.summary.overdueTasks}</strong><Link href="/tasks?overdueOnly=true" className="today-card-link">Review</Link></article>
        <article className="stat-card"><span>Tasks due today</span><strong>{data.summary.tasksDueToday}</strong><Link href="/tasks" className="today-card-link">View</Link></article>
        <article className="stat-card"><span>Follow-ups due today</span><strong>{data.summary.followUpsDueToday}</strong><Link href="/leads/follow-ups?status=today" className="today-card-link">View</Link></article>
        <article className="stat-card"><span>Overdue follow-ups</span><strong style={{ color: data.summary.overdueFollowUps ? 'var(--danger)' : 'inherit' }}>{data.summary.overdueFollowUps}</strong><Link href="/leads/follow-ups?status=overdue" className="today-card-link">Review</Link></article>
      </section>

      <section className={`content-card ${styles.card}`}>
        <div className="section-heading"><div><h2>Your day</h2><p className="page-subtitle">Saved tasks, follow-ups, attendance and visits in Asia/Kolkata time.</p></div></div>
        {data.timeline.length === 0 ? <p className="empty-state">Nothing scheduled or recorded for today yet.</p> : <ol className="today-timeline">
          {data.timeline.map(item => <li key={item.id}>
            <time>{formatTime(item.at)}</time><span className="today-timeline-dot" aria-hidden="true" />
            <div><strong>{item.title}</strong><small>{item.type.replace('_', ' ').toLowerCase()}{item.status ? ` · ${item.status.toLowerCase().replace('_', ' ')}` : ''}</small>
              {item.taskId && <Link href={`/tasks/${item.taskId}`}>Open task</Link>}
              {item.leadId && leadUrl(item.leadId, item.leadType) && <Link href={leadUrl(item.leadId, item.leadType)!}>Open lead</Link>}
            </div>
          </li>)}
        </ol>}
      </section>

      <section className={`content-card ${styles.card}`}>
        <div className="section-heading"><div><h2>My tasks</h2><p className="page-subtitle">Overdue, due today and undated tasks assigned to you.</p></div><div style={{ display: 'flex', gap: '0.5rem' }}><Link href="/tasks" className="btn btn-secondary">All tasks</Link><Permission module="TASKS" action="create"><Link href="/tasks/new" className="btn btn-primary">+ New task</Link></Permission></div></div>
        {dueTasks.length === 0 ? <p className="empty-state">No tasks due today or overdue.</p> : <div className="task-list">
          {dueTasks.map(task => <article className="task-row today-task-row" key={task.id}>
            <div style={{ flex: 1, minWidth: 0 }}><Link href={`/tasks/${task.id}`} className={styles.taskTitle}>{task.title}</Link>
              {task.lead && leadHref(task.lead) && <Link href={leadHref(task.lead)!} className={styles.taskSubtitle}>{task.lead.companyName}</Link>}
            </div><span className="priority-badge">{task.priority.toLowerCase()}</span><time>{task.dueAt ? formatDateTime(task.dueAt) : 'No due date'}</time><span className="status-pill">{task.status.toLowerCase().replace('_', ' ')}</span>
            <Permission module="TASKS" action="status"><button className="btn btn-secondary" disabled={!!busyId || task.status === 'COMPLETED'} onClick={() => void completeTask(task)}>{busyId === task.id ? 'Saving…' : 'Mark done'}</button></Permission>
          </article>)}
        </div>}
      </section>

      <section className={`content-card ${styles.card}`}>
        <div className="section-heading"><div><h2>Lead follow-ups</h2><p className="page-subtitle">Pending follow-ups for leads you own.</p></div><Link href="/leads/follow-ups?status=pending" className="btn btn-secondary">All follow-ups</Link></div>
        {data.followUps.length === 0 ? <p className="empty-state">No overdue or due-today follow-ups.</p> : <div className="task-list">
          {data.followUps.map(item => <article className="task-row today-task-row" key={item.id}>
            <div style={{ flex: 1, minWidth: 0 }}>{leadHref(item.lead) ? <Link href={leadHref(item.lead)!} className={styles.taskTitle}>{item.lead?.companyName}</Link> : <strong>Lead unavailable</strong>}
              <small className={styles.taskSubtitle}>{item.description || 'Follow-up'} · {formatDateTime(item.dueAt)}{item.task ? ` · ${item.task.title}` : ''}</small>
            </div><Permission module="FOLLOW_UPS" action="complete"><button className="btn btn-secondary" disabled={!!busyId} onClick={() => void completeFollowUp(item)}>{busyId === item.id ? 'Saving…' : 'Mark done'}</button></Permission>
          </article>)}
        </div>}
      </section>

      <section className={`content-card ${styles.card}`}>
        <div className="section-heading"><div><h2>Reminders</h2><p className="page-subtitle">Task reminders addressed to you.</p></div></div>
        {data.reminders.length === 0 ? <p className="empty-state">No reminders due today.</p> : <div className={styles.todayRecordList}>{data.reminders.map(reminder => <div key={reminder.id}><span>{reminder.sentAt ? 'Sent' : new Date(reminder.remindAt).getTime() < Date.now() ? 'Overdue' : 'Due today'} · {formatDateTime(reminder.remindAt)} · {reminder.channel}</span><Link href={`/tasks/${reminder.task.id}`}>{reminder.task.title}</Link></div>)}</div>}
      </section>

      <div className={styles.bottomGrid}>
        <section className={`content-card ${styles.card}`}><h2>Attendance and site visits</h2>
          {data.reportingSchedule && <p>Your reporting time: {data.reportingSchedule.officeCheckIn ?? data.reportingSchedule.reportDue ?? 'Not set'} · Work hours: {data.reportingSchedule.workStart ?? '—'}–{data.reportingSchedule.workEnd ?? '—'} · {data.reportingSchedule.timezone}</p>}
          <p>{data.attendance.checkedIn ? `Checked in${data.attendance.officeName ? ` at ${data.attendance.officeName}` : ''} at ${formatTime(data.attendance.checkInAt)}${data.attendance.checkOutAt ? ` · checked out ${formatTime(data.attendance.checkOutAt)}` : ''}.` : 'No attendance check-in is recorded for today.'}</p>
          {data.visits.length === 0 ? <p className="empty-state">No saved site visits for today.</p> : <div className={styles.todayRecordList}>{data.visits.map(visit => <div key={visit.id}><span>{formatTime(visit.checkInAt)}{visit.checkOutAt ? `–${formatTime(visit.checkOutAt)}` : ''}</span>{leadHref(visit.lead) ? <Link href={leadHref(visit.lead)!}>{visit.lead?.companyName}</Link> : <span>Site visit</span>}</div>)}</div>}
          <p className={styles.unavailable}>{data.fieldActivity.activeSession ? `Working day active since ${formatTime(data.fieldActivity.activeSession.startedAt)}.` : 'No active field working day.'} {data.fieldActivity.message}</p>
        </section>
        <section className={`content-card ${styles.card}`}><h2>Quick links</h2><div className={styles.quickLinks}><Link href="/tasks">Tasks</Link><Link href="/leads/follow-ups">Lead follow-ups</Link><Link href="/dashboard">Dashboard</Link></div></section>
      </div>
    </>}
  </div>;
}
