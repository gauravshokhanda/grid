'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  statusLabel: string;
  priority: string;
  dueAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  lead: { id: string; companyName: string; leadType: string } | null;
  assignments: { userId: string; user: { id: string; displayName: string } }[];
  _count: { comments: number; attachments: number };
  reminders: { id: string; remindAt: string; channel: string; recurDays: number | null; sentAt: string | null }[];
  activities: { id: string; actorId: string | null; action: string; details: any; createdAt: string; actor: { displayName: string } | null }[];
  followUp: { id: string; dueAt: string; completedAt: string | null; leadId: string } | null;
};

type Comment = { id: string; body: string; createdAt: string; author: { id: string; displayName: string } | null };
type Attachment = { id: string; fileName: string; mimeType: string; sizeBytes: string; createdAt: string };

const STATUS_OPTS = [
  { value: 'OPEN', label: 'To-Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Done' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const STATUS_COLORS: Record<string, string> = {
  OPEN: 'stage-new', IN_PROGRESS: 'stage-survey', COMPLETED: 'stage-won', CANCELLED: 'stage-lost',
};
const PRIORITY_COLORS: Record<string, string> = { HIGH: 'priority-high', NORMAL: 'priority-medium', LOW: 'priority-low' };

function fmt(dateStr: string) {
  return new Date(dateStr).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const session = useAppSession();
  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadBusy, setUploadBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [t, c, a] = await Promise.all([
        apiRequest<Task>(`/tasks/${id}`, { headers: { Authorization: `Bearer ${session.accessToken}` } }),
        apiRequest<Comment[]>(`/tasks/${id}/comments`, { headers: { Authorization: `Bearer ${session.accessToken}` } }),
        apiRequest<Attachment[]>(`/tasks/${id}/attachments`, { headers: { Authorization: `Bearer ${session.accessToken}` } }),
      ]);
      setTask(t);
      setComments(c);
      setAttachments(a);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load task.');
    } finally {
      setLoading(false);
    }
  }, [session, id]);

  useEffect(() => { void load(); }, [load]);

  async function changeStatus(status: string) {
    if (!session || !task) return;
    setStatusBusy(true);
    try {
      await apiRequest(`/tasks/${id}/status`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ status }),
      });
      void load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update status.');
    } finally {
      setStatusBusy(false);
    }
  }

  async function submitComment(e: FormEvent) {
    e.preventDefault();
    if (!session || !commentText.trim()) return;
    setCommentBusy(true);
    try {
      await apiRequest(`/tasks/${id}/comments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ body: commentText.trim() }),
      });
      setCommentText('');
      void load();
    } catch { /* silent */ }
    finally { setCommentBusy(false); }
  }

  async function uploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    if (!session || !e.target.files?.[0]) return;
    setUploadBusy(true);
    try {
      const form = new FormData();
      form.append('file', e.target.files[0]);
      await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1'}/tasks/${id}/attachments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: form,
      });
      void load();
    } catch { /* silent */ }
    finally {
      setUploadBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function deleteAttachment(attId: string) {
    if (!session) return;
    await apiRequest(`/tasks/${id}/attachments/${attId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    void load();
  }

  async function downloadAttachment(attachment: Attachment) {
    if (!session) return;
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1'}/tasks/attachments/${attachment.id}/download`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      if (!response.ok) throw new Error('Attachment download is not permitted or the file is unavailable.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = url; link.download = attachment.fileName; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Download failed.'); }
  }

  if (loading) return <div className="page-content"><div className="loading-state">Loading…</div></div>;
  if (!task) return <div className="page-content"><div className="error-message">{error || 'Task not found'}</div></div>;

  const isOverdue = task.dueAt && new Date(task.dueAt) < new Date() && !['COMPLETED', 'CANCELLED'].includes(task.status);

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/tasks">Tasks</Link></div>
          <h1>{task.title}</h1>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
            <span className={`stage-badge ${STATUS_COLORS[task.status]}`}>{task.statusLabel}</span>
            <span className={`priority-badge ${PRIORITY_COLORS[task.priority]}`}>{task.priority}</span>
          </div>
        </div>
        <Permission module="TASKS" action="edit"><Link href={`/tasks/${id}/edit`} className="btn btn-secondary">Edit</Link></Permission>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.25rem', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* Description */}
          <div className="content-card">
            <div className="section-heading">Description</div>
            {task.description
              ? <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{task.description}</p>
              : <p style={{ color: 'var(--muted)', margin: 0 }}>No description.</p>}
          </div>

          {/* Linked lead */}
          {task.lead && (
            <div className="content-card">
              <div className="section-heading">Linked Lead</div>
              <Link href={`/leads/${task.lead.leadType?.toLowerCase?.() ?? 'industrial'}/${task.lead.id}`} className="lead-link">
                {task.lead.companyName}
              </Link>
              {task.followUp && (
                <div style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: 'var(--muted)' }}>
                  Follow-up due: {fmtDate(task.followUp.dueAt)}
                  {task.followUp.completedAt && ' ✓ completed'}
                </div>
              )}
            </div>
          )}

          {/* Comments */}
          <div className="content-card">
            <div className="section-heading">Comments</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
              {comments.length === 0 && <p style={{ color: 'var(--muted)', margin: 0 }}>No comments yet.</p>}
              {comments.map(c => (
                <div key={c.id} style={{ borderLeft: '3px solid var(--border)', paddingLeft: '0.75rem' }}>
                  <div style={{ fontSize: '0.8125rem', color: 'var(--muted)', marginBottom: '0.25rem' }}>
                    <strong>{c.author?.displayName ?? 'Unknown'}</strong> · {fmt(c.createdAt)}
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
                </div>
              ))}
            </div>
            <Permission module="TASKS" action="comment"><form onSubmit={submitComment} style={{ display: 'flex', gap: '0.5rem' }}>
              <textarea
                rows={2} value={commentText} onChange={e => setCommentText(e.target.value)}
                placeholder="Add a comment…" style={{ flex: 1 }}
              />
              <button type="submit" className="btn btn-primary" disabled={commentBusy || !commentText.trim()}>
                {commentBusy ? '…' : 'Post'}
              </button>
            </form></Permission>
          </div>

          {/* Attachments */}
          <div className="content-card">
            <div className="section-heading">Attachments</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem' }}>
              {attachments.length === 0 && <p style={{ color: 'var(--muted)', margin: 0 }}>No attachments.</p>}
              {attachments.map(a => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                  <span>{a.fileName} <Permission module="TASKS" action="download"><button type="button" className="text-button" onClick={() => void downloadAttachment(a)}>Download</button></Permission></span>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <span style={{ color: 'var(--muted)' }}>{Math.round(Number(a.sizeBytes) / 1024)} KB</span>
                    <Permission module="TASKS" action="attachment"><button type="button" className="btn-icon-remove" onClick={() => deleteAttachment(a.id)} title="Remove">×</button></Permission>
                  </div>
                </div>
              ))}
            </div>
            <input ref={fileRef} type="file" onChange={uploadFile} style={{ display: 'none' }} />
            <Permission module="TASKS" action="attachment"><button type="button" className="btn btn-secondary" disabled={uploadBusy} onClick={() => fileRef.current?.click()}>
              {uploadBusy ? 'Uploading…' : '+ Attach file'}
            </button></Permission>
          </div>

          {/* Activity */}
          <div className="content-card">
            <div className="section-heading">Activity</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {task.activities.length === 0 && <p style={{ color: 'var(--muted)', margin: 0 }}>No activity.</p>}
              {task.activities.map(a => (
                <div key={a.id} style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>
                  <strong>{a.actor?.displayName ?? 'System'}</strong> {a.action.replace(/_/g, ' ')} · {fmt(a.createdAt)}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Status change */}
          <div className="content-card">
            <div className="section-heading">Status</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {STATUS_OPTS.map(opt => (
                <Permission module="TASKS" action="status"><button
                  key={opt.value}
                  type="button"
                  className={`btn ${task.status === opt.value ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ width: '100%', textAlign: 'left', justifyContent: 'flex-start' }}
                  onClick={() => changeStatus(opt.value)}
                  disabled={statusBusy || task.status === opt.value}
                >
                  {opt.label}
                </button></Permission>
              ))}
            </div>
          </div>

          {/* Details */}
          <div className="content-card">
            <div className="section-heading">Details</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.875rem' }}>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '0.75rem' }}>Due</div>
                <div className={isOverdue ? 'overdue' : ''}>{task.dueAt ? fmt(task.dueAt) : '—'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '0.75rem' }}>Created</div>
                <div>{fmt(task.createdAt)}</div>
              </div>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '0.75rem' }}>Assignees</div>
                <div>{task.assignments.map(a => a.user.displayName).join(', ') || '—'}</div>
              </div>
            </div>
          </div>

          {/* Reminders */}
          {task.reminders.length > 0 && (
            <div className="content-card">
              <div className="section-heading">Reminders</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.8125rem' }}>
                {task.reminders.map(r => (
                  <div key={r.id} style={{ color: r.sentAt ? 'var(--muted)' : 'inherit' }}>
                    {r.channel} · {fmtDate(r.remindAt)}
                    {r.sentAt && ' ✓'}
                    {r.recurDays && ` (every ${r.recurDays}d)`}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
