'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type TaskEvent = {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  priority: string;
  dueAt: string;
  lead: { id: string; companyName: string } | null;
};

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'stage-new', IN_PROGRESS: 'stage-survey', COMPLETED: 'stage-won', CANCELLED: 'stage-lost',
};
const PRIORITY_COLORS: Record<string, string> = { HIGH: 'priority-high', NORMAL: 'priority-medium', LOW: 'priority-low' };

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfMonth(year: number, month: number) {
  return new Date(year, month, 1).getDay(); // 0=Sun
}

export default function CalendarPage() {
  const session = useAppSession();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [tasks, setTasks] = useState<TaskEvent[]>([]);
  const [myOnly, setMyOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const from = new Date(year, month, 1).toISOString();
      const to = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
      const params = new URLSearchParams({ from, to });
      if (myOnly) params.set('assigneeId', session.user.id);
      const res = await apiRequest<TaskEvent[]>(`/tasks/calendar?${params}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setTasks(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load calendar.');
    } finally {
      setLoading(false);
    }
  }, [session, year, month, myOnly]);

  useEffect(() => { void load(); }, [load]);

  function prevMonth() {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  }

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const monthName = new Date(year, month, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  // Group tasks by day
  const byDay: Record<number, TaskEvent[]> = {};
  for (const task of tasks) {
    const d = new Date(task.dueAt).getDate();
    if (!byDay[d]) byDay[d] = [];
    byDay[d].push(task);
  }

  // Build calendar grid (6 rows × 7 cols)
  const cells: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/tasks">Tasks</Link></div>
          <h1>Calendar</h1>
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

      <div className="content-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <button className="btn btn-secondary" onClick={prevMonth}>‹ Prev</button>
          <strong style={{ fontSize: '1.125rem' }}>{monthName}</strong>
          <button className="btn btn-secondary" onClick={nextMonth}>Next ›</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '1px', background: 'var(--border)' }}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
            <div key={d} style={{ background: 'var(--bg)', padding: '0.4rem', textAlign: 'center', fontSize: '0.75rem', fontWeight: 600, color: 'var(--muted)' }}>{d}</div>
          ))}
          {loading ? (
            <div style={{ gridColumn: '1 / -1', background: 'var(--bg)', padding: '2rem', textAlign: 'center', color: 'var(--muted)' }}>
              Loading…
            </div>
          ) : cells.map((day, i) => {
            const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
            const dayTasks = day ? (byDay[day] ?? []) : [];
            return (
              <div key={i} style={{
                background: 'var(--bg)',
                minHeight: '5.5rem',
                padding: '0.4rem',
                opacity: day ? 1 : 0.3,
              }}>
                {day && (
                  <div style={{
                    fontWeight: isToday ? 700 : 400,
                    color: isToday ? 'var(--accent)' : 'inherit',
                    fontSize: '0.8125rem',
                    marginBottom: '0.25rem',
                  }}>{day}</div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {dayTasks.slice(0, 3).map(t => (
                    <Link key={t.id} href={`/tasks/${t.id}`} style={{ textDecoration: 'none' }}>
                      <div style={{
                        fontSize: '0.7rem',
                        padding: '1px 4px',
                        borderRadius: '3px',
                        background: 'var(--accent)',
                        color: '#fff',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        opacity: t.status === 'COMPLETED' ? 0.5 : 1,
                      }}>
                        {t.title}
                      </div>
                    </Link>
                  ))}
                  {dayTasks.length > 3 && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>+{dayTasks.length - 3} more</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
