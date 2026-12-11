'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type LeadStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY' | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'ON_HOLD' | 'WON' | 'LOST';

type FullLead = {
  id: string;
  companyName: string;
  city: string | null;
  state: string | null;
  address: string | null;
  gstin: string | null;
  pan: string | null;
  source: string | null;
  remarks: string | null;
  stage: LeadStage;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; displayName: string; email: string | null } | null;
  contacts: Array<{ id: string; name: string; designation: string | null; phone: string | null; email: string | null; isPrimary: boolean }>;
  industrial: {
    equipmentJson: unknown;
    plantMobility: string | null;
    dailyMin: string | null;
    dailyMax: string | null;
    dailyUnit: string | null;
    monthlyQuantity: string | null;
    workingDays: number | null;
    hoursPerDay: string | null;
    currentFuelPrice: string | null;
    fuelNotes: string | null;
    contactTitle: string | null;
    plantType: { id: string; name: string } | null;
    fuel: { id: string; name: string; unit: string; group: string } | null;
  } | null;
  calculations: Array<{
    id: string;
    calculatedAt: string;
    score: number | null;
    priority: string | null;
    savingPerMonth: string | null;
    savingPerYear: string | null;
    savingPercent: string | null;
    fuelKgPerMonth: string | null;
    co2KgPerMonth: string | null;
    scoreBreakdown: Record<string, number> | null;
  }>;
  followUps: Array<{ id: string; dueAt: string; description: string | null; completedAt: string | null }>;
  stages: Array<{ id: string; fromStage: string | null; toStage: string; changedAt: string }>;
  notes: Array<{ id: string; body: string; visibility: string; createdBy: string | null; createdAt: string }>;
  activities: Array<{ id: string; kind: string; summary: string; createdAt: string }>;
};

type Calculation = FullLead['calculations'][number];

const STAGE_ORDER: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON'];
const STAGE_LABELS: Record<LeadStage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold', WON: 'Won', LOST: 'Lost',
};
const STAGE_COLORS: Record<LeadStage, string> = {
  NEW: 'stage-new', CONTACTED: 'stage-contacted', QUALIFIED: 'stage-qualified',
  SITE_SURVEY: 'stage-survey', PROPOSAL_SENT: 'stage-proposal', NEGOTIATION: 'stage-negotiation',
  ON_HOLD: 'stage-hold', WON: 'stage-won', LOST: 'stage-lost',
};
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

function fmt(n: string | null | undefined, dec = 0) {
  if (n == null) return '—';
  const v = parseFloat(n);
  return isNaN(v) ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: dec });
}
function fmtDate(s: string) { return new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtTime(s: string) { return new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }

export default function IndustrialLeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const session = useAppSession();
  const router = useRouter();
  const [lead, setLead] = useState<FullLead | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Stage change state
  const [stageBusy, setStageBusy] = useState(false);
  const [stageNote, setStageNote] = useState('');
  const [showStagePanel, setShowStagePanel] = useState(false);
  const [targetStage, setTargetStage] = useState<LeadStage | ''>('');

  // Note state
  const [noteBody, setNoteBody] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const result = await apiRequest<FullLead>(`/leads/industrial/${id}`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      setLead(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load lead.');
    } finally {
      setLoading(false);
    }
  }, [session, id]);

  useEffect(() => { void load(); }, [load]);

  async function handleStageChange(e: FormEvent) {
    e.preventDefault();
    if (!session || !targetStage) return;
    setStageBusy(true);
    try {
      await apiRequest(`/leads/industrial/${id}/stage`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ stage: targetStage, note: stageNote.trim() || undefined }),
      });
      setStageNote(''); setTargetStage(''); setShowStagePanel(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stage change failed.');
    } finally {
      setStageBusy(false);
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!session || !noteBody.trim()) return;
    setNoteBusy(true);
    try {
      await apiRequest(`/leads/industrial/${id}/notes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ body: noteBody.trim() }),
      });
      setNoteBody('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add note.');
    } finally {
      setNoteBusy(false);
    }
  }

  async function handleCalculate() {
    if (!session) return;
    try {
      await apiRequest(`/leads/industrial/${id}/calculate`, { method: 'POST', headers: { Authorization: `Bearer ${session.accessToken}` } });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed. Ensure LPG pricing is configured and fuel is selected.');
    }
  }

  async function handleDelete() {
    if (!session || !window.confirm('Delete this lead? This action can be undone from Trash.')) return;
    try {
      await apiRequest(`/leads/industrial/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.accessToken}` } });
      router.push('/leads/industrial');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  if (loading) return <div className="page-content"><p className="loading-copy">Loading lead…</p></div>;
  if (error && !lead) return <div className="page-content"><div className="notice error-notice" role="alert">{error}<br /><Link href="/leads/industrial">← Back to leads</Link></div></div>;
  if (!lead) return null;

  const latestCalc: Calculation | null = lead.calculations[0] ?? null;
  const ind = lead.industrial;
  const equipmentLabels = Array.isArray(ind?.equipmentJson) ? ind.equipmentJson.map((item: unknown) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') {
      const saved = item as Record<string, unknown>;
      return typeof saved.name === 'string' ? saved.name : typeof saved.type === 'string' ? saved.type : 'Equipment';
    }
    return '';
  }).filter(Boolean) : [];
  const nextStages = NEXT_STAGES[lead.stage] ?? [];
  const currentStageIndex = STAGE_ORDER.indexOf(lead.stage);
  const openFollowUps = lead.followUps.filter(f => !f.completedAt);

  return (
    <div className="page-content">
      {error && <div className="notice error-notice" role="alert">{error}</div>}

      {/* Header */}
      <header className="page-header">
        <div>
          <p className="eyebrow"><Link href="/leads/industrial">Industrial Leads</Link></p>
          <h1 className="lead-company-h1">{lead.companyName}</h1>
          <div className="lead-meta-row">
            {(lead.city || lead.state) && <span>{[lead.city, lead.state].filter(Boolean).join(', ')}</span>}
            <span className={`stage-badge ${STAGE_COLORS[lead.stage]}`}>{STAGE_LABELS[lead.stage]}</span>
            {latestCalc?.priority && <span className={`priority-badge priority-${latestCalc.priority.toLowerCase()}`}>{latestCalc.priority} · {latestCalc.score}</span>}
          </div>
        </div>
        <div className="header-actions">
          <Permission module="INDUSTRIAL_LEADS" action="edit"><Link href={`/leads/industrial/${id}/edit`} className="secondary-button">Edit</Link></Permission>
          <Permission module="INDUSTRIAL_LEADS" action="calculate"><button type="button" className="secondary-button" onClick={handleCalculate}>Recalculate</button></Permission>
          <Permission module="INDUSTRIAL_LEADS" action="delete"><button type="button" className="text-button danger-button" onClick={handleDelete}>Delete</button></Permission>
        </div>
      </header>

      {/* Stage progression */}
      <div className="content-card stage-progression">
        <div className="stage-track">
          {STAGE_ORDER.map((s, i) => (
            <div key={s} className={`stage-step ${i <= currentStageIndex && lead.stage !== 'LOST' ? 'completed' : ''} ${lead.stage === s ? 'active' : ''}`}>
              <div className="stage-dot" />
              <span>{STAGE_LABELS[s]}</span>
            </div>
          ))}
        </div>
        {nextStages.length > 0 && (
          <div className="stage-actions">
            {!showStagePanel && nextStages.map(s => (
              <Permission module="INDUSTRIAL_LEADS" action="stage"><button key={s} type="button" className={`secondary-button ${s === 'LOST' ? 'danger-button' : ''}`}
                onClick={() => { setTargetStage(s); setShowStagePanel(true); }}>
                {s === 'WON' ? 'Mark Won' : s === 'LOST' ? 'Mark Lost' : `Move to ${STAGE_LABELS[s]}`}
              </button></Permission>
            ))}
            {showStagePanel && (
              <Permission module="INDUSTRIAL_LEADS" action="stage"><form onSubmit={handleStageChange} className="stage-change-form">
                <span>Moving to <strong>{targetStage ? STAGE_LABELS[targetStage] : ''}</strong></span>
                <input type="text" value={stageNote} onChange={e => setStageNote(e.target.value)} placeholder="Optional note…" />
                <button type="submit" disabled={stageBusy}>{stageBusy ? 'Moving…' : 'Confirm'}</button>
                <button type="button" className="secondary-button" onClick={() => setShowStagePanel(false)}>Cancel</button>
              </form></Permission>
            )}
          </div>
        )}
      </div>

      <div className="detail-two-col">
        {/* Left column */}
        <div className="detail-left">
          {/* Calculation results */}
          {latestCalc && (
            <div className="content-card">
              <div className="section-heading"><div><h2>Calculation results</h2><p className="page-subtitle">Last calculated {fmtTime(latestCalc.calculatedAt)}</p></div></div>
              <div className="calc-grid">
                <div className="calc-item">
                  <span>LPG / month</span>
                  <strong>{fmt(latestCalc.fuelKgPerMonth, 0)} kg</strong>
                </div>
                <div className="calc-item">
                  <span>Saving / month</span>
                  <strong>₹{fmt(latestCalc.savingPerMonth, 0)}</strong>
                </div>
                <div className="calc-item">
                  <span>Saving / year</span>
                  <strong>₹{fmt(latestCalc.savingPerYear, 0)}</strong>
                </div>
                <div className="calc-item">
                  <span>Saving %</span>
                  <strong>{latestCalc.savingPercent ? `${parseFloat(latestCalc.savingPercent).toFixed(1)}%` : '—'}</strong>
                </div>
                <div className="calc-item">
                  <span>CO₂ avoided / mo</span>
                  <strong>{fmt(latestCalc.co2KgPerMonth, 0)} kg</strong>
                </div>
                <div className="calc-item">
                  <span>Score</span>
                  <strong>{latestCalc.score ?? '—'} / 100</strong>
                </div>
              </div>
              {latestCalc.scoreBreakdown && (
                <div className="score-breakdown">
                  {Object.entries(latestCalc.scoreBreakdown).map(([k, v]) => (
                    <span key={k} className="score-factor">{k}: {v}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Industrial details */}
          <div className="content-card">
            <div className="section-heading"><div><h2>Industrial details</h2></div></div>
            <dl className="detail-list">
              <dt>Plant type</dt><dd>{ind?.plantType?.name ?? '—'}</dd>
              <dt>Main equipment</dt><dd>{equipmentLabels.length ? equipmentLabels.join(', ') : '—'}</dd>
              <dt>Mobility</dt><dd>{ind?.plantMobility ?? '—'}</dd>
              <dt>Current fuel</dt><dd>{ind?.fuel ? `${ind.fuel.name} (${ind.fuel.unit})` : '—'}</dd>
              <dt>Daily consumption</dt>
              <dd>{ind?.dailyMin ? `${fmt(ind.dailyMin, 2)}${ind.dailyMax ? ` – ${fmt(ind.dailyMax, 2)}` : ''} ${ind.dailyUnit ?? ''}` : '—'}</dd>
              <dt>Monthly qty</dt><dd>{ind?.monthlyQuantity ? `${fmt(ind.monthlyQuantity, 2)} ${ind.dailyUnit ?? ''}` : '—'}</dd>
              <dt>Working days</dt><dd>{ind?.workingDays ?? '—'}</dd>
              <dt>Hours/day</dt><dd>{ind?.hoursPerDay ?? '—'}</dd>
              <dt>Current fuel price</dt><dd>{ind?.currentFuelPrice ? `₹${fmt(ind.currentFuelPrice, 2)}/${ind.dailyUnit ?? 'unit'}` : 'Using benchmark'}</dd>
              {ind?.fuelNotes && <><dt>Fuel notes</dt><dd>{ind.fuelNotes}</dd></>}
            </dl>
          </div>

          {/* Company info */}
          <div className="content-card">
            <div className="section-heading"><div><h2>Company info</h2></div></div>
            <dl className="detail-list">
              {lead.gstin && <><dt>GSTIN</dt><dd>{lead.gstin}</dd></>}
              {lead.pan && <><dt>PAN</dt><dd>{lead.pan}</dd></>}
              {lead.address && <><dt>Address</dt><dd>{lead.address}</dd></>}
              {lead.source && <><dt>Source</dt><dd>{lead.source}</dd></>}
              <dt>Owner</dt><dd>{lead.owner?.displayName ?? '—'}</dd>
              <dt>Created</dt><dd>{fmtDate(lead.createdAt)}</dd>
            </dl>
          </div>
        </div>

        {/* Right column */}
        <div className="detail-right">
          {/* Contacts */}
          <div className="content-card">
            <div className="section-heading"><div><h2>Contacts</h2></div></div>
            {lead.contacts.length === 0 && <p className="empty-state">No contacts added.</p>}
            {lead.contacts.map(c => (
              <div key={c.id} className="contact-card">
                <strong>{c.name}{c.isPrimary && <span className="primary-badge">Primary</span>}</strong>
                {c.designation && <span>{c.designation}</span>}
                {c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}
                {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
              </div>
            ))}
          </div>

          {/* Follow-ups */}
          {openFollowUps.length > 0 && (
            <div className="content-card">
              <div className="section-heading"><div><h2>Open follow-ups</h2></div></div>
              {openFollowUps.map(f => (
                <div key={f.id} className={`followup-row ${new Date(f.dueAt) < new Date() ? 'overdue-cell' : ''}`}>
                  <strong>{fmtDate(f.dueAt)}</strong>
                  {f.description && <span>{f.description}</span>}
                </div>
              ))}
            </div>
          )}

          {/* Add note */}
          <div className="content-card">
            <div className="section-heading"><div><h2>Add note</h2></div></div>
            <Permission module="INDUSTRIAL_LEADS" action="note"><form onSubmit={handleAddNote} className="note-form">
              <textarea value={noteBody} onChange={e => setNoteBody(e.target.value)} rows={3} placeholder="Write a note…" />
              <button type="submit" disabled={noteBusy || !noteBody.trim()}>{noteBusy ? 'Saving…' : 'Add note'}</button>
            </form></Permission>
          </div>

          {/* Notes */}
          {lead.notes.length > 0 && (
            <div className="content-card">
              <div className="section-heading"><div><h2>Notes</h2></div></div>
              {lead.notes.map(n => (
                <div key={n.id} className="note-row">
                  <p>{n.body}</p>
                  <time>{fmtTime(n.createdAt)}</time>
                </div>
              ))}
            </div>
          )}

          {/* Activity */}
          <div className="content-card">
            <div className="section-heading"><div><h2>Activity</h2></div></div>
            {lead.activities.length === 0 && <p className="empty-state">No activity yet.</p>}
            <div className="activity-timeline">
              {lead.activities.map(a => (
                <div key={a.id} className="activity-item">
                  <span className="activity-kind">{a.kind.replace(/_/g, ' ')}</span>
                  <span className="activity-summary">{a.summary}</span>
                  <time>{fmtTime(a.createdAt)}</time>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
