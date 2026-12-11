'use client';

import Link from 'next/link';
import { canAction } from '@/lib/permissions';
import { Permission } from '@/components/permission';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type User = { id: string; displayName: string };

const PRIORITIES = [
  { value: 'HIGH', label: 'High' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'LOW', label: 'Low' },
];

export default function NewTaskPage() {
  const session = useAppSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefillLeadId = searchParams.get('leadId') ?? '';

  const [users, setUsers] = useState<User[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [dueAt, setDueAt] = useState('');
  const [leadId, setLeadId] = useState(prefillLeadId);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    if (!session || !canAction(session.user, 'TASKS', 'assign')) return;
    try {
      const res = await apiRequest<{ data: User[] }>('/auth/assignment-options?module=TASKS', {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setUsers(res.data ?? []);
      setAssigneeIds([session.user.id]);
    } catch { /* silent */ }
  }, [session]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  function toggleAssignee(userId: string) {
    setAssigneeIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    setError('');
    try {
      const task = await apiRequest<{ id: string }>('/tasks', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          dueAt: dueAt || undefined,
          leadId: leadId || undefined,
          assigneeIds: canAction(session.user, 'TASKS', 'assign') && assigneeIds.length ? assigneeIds : undefined,
        }),
      });
      router.push(`/tasks/${task.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create task.');
      setBusy(false);
    }
  }

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/tasks">Tasks</Link></div>
          <h1>New Task</h1>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="content-card">
          <div className="section-heading">Task Details</div>
          <div className="lead-form-fields">
            <div className="field-group field-group--full">
              <label>Title *</label>
              <input required value={title} onChange={e => setTitle(e.target.value)} placeholder="What needs to be done?" />
            </div>
            <div className="field-group">
              <label>Priority</label>
              <select value={priority} onChange={e => setPriority(e.target.value)}>
                {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>Due Date</label>
              <input type="datetime-local" value={dueAt} onChange={e => setDueAt(e.target.value)} />
            </div>
            <div className="field-group">
              <label>Lead ID (optional)</label>
              <input value={leadId} onChange={e => setLeadId(e.target.value)} placeholder="Leave blank for standalone task" />
            </div>
            <div className="field-group field-group--full">
              <label>Description</label>
              <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} placeholder="Additional details…" />
            </div>
          </div>
        </div>

        <Permission module="TASKS" action="assign"><div className="content-card">
          <div className="section-heading">Assignees</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            {users.map(u => (
              <label key={u.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.875rem' }}>
                <input
                  type="checkbox"
                  checked={assigneeIds.includes(u.id)}
                  onChange={() => toggleAssignee(u.id)}
                />
                {u.displayName}
              </label>
            ))}
          </div>
        </div></Permission>

        <div className="form-actions">
          <Link href="/tasks" className="btn btn-secondary">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={busy || !title.trim()}>
            {busy ? 'Creating…' : 'Create Task'}
          </button>
        </div>
      </form>
    </div>
  );
}
