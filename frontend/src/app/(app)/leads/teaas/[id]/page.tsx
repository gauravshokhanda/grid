'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type LeadStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY' | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'ON_HOLD' | 'WON' | 'LOST';

type EqLine = { type: string; equipmentName?: string; steam?: number; kcal?: number; hrsPerDay: number; dpm: number };

type TeaasEstimate = {
  gcalPerMonth: string;
  steamTonnesPerMonth: string | null;
  kcalNonSteamPerMonth: string | null;
  billPerMonth: string | null;
  currentCostPerMonth: string | null;
  savingPerMonth: string | null;
  score: number;
  priority: string;
  scoreBreakdown: { heatLoad: number; saving: number; fuelFit: number; contact: number; stage: number };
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
  teaas: {
    industryType: { id: string; name: string } | null;
    equipmentJson: EqLine[] | null;
    currentFuelType: string | null;
    currentFuelQty: string | null;
    currentFuelUnit: string | null;
    currentFuelPrice: string | null;
    currentFuelBill: string | null;
    tariffSteam: string | null;
    tariffKcal: string | null;
    suppliesGas: boolean;
    suppliesBio: boolean;
    bioType: string | null;
    tenureMonths: number | null;
    estimateJson: TeaasEstimate | null;
  } | null;
  calculations: Array<{
    id: string;
    calculatedAt: string;
    score: number | null;
    priority: string | null;
    savingPerMonth: string | null;
    priceBasisSnapshot: { gcalPerMonth?: string; steamTonnesPerMonth?: string; tariffSteam?: string; tariffKcal?: string } | null;
    scoreBreakdown: { heatLoad: number; saving: number; fuelFit: number; contact: number; stage: number } | null;
  }>;
  followUps: Array<{ id: string; dueAt: string; description: string | null; completedAt: string | null }>;
  stages: Array<{ id: string; fromStage: string | null; toStage: string; changedAt: string }>;
  notes: Array<{ id: string; body: string; visibility: string; createdBy: string | null; createdAt: string }>;
  activities: Array<{ id: string; kind: string; summary: string; createdAt: string }>;
};

const STAGE_LABELS: Record<LeadStage, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold',
  WON: 'Active', LOST: 'Lost',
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
  WON: ['LOST', 'ON_HOLD'],
  ON_HOLD: ['CONTACTED', 'LOST'],
  LOST: ['NEW', 'CONTACTED'],
};

function fmt(n: string | number | null | undefined, decimals = 0) {
  if (n == null) return '—';
  const num = typeof n === 'string' ? parseFloat(n) : n;
  if (isNaN(num)) return '—';
  return num.toLocaleString('en-IN', { maximumFractionDigits: decimals });
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function TeaasLeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const session = useAppSession();
  const [lead, setLead] = useState<FullLead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stageNote, setStageNote] = useState('');
  const [stageBusy, setStageBusy] = useState(false);
  const [calcBusy, setCalcBusy] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [delBusy, setDelBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const res = await apiRequest<FullLead>(`/leads/teaas/${id}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setLead(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load TEaaS lead.');
    } finally {
      setLoading(false);
    }
  }, [session, id]);

  useEffect(() => { void load(); }, [load]);

  async function changeStage(newStage: LeadStage) {
    if (!session || !lead) return;
    setStageBusy(true);
    try {
      await apiRequest(`/leads/teaas/${id}/stage`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ stage: newStage, note: stageNote.trim() || undefined }),
      });
      setStageNote('');
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update stage.');
    } finally {
      setStageBusy(false);
    }
  }

  async function runCalc() {
    if (!session) return;
    setCalcBusy(true);
    try {
      await apiRequest(`/leads/teaas/${id}/calculate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Calculation failed — ensure equipment lines and tariff rates are set.');
    } finally {
      setCalcBusy(false);
    }
  }

  async function addNote(e: FormEvent) {
    e.preventDefault();
    if (!session || !noteBody.trim()) return;
    setNoteBusy(true);
    try {
      await apiRequest(`/leads/teaas/${id}/notes`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ body: noteBody.trim() }),
      });
      setNoteBody('');
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to add note.');
    } finally {
      setNoteBusy(false);
    }
  }

  async function deleteLead() {
    if (!session || !confirm(`Delete TEaaS lead "${lead?.companyName}"? This cannot be undone.`)) return;
    setDelBusy(true);
    try {
      await apiRequest(`/leads/teaas/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      window.location.href = '/leads/teaas';
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete lead.');
      setDelBusy(false);
    }
  }

  if (loading) return <div className="page-content"><div className="loading-state">Loading…</div></div>;
  if (error && !lead) return <div className="page-content"><div className="error-message">{error}</div></div>;
  if (!lead) return null;

  const latestCalc = lead.calculations[0] ?? null;
  const teaas = lead.teaas;
  const equipment: EqLine[] = Array.isArray(teaas?.equipmentJson) ? teaas.equipmentJson as EqLine[] : [];

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/leads/teaas">TEaaS Leads</Link></div>
          <h1>{lead.companyName}</h1>
          <div style={{ marginTop: '0.25rem' }}>
            <span className={`stage-badge ${STAGE_COLORS[lead.stage]}`}>{STAGE_LABELS[lead.stage]}</span>
            {latestCalc?.priority && (
              <span className={`priority-badge priority-${latestCalc.priority.toLowerCase()}`} style={{ marginLeft: '0.5rem' }}>
                {latestCalc.priority}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Permission module="TEAAS_LEADS" action="edit"><Link href={`/leads/teaas/${id}/edit`} className="btn btn-secondary">Edit</Link></Permission>
          <Permission module="TEAAS_LEADS" action="calculate"><button className="btn btn-secondary" onClick={runCalc} disabled={calcBusy}>
            {calcBusy ? 'Calculating…' : 'Recalculate'}
          </button></Permission>
          <Permission module="TEAAS_LEADS" action="delete"><button className="btn btn-danger" onClick={deleteLead} disabled={delBusy}>Delete</button></Permission>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="lead-detail-grid">
        {/* Stage progression */}
        <div className="content-card">
          <div className="section-heading">Stage</div>
          <div className="stage-actions">
            <div style={{ marginBottom: '0.75rem' }}>
              <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.875rem', color: 'var(--muted)' }}>Note (optional)</label>
              <textarea rows={2} value={stageNote} onChange={e => setStageNote(e.target.value)} placeholder="Add a note about this stage change…" style={{ width: '100%' }} />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {NEXT_STAGES[lead.stage].map(s => (
                <Permission module="TEAAS_LEADS" action="stage"><button key={s} className="btn btn-secondary" disabled={stageBusy} onClick={() => changeStage(s)}>
                  → {STAGE_LABELS[s]}
                </button></Permission>
              ))}
            </div>
          </div>
        </div>

        {/* Score */}
        {latestCalc && (
          <div className="content-card">
            <div className="section-heading">Score</div>
            <div style={{ fontSize: '2rem', fontWeight: 700 }}>{latestCalc.score ?? '—'}<span style={{ fontSize: '1rem', color: 'var(--muted)', marginLeft: '0.5rem' }}>/ 100</span></div>
            {latestCalc.scoreBreakdown && (
              <table style={{ marginTop: '0.75rem', fontSize: '0.875rem', width: '100%' }}>
                <tbody>
                  {Object.entries(latestCalc.scoreBreakdown).map(([k, v]) => (
                    <tr key={k}>
                      <td style={{ color: 'var(--muted)', textTransform: 'capitalize' }}>{k.replace(/([A-Z])/g, ' $1')}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {latestCalc.savingPerMonth && (
              <div style={{ marginTop: '0.75rem', fontWeight: 600 }}>Saving: ₹{fmt(latestCalc.savingPerMonth)}/mo</div>
            )}
          </div>
        )}

        {/* Company info */}
        <div className="content-card">
          <div className="section-heading">Company</div>
          <dl className="detail-list">
            <dt>Industry</dt><dd>{teaas?.industryType?.name ?? '—'}</dd>
            <dt>City</dt><dd>{lead.city ?? '—'}{lead.state ? `, ${lead.state}` : ''}</dd>
            <dt>Address</dt><dd>{lead.address ?? '—'}</dd>
            <dt>Source</dt><dd>{lead.source ?? '—'}</dd>
            <dt>Owner</dt><dd>{lead.owner?.displayName ?? '—'}</dd>
            <dt>Created</dt><dd>{fmtDate(lead.createdAt)}</dd>
          </dl>
        </div>

        {/* Equipment lines */}
        <div className="content-card">
          <div className="section-heading">Equipment</div>
          {equipment.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No equipment added.</p>
          ) : (
            <table style={{ width: '100%', fontSize: '0.875rem' }}>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Output</th>
                  <th>Hrs/day</th>
                  <th>Days/mo</th>
                </tr>
              </thead>
              <tbody>
                {equipment.map((eq, i) => (
                  <tr key={i}>
                    <td>{eq.equipmentName || eq.type}</td>
                    <td>{eq.type === 'Boiler' ? `${fmt(eq.steam)} kg/hr steam` : `${fmt(eq.kcal)} kcal/hr`}</td>
                    <td>{eq.hrsPerDay}</td>
                    <td>{eq.dpm}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {teaas?.estimateJson?.gcalPerMonth && (
            <div style={{ marginTop: '0.75rem', fontWeight: 600, fontSize: '0.875rem' }}>
              Total heat load: {fmt(teaas.estimateJson.gcalPerMonth, 2)} Gcal/month
              {teaas.estimateJson.steamTonnesPerMonth && ` · ${fmt(teaas.estimateJson.steamTonnesPerMonth, 1)} t steam/mo`}
            </div>
          )}
        </div>

        {/* Current fuel */}
        <div className="content-card">
          <div className="section-heading">Current Fuel</div>
          <dl className="detail-list">
            <dt>Fuel type</dt><dd>{teaas?.currentFuelType ?? '—'}</dd>
            <dt>Quantity</dt><dd>{teaas?.currentFuelQty ? `${fmt(teaas.currentFuelQty)} ${teaas.currentFuelUnit ?? ''}` : '—'}</dd>
            <dt>Price/unit</dt><dd>{teaas?.currentFuelPrice ? `₹${fmt(teaas.currentFuelPrice, 2)}` : '—'}</dd>
            <dt>Monthly bill</dt><dd>{teaas?.currentFuelBill ? `₹${fmt(teaas.currentFuelBill)}` : '—'}</dd>
          </dl>
        </div>

        {/* TEaaS terms */}
        <div className="content-card">
          <div className="section-heading">TEaaS Terms</div>
          <dl className="detail-list">
            <dt>Steam tariff</dt><dd>{teaas?.tariffSteam ? `₹${fmt(teaas.tariffSteam, 2)}/tonne` : '—'}</dd>
            <dt>Heat tariff</dt><dd>{teaas?.tariffKcal ? `₹${fmt(teaas.tariffKcal, 2)}/1000 kcal` : '—'}</dd>
            <dt>Tenure</dt><dd>{teaas?.tenureMonths ? `${teaas.tenureMonths} months (${teaas.tenureMonths / 12} yr)` : '—'}</dd>
            <dt>Supplies gas</dt><dd>{teaas?.suppliesGas ? 'Yes' : 'No'}</dd>
            <dt>Supplies bio</dt><dd>{teaas?.suppliesBio ? `Yes${teaas.bioType ? ` — ${teaas.bioType}` : ''}` : 'No'}</dd>
            {teaas?.estimateJson?.billPerMonth && (
              <>
                <dt>TEaaS bill/mo</dt><dd>₹{fmt(teaas.estimateJson.billPerMonth)}</dd>
              </>
            )}
          </dl>
        </div>

        {/* Contacts */}
        <div className="content-card">
          <div className="section-heading">Contacts</div>
          {lead.contacts.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No contacts added.</p>
          ) : (
            lead.contacts.map(c => (
              <div key={c.id} style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
                <strong>{c.name}</strong>{c.isPrimary && <span className="badge" style={{ marginLeft: '0.5rem' }}>Primary</span>}
                {c.designation && <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>{c.designation}</div>}
                {c.phone && <div style={{ fontSize: '0.875rem' }}>📞 {c.phone}</div>}
                {c.email && <div style={{ fontSize: '0.875rem' }}>✉ {c.email}</div>}
              </div>
            ))
          )}
        </div>

        {/* Follow-ups */}
        {lead.followUps.length > 0 && (
          <div className="content-card">
            <div className="section-heading">Follow-ups</div>
            {lead.followUps.map(fu => (
              <div key={fu.id} className={`follow-up-item${fu.completedAt ? ' completed' : new Date(fu.dueAt) < new Date() ? ' overdue' : ''}`}>
                <strong>{fmtDate(fu.dueAt)}</strong>
                {fu.completedAt && <span className="badge">Done</span>}
                {fu.description && <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>{fu.description}</div>}
              </div>
            ))}
          </div>
        )}

        {/* Notes */}
        <div className="content-card">
          <div className="section-heading">Notes</div>
          <Permission module="TEAAS_LEADS" action="note"><form onSubmit={addNote} style={{ marginBottom: '1rem' }}>
            <textarea rows={3} value={noteBody} onChange={e => setNoteBody(e.target.value)} placeholder="Add a note…" style={{ width: '100%', marginBottom: '0.5rem' }} />
            <button type="submit" className="btn btn-secondary" disabled={noteBusy || !noteBody.trim()}>
              {noteBusy ? 'Saving…' : 'Add note'}
            </button>
          </form></Permission>
          {lead.notes.map(n => (
            <div key={n.id} style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: '0.25rem' }}>{fmtDate(n.createdAt)}</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{n.body}</div>
            </div>
          ))}
        </div>

        {/* Activity */}
        <div className="content-card">
          <div className="section-heading">Activity</div>
          {lead.activities.map(a => (
            <div key={a.id} style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
              <span style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtDate(a.createdAt)}</span>
              <span>{a.summary}</span>
            </div>
          ))}
        </div>

        {/* Stage history */}
        <div className="content-card">
          <div className="section-heading">Stage History</div>
          {lead.stages.map(s => (
            <div key={s.id} style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
              <span style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtDate(s.changedAt)}</span>
              <span>
                {s.fromStage ? `${STAGE_LABELS[s.fromStage as LeadStage] ?? s.fromStage} → ` : ''}
                {STAGE_LABELS[s.toStage as LeadStage] ?? s.toStage}
              </span>
            </div>
          ))}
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
