'use client';

import Link from 'next/link';
import { canAction } from '@/lib/permissions';
import { Permission } from '@/components/permission';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type User = { id: string; displayName: string };

const PRIORITIES = [
  { value: 'HIGH', label: 'High' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'LOW', label: 'Low' },
];

function toDatetimeLocal(iso: string | null) {
  if (!iso) return '';
  return iso.slice(0, 16);
}

export default function EditTaskPage() {
  const { id } = useParams<{ id: string }>();
  const session = useAppSession();
  const router = useRouter();

  const [users, setUsers] = useState<User[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [dueAt, setDueAt] = useState('');
  const [leadId, setLeadId] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [originalAssigneeIds, setOriginalAssigneeIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [task, usersRes] = await Promise.all([
        apiRequest<{
          title: string; description: string | null; priority: string;
          dueAt: string | null; leadId: string | null;
          assignments: { userId: string; user: { id: string; displayName: string } }[];
        }>(`/tasks/${id}`, { headers: { Authorization: `Bearer ${session.accessToken}` } }),
        canAction(session.user, 'TASKS', 'assign') ? apiRequest<{ data: User[] }>('/auth/assignment-options?module=TASKS', {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        }) : Promise.resolve({ data: [] }),
      ]);
      setTitle(task.title);
      setDescription(task.description ?? '');
      setPriority(task.priority);
      setDueAt(toDatetimeLocal(task.dueAt));
      setLeadId(task.leadId ?? '');
      setAssigneeIds(task.assignments.map(a => a.userId));
      setOriginalAssigneeIds(task.assignments.map(a => a.userId));
      setUsers(usersRes.data ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load task.');
    } finally {
      setLoading(false);
    }
  }, [session, id]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  function toggleAssignee(userId: string) {
    setAssigneeIds(prev =>
      prev.includes(userId) ? prev.filter(x => x !== userId) : [...prev, userId]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/tasks/${id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          priority,
          dueAt: dueAt || null,
          leadId: leadId || null,
        }),
      });

      if (canAction(session.user, 'TASKS', 'assign')) {
        for (const uid of assigneeIds.filter(uid => !originalAssigneeIds.includes(uid))) {
          await apiRequest(`/tasks/${id}/assign`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.accessToken}` },
            body: JSON.stringify({ userId: uid }),
          });
        }
        for (const uid of originalAssigneeIds.filter(uid => !assigneeIds.includes(uid))) {
          await apiRequest(`/tasks/${id}/assign/${uid}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.accessToken}` } });
        }
      }

      router.push(`/tasks/${id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save task.');
      setBusy(false);
    }
  }

  if (loading) return <div className="page-content"><div className="loading-state">Loading…</div></div>;

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href={`/tasks/${id}`}>Task</Link></div>
          <h1>Edit Task</h1>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="content-card">
          <div className="section-heading">Task Details</div>
          <div className="lead-form-fields">
            <div className="field-group field-group--full">
              <label>Title *</label>
              <input required value={title} onChange={e => setTitle(e.target.value)} />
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
              <label>Lead ID</label>
              <input value={leadId} onChange={e => setLeadId(e.target.value)} placeholder="Leave blank for standalone task" />
            </div>
            <div className="field-group field-group--full">
              <label>Description</label>
              <textarea rows={3} value={description} onChange={e => setDescription(e.target.value)} />
            </div>
          </div>
        </div>

        <Permission module="TASKS" action="assign"><div className="content-card">
          <div className="section-heading">Assignees</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
            {users.map(u => (
              <label key={u.id} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.875rem' }}>
                <input type="checkbox" checked={assigneeIds.includes(u.id)} onChange={() => toggleAssignee(u.id)} />
                {u.displayName}
              </label>
            ))}
          </div>
        </div></Permission>

        <div className="form-actions">
          <Link href={`/tasks/${id}`} className="btn btn-secondary">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={busy || !title.trim()}>
            {busy ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
