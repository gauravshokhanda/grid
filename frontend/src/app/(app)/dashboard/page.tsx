'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

// ─── Types ───────────────────────────────────────────────────────────
type DateRange = { from: string; to: string; label: string };
type Operations = {
  overdueTasks: number; followUpsDueToday: number; overdueFollowUps: number;
  checkedInToday: number | null;
};
type PipelineRow = { stage: string; leadType: string; count: number };
type LeadTypeStat = {
  open: number; createdInPeriod: number; wonInPeriod: number;
  pipelineKgPerMonth?: number; pipelineSavingPerYear?: number; highPriority?: number;
  supplying?: number; pipelineMarginPerMonth?: number;
  pipelineGcalPerMonth?: number;
};
type Tasks = { total: number; open: number; inProgress: number; completed: number; overdue: number; completedInPeriod: number };
type FollowUps = { pending: number; dueToday: number; overdue: number; completedInPeriod: number };
type TeamRow = {
  userId: string; displayName: string; roleKey: string;
  openLeads: number; createdInPeriod: number; overdueFollowUps: number;
  openTasks: number; completedTasksInPeriod: number;
};
type DashboardData = {
  dateRange: DateRange;
  operations: Operations;
  leads: {
    openLeads: number; createdInPeriod: number; wonInPeriod: number;
    pipeline: PipelineRow[];
    byType: { INDUSTRIAL: LeadTypeStat; RETAIL: LeadTypeStat; TEAAS: LeadTypeStat };
  };
  tasks: Tasks;
  followUps: FollowUps;
  team: TeamRow[] | null;
};

// ─── Helpers ─────────────────────────────────────────────────────────
const RANGE_OPTS = [
  { value: 'month', label: 'This month' },
  { value: 'week', label: 'This week' },
  { value: 'today', label: 'Today' },
  { value: 'prev_month', label: 'Previous month' },
  { value: 'fin_year', label: 'Current FY' },
];

const STAGE_ORDER = ['NEW','CONTACTED','QUALIFIED','SITE_SURVEY','PROPOSAL_SENT','NEGOTIATION','ON_HOLD','WON','LOST'];
const STAGE_LABELS: Record<string, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey',
  PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On Hold', WON: 'Won', LOST: 'Lost',
};
const STAGE_CSS: Record<string, string> = {
  NEW: 'stage-new', CONTACTED: 'stage-contacted', QUALIFIED: 'stage-qualified',
  SITE_SURVEY: 'stage-survey', PROPOSAL_SENT: 'stage-proposal',
  NEGOTIATION: 'stage-negotiation', ON_HOLD: 'stage-hold', WON: 'stage-won', LOST: 'stage-lost',
};

function fmt(n: number | undefined | null, unit?: string): string {
  if (n == null) return '—';
  if (n >= 100_000) return `${(n / 100_000).toFixed(1)} L${unit ? ' ' + unit : ''}`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)} K${unit ? ' ' + unit : ''}`;
  return `${n}${unit ? ' ' + unit : ''}`;
}

function KpiCard({ label, value, sub, link, alert }: {
  label: string; value: string | number; sub?: string; link?: string; alert?: boolean;
}) {
  const inner = (
    <div className="kpi-card" style={{
      background: 'var(--surface)',
      border: `1px solid ${alert ? 'var(--danger, #c0392b)' : 'var(--border)'}`,
      borderRadius: '0.75rem',
      padding: '0.875rem 1rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.2rem',
      cursor: link ? 'pointer' : 'default',
      transition: 'box-shadow 0.15s',
    }}>
      <div style={{ fontSize: '1.5rem', fontWeight: 700, color: alert ? 'var(--danger, #c0392b)' : 'inherit', lineHeight: 1 }}>
        {value}
      </div>
      <div style={{ fontSize: '0.6875rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 600 }}>
        {label}
      </div>
      {sub && <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{sub}</div>}
    </div>
  );
  return link ? <Link href={link} style={{ textDecoration: 'none', color: 'inherit' }}>{inner}</Link> : inner;
}

function SectionHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div style={{ marginBottom: '0.75rem' }}>
      <div className="section-heading" style={{ marginBottom: sub ? '0.1rem' : 0 }}>{title}</div>
      {sub && <div style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>{sub}</div>}
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────
export default function DashboardPage() {
  const session = useAppSession();
  const [data, setData] = useState<DashboardData | null>(null);
  const [range, setRange] = useState('month');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardData>(`/dashboard/summary?range=${range}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [session, range]);

  useEffect(() => { void load(); }, [load]);

  const isAdmin = session?.user?.role?.key === 'ADMIN';
  const isManager = session?.user?.role?.key === 'MANAGER';
  const canSeeTeam = isAdmin || isManager;

  const pipelineByType = (type: string) =>
    data?.leads.pipeline.filter(r => r.leadType === type).sort((a, b) =>
      STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)
    ) ?? [];

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow">Clear Energy</div>
          <h1>Dashboard</h1>
          {data && <p style={{ margin: '0.2rem 0 0', fontSize: '0.875rem', color: 'var(--muted)' }}>{data.dateRange.label}</p>}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <select value={range} onChange={e => setRange(e.target.value)} style={{ minWidth: '10rem' }}>
            {RANGE_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button className="btn btn-secondary" onClick={load} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}
      {loading && !data && <div className="loading-state">Loading dashboard…</div>}

      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

          {/* ── Operations row (always today) ── */}
          <div className="content-card">
            <SectionHead title="Operations" sub="Real-time — always today" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
              <KpiCard
                label="Overdue tasks"
                value={data.operations.overdueTasks}
                alert={data.operations.overdueTasks > 0}
                link="/tasks"
              />
              <KpiCard
                label="Follow-ups due today"
                value={data.operations.followUpsDueToday}
                alert={data.operations.followUpsDueToday > 0}
                link="/leads/follow-ups?status=pending"
              />
              <KpiCard
                label="Overdue follow-ups"
                value={data.operations.overdueFollowUps}
                alert={data.operations.overdueFollowUps > 0}
                link="/leads/follow-ups?status=pending"
              />
              {data.operations.checkedInToday !== null && (
                <KpiCard
                  label="Checked in today"
                  value={data.operations.checkedInToday}
                  sub="Field Activity not yet tracked"
                />
              )}
            </div>
          </div>

          {/* ── Leads summary ── */}
          <div className="content-card">
            <SectionHead title="Leads" sub={`Period: ${data.dateRange.label}`} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <KpiCard label="Open leads" value={data.leads.openLeads} link="/leads/industrial" />
              <KpiCard label="Created this period" value={data.leads.createdInPeriod} />
              <KpiCard label="Won this period" value={data.leads.wonInPeriod} />
            </div>

            {/* Lead type breakdown */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
              {/* Industrial */}
              <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '0.5rem', padding: '0.875rem' }}>
                <div style={{ fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.875rem' }}>Industrial</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8125rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Open leads</span>
                    <Link href="/leads/industrial" style={{ color: 'var(--accent)', fontWeight: 500 }}>{data.leads.byType.INDUSTRIAL.open}</Link>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>High priority</span>
                    <span>{data.leads.byType.INDUSTRIAL.highPriority ?? 0}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Pipeline LPG</span>
                    <span>{fmt(data.leads.byType.INDUSTRIAL.pipelineKgPerMonth)} kg/mo</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Est. saving/yr</span>
                    <span>&#8377;{fmt(data.leads.byType.INDUSTRIAL.pipelineSavingPerYear)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Won period</span>
                    <span>{data.leads.byType.INDUSTRIAL.wonInPeriod}</span>
                  </div>
                </div>
              </div>

              {/* Retail */}
              <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '0.5rem', padding: '0.875rem' }}>
                <div style={{ fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.875rem' }}>Retail</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8125rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Open leads</span>
                    <Link href="/leads/retail" style={{ color: 'var(--accent)', fontWeight: 500 }}>{data.leads.byType.RETAIL.open}</Link>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Supplying</span>
                    <span>{data.leads.byType.RETAIL.supplying ?? 0}</span>
                  </div>
                  {isAdmin && data.leads.byType.RETAIL.pipelineMarginPerMonth !== undefined && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--muted)' }}>Pipeline margin/mo</span>
                      <span>&#8377;{fmt(data.leads.byType.RETAIL.pipelineMarginPerMonth)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Won period</span>
                    <span>{data.leads.byType.RETAIL.wonInPeriod}</span>
                  </div>
                </div>
              </div>

              {/* TEaaS */}
              <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '0.5rem', padding: '0.875rem' }}>
                <div style={{ fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.875rem' }}>TEaaS</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8125rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Open leads</span>
                    <Link href="/leads/teaas" style={{ color: 'var(--accent)', fontWeight: 500 }}>{data.leads.byType.TEAAS.open}</Link>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Heat load</span>
                    <span>{data.leads.byType.TEAAS.pipelineGcalPerMonth ?? 0} Gcal/mo</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--muted)' }}>Won period</span>
                    <span>{data.leads.byType.TEAAS.wonInPeriod}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Pipeline by stage ── */}
          <div className="content-card">
            <SectionHead title="Pipeline by Stage" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
              {(['INDUSTRIAL', 'RETAIL', 'TEAAS'] as const).map(type => {
                const rows = pipelineByType(type);
                const total = rows.reduce((s, r) => s + r.count, 0);
                return (
                  <div key={type}>
                    <div style={{ fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--muted)' }}>{type}</div>
                    {rows.length === 0 ? (
                      <div style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>No leads</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {rows.map(row => {
                          const pct = total > 0 ? Math.round(row.count / total * 100) : 0;
                          return (
                            <div key={row.stage}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: '2px' }}>
                                <span>
                                  <span className={`stage-badge ${STAGE_CSS[row.stage] ?? ''}`} style={{ fontSize: '0.7rem' }}>
                                    {STAGE_LABELS[row.stage] ?? row.stage}
                                  </span>
                                </span>
                                <span style={{ fontWeight: 500 }}>{row.count}</span>
                              </div>
                              <div style={{ height: '4px', background: 'var(--border)', borderRadius: '2px' }}>
                                <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)', borderRadius: '2px', transition: 'width 0.3s' }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Tasks & Follow-ups ── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div className="content-card">
              <SectionHead title="Tasks" sub={data.dateRange.label} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <KpiCard label="Open" value={data.tasks.open} link="/tasks?status=OPEN" />
                <KpiCard label="In Progress" value={data.tasks.inProgress} link="/tasks?status=IN_PROGRESS" />
                <KpiCard label="Overdue" value={data.tasks.overdue} alert={data.tasks.overdue > 0} link="/tasks" />
                <KpiCard label="Completed (period)" value={data.tasks.completedInPeriod} />
              </div>
            </div>

            <div className="content-card">
              <SectionHead title="Follow-ups" sub={data.dateRange.label} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <KpiCard label="Pending" value={data.followUps.pending} link="/leads/follow-ups?status=pending" />
                <KpiCard label="Due today" value={data.followUps.dueToday} alert={data.followUps.dueToday > 0} link="/leads/follow-ups?status=pending" />
                <KpiCard label="Overdue" value={data.followUps.overdue} alert={data.followUps.overdue > 0} link="/leads/follow-ups?status=pending" />
                <KpiCard label="Completed (period)" value={data.followUps.completedInPeriod} />
              </div>
            </div>
          </div>

          {/* ── Team Performance (Admin/Manager only) ── */}
          {canSeeTeam && data.team && data.team.length > 0 && (
            <div className="content-card">
              <SectionHead title="Team Performance" sub={`Period: ${data.dateRange.label} · ${data.team.length} members`} />
              <div className="table-wrapper">
                <table className="leads-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Open leads</th>
                      <th>Created</th>
                      <th>Overdue follow-ups</th>
                      <th>Open tasks</th>
                      <th>Tasks completed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.team.map(row => (
                      <tr key={row.userId}>
                        <td>
                          <strong>{row.displayName}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{row.roleKey}</div>
                        </td>
                        <td>{row.openLeads}</td>
                        <td>{row.createdInPeriod}</td>
                        <td style={{ color: row.overdueFollowUps > 0 ? 'var(--danger, #c0392b)' : 'inherit' }}>
                          {row.overdueFollowUps > 0 ? <strong>{row.overdueFollowUps}</strong> : row.overdueFollowUps}
                        </td>
                        <td>{row.openTasks}</td>
                        <td>{row.completedTasksInPeriod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Field Activity placeholder ── */}
          <div className="content-card" style={{ opacity: 0.7 }}>
            <SectionHead title="Field Activity" sub="Not yet tracked — will show attendance and visit data when Field Activity module is active" />
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--muted)', fontSize: '0.875rem', border: '1px dashed var(--border)', borderRadius: '0.5rem' }}>
              Attendance check-ins, site visits and GPS routes will appear here once Field Activity is implemented.
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
