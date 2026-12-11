'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type LeadStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY' | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'ON_HOLD' | 'WON' | 'LOST';

type CylLine = {
  id: string;
  cylinderType: string;
  brand: string | null;
  quantityPerMonth: string;
  priceIncludingGst: string;
  discount: string;
  ourPrice: string | null;
  discountWeOffer: string | null;
};

type FullLead = {
  id: string;
  companyName: string;
  city: string | null;
  state: string | null;
  address: string | null;
  source: string | null;
  remarks: string | null;
  stage: LeadStage;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; displayName: string; email: string | null } | null;
  contacts: Array<{ id: string; name: string; designation: string | null; phone: string | null; email: string | null; isPrimary: boolean }>;
  retail: {
    businessType: string | null;
    vendorName: string | null;
    dealValue: string | null;
    marginAmount: string | null; // Admin-only (may be absent)
    cylinders: CylLine[];
  } | null;
  calculations: Array<{
    id: string;
    calculatedAt: string;
    score: number | null;
    priority: string | null;
    retailMarginAmount: string | null; // Admin-only
    priceBasisSnapshot: {
      dealValuePerMonth?: string;
      dealValuePerYear?: string;
      marginPerYear?: string;
      totalCylinders?: string;
    } | null;
    scoreBreakdown: { score: number; lines: Array<{ cylinderType: string; marginPerCyl: string; marginPerMonth: string }> } | null;
  }>;
  followUps: Array<{ id: string; dueAt: string; description: string | null; completedAt: string | null }>;
  stages: Array<{ id: string; fromStage: string | null; toStage: string; changedAt: string }>;
  notes: Array<{ id: string; body: string; visibility: string; createdBy: string | null; createdAt: string }>;
  activities: Array<{ id: string; kind: string; summary: string; createdAt: string }>;
};

// Stage labels for retail (Won = Supplying)
const STAGE_LABELS: Record<LeadStage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold',
  WON: 'Supplying', LOST: 'Lost',
};
const STAGE_COLORS: Record<LeadStage, string> = {
  NEW: 'stage-new', CONTACTED: 'stage-contacted', QUALIFIED: 'stage-qualified',
  SITE_SURVEY: 'stage-survey', PROPOSAL_SENT: 'stage-proposal', NEGOTIATION: 'stage-negotiation',
  ON_HOLD: 'stage-hold', WON: 'stage-won', LOST: 'stage-lost',
};
const STAGE_ORDER: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON'];
const NEXT_STAGES: Record<LeadStage, LeadStage[]> = {
  NEW: ['CONTACTED', 'ON_HOLD', 'LOST'],
  CONTACTED: ['QUALIFIED', 'ON_HOLD', 'LOST'],
  QUALIFIED: ['SITE_SURVEY', 'ON_HOLD', 'LOST'],
  SITE_SURVEY: ['PROPOSAL_SENT', 'ON_HOLD', 'LOST'],
  PROPOSAL_SENT: ['NEGOTIATION', 'ON_HOLD', 'LOST'],
  NEGOTIATION: ['WON', 'PROPOSAL_SENT', 'ON_HOLD', 'LOST'],
  ON_HOLD: ['CONTACTED', 'QUALIFIED', 'LOST'],
  WON: [],
  LOST: ['NEW'],
};

function fmt(n: string | number | null | undefined, dec = 0) {
  if (n == null) return '—';
  const v = typeof n === 'string' ? parseFloat(n) : n;
  return isNaN(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: dec });
}
function fmtDate(s: string) { return new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtTime(s: string) { return new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }

export default function RetailLeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const session = useAppSession();
  const router = useRouter();
  const [lead, setLead] = useState<FullLead | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [stageBusy, setStageBusy] = useState(false);
  const [stageNote, setStageNote] = useState('');
  const [calcBusy, setCalcBusy] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState('');

  const isAdmin = session?.user?.role?.key === 'ADMIN';

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<FullLead>(`/leads/retail/${id}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setLead(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load lead.');
    } finally {
      setLoading(false);
    }
  }, [session, id]);

  useEffect(() => { void load(); }, [load]);

  async function changeStage(stage: LeadStage) {
    if (!session || !lead) return;
    setStageBusy(true);
    try {
      const res = await apiRequest<FullLead>(`/leads/retail/${id}/stage`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ stage, note: stageNote.trim() || undefined }),
      });
      setLead(res);
      setStageNote('');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Stage change failed.');
    } finally {
      setStageBusy(false);
    }
  }

  async function runCalculation() {
    if (!session) return;
    setCalcBusy(true);
    try {
      await apiRequest(`/leads/retail/${id}/calculate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Calculation failed.');
    } finally {
      setCalcBusy(false);
    }
  }

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!session || !noteBody.trim()) return;
    setNoteBusy(true);
    setNoteError('');
    try {
      await apiRequest(`/leads/retail/${id}/notes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ body: noteBody.trim() }),
      });
      setNoteBody('');
      await load();
    } catch (e: unknown) {
      setNoteError(e instanceof Error ? e.message : 'Failed to add note.');
    } finally {
      setNoteBusy(false);
    }
  }

  async function deleteLead() {
    if (!session || !confirm('Delete this lead? This cannot be undone.')) return;
    try {
      await apiRequest(`/leads/retail/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      router.push('/leads/retail');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete lead.');
    }
  }

  if (loading) return <div className="page-content"><div className="loading-state">Loading…</div></div>;
  if (error && !lead) return <div className="page-content"><div className="error-message">{error}</div></div>;
  if (!lead) return null;

  const latestCalc = lead.calculations[0] ?? null;
  const nextStages = NEXT_STAGES[lead.stage] ?? [];

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/leads/retail">Retail Leads</Link></div>
          <h1>{lead.companyName}</h1>
          {lead.retail?.businessType && <div className="eyebrow" style={{ marginTop: '4px' }}>{lead.retail.businessType}</div>}
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <span className={`stage-badge ${STAGE_COLORS[lead.stage]}`}>{STAGE_LABELS[lead.stage]}</span>
          {isAdmin && (
            <Permission module="RETAIL_LEADS" action="delete"><button className="btn btn-danger-ghost" onClick={deleteLead}>Delete</button></Permission>
          )}
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* Stage progression */}
      <div className="content-card">
        <div className="stage-progression">
          <div className="stage-track">
            {STAGE_ORDER.map(s => {
              const idx = STAGE_ORDER.indexOf(s);
              const curIdx = STAGE_ORDER.indexOf(lead.stage);
              const cls = idx < curIdx ? 'stage-step passed' : idx === curIdx ? 'stage-step active' : 'stage-step';
              return <div key={s} className={cls}><span>{STAGE_LABELS[s]}</span></div>;
            })}
          </div>
        </div>
        {nextStages.length > 0 && (
          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="stage-note-input"
              placeholder="Optional note for stage change…"
              value={stageNote}
              onChange={e => setStageNote(e.target.value)}
              style={{ flex: 1, minWidth: '200px' }}
            />
            {nextStages.map(s => (
              <Permission module="RETAIL_LEADS" action="stage"><button key={s} className="btn btn-secondary" disabled={stageBusy} onClick={() => changeStage(s)}>
                → {STAGE_LABELS[s]}
              </button></Permission>
            ))}
          </div>
        )}
      </div>

      <div className="detail-two-col">
        {/* Left column */}
        <div>
          {/* Summary */}
          <div className="content-card">
            <div className="section-heading">Summary</div>
            <div className="calc-grid">
              <div className="calc-item">
                <span>City</span>
                <strong>{lead.city ?? '—'}{lead.state ? `, ${lead.state}` : ''}</strong>
              </div>
              <div className="calc-item">
                <span>Existing vendor</span>
                <strong>{lead.retail?.vendorName ?? '—'}</strong>
              </div>
              <div className="calc-item">
                <span>Source</span>
                <strong>{lead.source ?? '—'}</strong>
              </div>
              <div className="calc-item">
                <span>Owner</span>
                <strong>{lead.owner?.displayName ?? '—'}</strong>
              </div>
              <div className="calc-item">
                <span>Created</span>
                <strong>{fmtDate(lead.createdAt)}</strong>
              </div>
            </div>
          </div>

          {/* Cylinder lines */}
          {lead.retail?.cylinders.length ? (
            <div className="content-card">
              <div className="section-heading">Cylinder Lines</div>
              <table className="cyl-lines-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Brand</th>
                    <th>Qty/mo</th>
                    <th>Their ₹</th>
                    <th>Our ₹</th>
                    <th>Our disc ₹</th>
                  </tr>
                </thead>
                <tbody>
                  {lead.retail.cylinders.map(c => (
                    <tr key={c.id}>
                      <td>{c.cylinderType}</td>
                      <td>{c.brand ?? '—'}</td>
                      <td>{fmt(c.quantityPerMonth)}</td>
                      <td>₹{fmt(c.priceIncludingGst, 0)}</td>
                      <td>{c.ourPrice ? `₹${fmt(c.ourPrice, 0)}` : 'Admin list'}</td>
                      <td>{c.discountWeOffer ? `₹${fmt(c.discountWeOffer, 0)}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* Contacts */}
          {lead.contacts.length > 0 && (
            <div className="content-card">
              <div className="section-heading">Contacts</div>
              {lead.contacts.map(c => (
                <div key={c.id} className="contact-card">
                  <strong>{c.name}</strong>{c.isPrimary ? ' ★' : ''}
                  {c.designation && <span className="sub-text">{c.designation}</span>}
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '4px' }}>
                    {c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}
                    {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column */}
        <div>
          {/* Calculation results */}
          <div className="content-card">
            <div className="section-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Score & Deal Value</span>
              <Permission module="RETAIL_LEADS" action="calculate"><button className="btn btn-secondary btn-sm" disabled={calcBusy} onClick={runCalculation}>
                {calcBusy ? 'Calculating…' : 'Recalculate'}
              </button></Permission>
            </div>
            {latestCalc ? (
              <div className="calc-grid">
                <div className="calc-item">
                  <span>Score</span>
                  <strong style={{ fontSize: '1.5rem' }}>{latestCalc.score ?? '—'}</strong>
                </div>
                <div className="calc-item">
                  <span>Priority</span>
                  <strong>{latestCalc.priority ?? '—'}</strong>
                </div>
                <div className="calc-item">
                  <span>Deal value/month</span>
                  <strong>{latestCalc.priceBasisSnapshot?.dealValuePerMonth ? `₹${fmt(latestCalc.priceBasisSnapshot.dealValuePerMonth)}` : '—'}</strong>
                </div>
                <div className="calc-item">
                  <span>Deal value/year</span>
                  <strong>{latestCalc.priceBasisSnapshot?.dealValuePerYear ? `₹${fmt(latestCalc.priceBasisSnapshot.dealValuePerYear)}` : '—'}</strong>
                </div>
                <div className="calc-item">
                  <span>Total cyls/month</span>
                  <strong>{latestCalc.priceBasisSnapshot?.totalCylinders ? fmt(latestCalc.priceBasisSnapshot.totalCylinders) : '—'}</strong>
                </div>
                {isAdmin && (
                  <>
                    <div className="calc-item">
                      <span>Margin/month</span>
                      <strong>{latestCalc.retailMarginAmount ? `₹${fmt(latestCalc.retailMarginAmount)}` : '—'}</strong>
                    </div>
                    <div className="calc-item">
                      <span>Margin/year</span>
                      <strong>{latestCalc.priceBasisSnapshot?.marginPerYear ? `₹${fmt(latestCalc.priceBasisSnapshot.marginPerYear)}` : '—'}</strong>
                    </div>
                  </>
                )}
                <div className="calc-item">
                  <span>Calculated</span>
                  <strong>{fmtTime(latestCalc.calculatedAt)}</strong>
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--muted)', padding: '1rem 0' }}>
                No calculation yet. Add cylinder lines and configure Admin retail price list, then recalculate.
              </div>
            )}
          </div>

          {/* Follow-ups */}
          {lead.followUps.length > 0 && (
            <div className="content-card">
              <div className="section-heading">Follow-ups</div>
              {lead.followUps.map(f => (
                <div key={f.id} className={`followup-item ${f.completedAt ? 'completed' : new Date(f.dueAt) < new Date() ? 'overdue' : ''}`}>
                  <strong>{fmtDate(f.dueAt)}</strong>
                  {f.description && <span className="sub-text">{f.description}</span>}
                  {f.completedAt && <span className="badge-done">Done</span>}
                </div>
              ))}
            </div>
          )}

          {/* Notes */}
          <div className="content-card">
            <div className="section-heading">Notes</div>
            <Permission module="RETAIL_LEADS" action="note"><form onSubmit={addNote} style={{ marginBottom: '1rem' }}>
              <textarea
                rows={2}
                className="note-input"
                placeholder="Add a note…"
                value={noteBody}
                onChange={e => setNoteBody(e.target.value)}
                style={{ width: '100%', marginBottom: '0.5rem' }}
              />
              {noteError && <div className="error-message" style={{ marginBottom: '0.5rem' }}>{noteError}</div>}
              <button type="submit" className="btn btn-secondary btn-sm" disabled={noteBusy || !noteBody.trim()}>
                {noteBusy ? 'Saving…' : 'Add Note'}
              </button>
            </form></Permission>
            {lead.notes.map(n => (
              <div key={n.id} className="note-item">
                <div className="note-body">{n.body}</div>
                <div className="note-meta">{fmtTime(n.createdAt)} · {n.visibility}</div>
              </div>
            ))}
          </div>

          {/* Activity log */}
          {lead.activities.length > 0 && (
            <div className="content-card">
              <div className="section-heading">Activity</div>
              {lead.activities.map(a => (
                <div key={a.id} className="activity-item">
                  <span className="activity-kind">{a.kind}</span>
                  <span className="activity-summary">{a.summary}</span>
                  <span className="activity-time">{fmtTime(a.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {lead.remarks && (
        <div className="content-card">
          <div className="section-heading">Remarks</div>
          <p style={{ whiteSpace: 'pre-wrap' }}>{lead.remarks}</p>
        </div>
      )}
    </div>
  );
}
