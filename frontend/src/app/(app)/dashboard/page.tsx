'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';
import { canAction } from '@/lib/permissions';
import { Permission } from '@/components/permission';
import styles from './dashboard.module.css';

type DateRange = { from: string; to: string; label: string; preset: string; previousFrom: string; previousTo: string };
type Sales = {
  current: { leadsCreated: number; proposalsSent: number; won: number; pipelineCustomerSavingPerYear: string };
  previous: { leadsCreated: number; proposalsSent: number; won: number };
  savingPipelinePreviousAvailable: boolean;
  trends: Array<{ label: string; leadsCreated: number; proposalsSent: number; won: number }>;
};
type LeadTypeStat = {
  open: number; createdInPeriod: number; proposalsSentInPeriod: number; wonInPeriod: number;
  priorities: Record<string, number>; priorityTotal: number;
  pipelineFuelKgPerMonth?: string; customerSavingPerYear?: string;
  supplying?: number; pipelineMarginPerMonth?: string;
  pipelineGcalPerMonth?: string; customerSavingPerMonth?: string;
};
type PipelineRow = { stage: string; leadType: string; count: number };
type TeamRow = {
  userId: string; displayName: string; roleKey: string; office: string | null;
  leadsCreated: number; proposalsSent: number; won: number; winRatePercent: string; visits: number;
};
type DashboardData = {
  scope: 'ORGANIZATION' | 'TEAM' | 'OWN';
  dateRange: DateRange;
  sales: Sales;
  operations: {
    overdueTasks: number; followUpsOverdue: number; followUpsDueToday: number;
    attendance: { checkedIn: number; late: number; onLeave: number; absent: number; noRecord: number; activeMembers: number; dataSource: string };
  };
  leads: {
    byType: { INDUSTRIAL: LeadTypeStat; RETAIL: LeadTypeStat; TEAAS: LeadTypeStat };
    pipeline: PipelineRow[]; stageDistribution: PipelineRow[];
    priorityDistribution: Record<string, Record<string, number>>;
  };
  tasks: { byStatus: Record<string, number>; total: number; overdue: number };
  followUps: { pending: number; dueToday: number; overdue: number; dueInPeriod: number; completedInPeriod: number };
  teamPerformance: TeamRow[];
  fieldActivity: { status: string; visitsInPeriod: number; visitsInPreviousPeriod: number; perMember: Array<{ userId: string; count: number }>; message: string };
  leave: { available: boolean; message: string };
};

const RANGE_OPTIONS = [
  ['today', 'Today'], ['yesterday', 'Yesterday'], ['lastweek', 'Last week'],
  ['3', 'Last 3 months'], ['6', 'Last 6 months'], ['12', 'Last 12 months'], ['custom', 'Custom dates…'],
] as const;
const STAGE_ORDER = ['NEW', 'CONTACTED', 'QUALIFIED', 'SITE_SURVEY', 'PROPOSAL_SENT', 'NEGOTIATION', 'ON_HOLD', 'WON', 'LOST'];
const STAGE_LABEL: Record<string, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site survey',
  PROPOSAL_SENT: 'Proposal sent', NEGOTIATION: 'Negotiation', ON_HOLD: 'On hold', WON: 'Won', LOST: 'Lost',
};
const LEAD_ROUTES: Record<string, string> = { INDUSTRIAL: '/leads/industrial', RETAIL: '/leads/retail', TEAAS: '/leads/teaas' };
const LEAD_PERMISSIONS: Record<string, string> = { INDUSTRIAL: 'INDUSTRIAL_LEADS', RETAIL: 'RETAIL_LEADS', TEAAS: 'TEAAS_LEADS' };
const TYPE_LABEL: Record<string, string> = { INDUSTRIAL: 'Industrial', RETAIL: 'Retail Business', TEAAS: 'SaaS / TEaaS' };

function exactFormat(value: string | number | null | undefined, prefix = ''): string {
  if (value == null || value === '') return '—';
  const raw = String(value);
  const negative = raw.startsWith('-');
  const [integerRaw, decimals] = raw.replace(/^-/, '').split('.');
  const integer = integerRaw || '0';
  const grouped = integer.length <= 3
    ? integer
    : `${integer.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${integer.slice(-3)}`;
  return `${negative ? '-' : ''}${prefix}${grouped}${decimals ? `.${decimals}` : ''}`;
}

function deltaLabel(current: number, previous: number): string {
  if (previous === 0) return current === 0 ? 'No change from previous period' : 'Up from 0';
  const delta = Math.round(((current - previous) / previous) * 100);
  return `${delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} ${Math.abs(delta)}% vs previous period`;
}

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(data: DashboardData) {
  const rows: unknown[][] = [
    ['Grid · Workspace pulse', data.dateRange.label, `Scope: ${data.scope}`],
    ['Metric', 'Value', 'Previous period'],
    ['Leads created', data.sales.current.leadsCreated, data.sales.previous.leadsCreated],
    ['Proposals sent', data.sales.current.proposalsSent, data.sales.previous.proposalsSent],
    ['Won', data.sales.current.won, data.sales.previous.won],
    ['Customer saving pipeline / year', data.sales.current.pipelineCustomerSavingPerYear, 'Historical snapshot unavailable'],
    ['Tasks overdue', data.operations.overdueTasks, ''],
    ['Follow-ups overdue', data.operations.followUpsOverdue, ''],
    ['Follow-ups due today', data.operations.followUpsDueToday, ''],
    ['Checked in today', data.operations.attendance.checkedIn, `of ${data.operations.attendance.activeMembers}`],
    ['Field visits in period', data.fieldActivity.visitsInPeriod, data.fieldActivity.visitsInPreviousPeriod],
    ['Leave panel', data.leave.available ? 'Available' : 'Unavailable', data.leave.message],
    [], ['Lead type', 'Open', 'Created in period', 'Proposals sent in period', 'Won in period', 'High priority', 'Medium priority', 'Low priority', 'Unrated'],
  ];
  for (const [key, stat] of Object.entries(data.leads.byType)) {
    rows.push([TYPE_LABEL[key], stat.open, stat.createdInPeriod, stat.proposalsSentInPeriod, stat.wonInPeriod,
      stat.priorities.HIGH ?? 0, stat.priorities.MEDIUM ?? 0, stat.priorities.LOW ?? 0, stat.priorities.UNRATED ?? 0]);
  }
  if (data.leads.byType.RETAIL.pipelineMarginPerMonth !== undefined) rows.push([], ['Retail margin / month', data.leads.byType.RETAIL.pipelineMarginPerMonth ?? '', '']);
  rows.push([], ['Pipeline by stage', 'Lead type', 'Count']);
  data.leads.stageDistribution.forEach((row) => rows.push([STAGE_LABEL[row.stage] ?? row.stage, TYPE_LABEL[row.leadType] ?? row.leadType, row.count]));
  rows.push([], ['Task status', 'Count']);
  Object.entries(data.tasks.byStatus).forEach(([status, count]) => rows.push([status, count]));
  rows.push([], ['Follow-up status', 'Count']);
  rows.push(['Pending', data.followUps.pending], ['Due today', data.followUps.dueToday], ['Overdue', data.followUps.overdue], ['Due in selected period', data.followUps.dueInPeriod], ['Completed in selected period', data.followUps.completedInPeriod]);
  if (data.scope !== 'OWN') {
    rows.push([], ['Team member', 'Office', 'Leads created', 'Proposals sent', 'Won', 'Win rate %', 'Visits']);
    data.teamPerformance.forEach((row) => rows.push([row.displayName, row.office ?? '', row.leadsCreated, row.proposalsSent, row.won, row.winRatePercent, row.visits]));
  }
  const blob = new Blob(['\uFEFF', rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  const istDate = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  anchor.download = `grid-dashboard-${istDate}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function SectionTitle({ id, title, action }: { id?: string; title: string; action?: React.ReactNode }) {
  return <div className={styles.sectionTitle}><h2 id={id}>{title}</h2>{action}</div>;
}

function TrendChart({ rows }: { rows: Sales['trends'] }) {
  const max = Math.max(1, ...rows.flatMap((row) => [row.leadsCreated, row.proposalsSent, row.won]));
  if (!rows.length || max === 0) return <div className={styles.empty}>No lead activity recorded in this period.</div>;
  const chartWidth = Math.max(640, rows.length * 54);
  const chartHeight = 190;
  const plotTop = 12;
  const plotBottom = 150;
  const series = [
    { key: 'leadsCreated', color: '#1B5E3F', label: 'Created' },
    { key: 'proposalsSent', color: '#C9A14A', label: 'Proposals' },
    { key: 'won', color: '#B85C45', label: 'Won' },
  ] as const;
  const pointLine = (key: typeof series[number]['key']) => rows.map((row, index) => {
    const x = 28 + (rows.length === 1 ? chartWidth / 2 : index * (chartWidth - 56) / (rows.length - 1));
    const y = plotBottom - (row[key] / max) * (plotBottom - plotTop);
    return `${x},${y}`;
  }).join(' ');
  return <div className={styles.chartScroll}>
    <svg className={styles.trendSvg} viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label="Leads created, proposals sent, and won during the selected date range">
      {[0, 0.5, 1].map((ratio) => {
        const y = plotBottom - ratio * (plotBottom - plotTop);
        return <g key={ratio}><line x1="20" x2={chartWidth - 12} y1={y} y2={y} stroke="#EBE2CD"/><text x="0" y={y + 4} fontSize="10" fill="#8A847C">{Math.round(max * ratio)}</text></g>;
      })}
      {series.map((item) => <polyline key={item.key} points={pointLine(item.key)} fill="none" stroke={item.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>)}
      {rows.map((row, index) => {
        const x = 28 + (rows.length === 1 ? chartWidth / 2 : index * (chartWidth - 56) / (rows.length - 1));
        return <text key={`${row.label}-${index}`} x={x} y="180" textAnchor="middle" fontSize="9" fill="#6F6A63">{row.label}</text>;
      })}
      {series.map((item) => <g key={item.key} transform={`translate(${20 + series.indexOf(item) * 118}, 8)`}><circle r="4" fill={item.color}/><text x="8" y="4" fontSize="10" fill="#6F6A63">{item.label}</text></g>)}
    </svg>
  </div>;
}

function DashboardPage() {
  const session = useAppSession();
  const [selectedRange, setSelectedRange] = useState('6');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [applied, setApplied] = useState({ range: '6', from: '', to: '' });
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    let active = true;
    const params = new URLSearchParams({ range: applied.range });
    if (applied.range === 'custom') { params.set('from', applied.from); params.set('to', applied.to); }
    setLoading(true);
    setError('');
    void apiRequest<DashboardData>(`/dashboard/summary?${params.toString()}`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    }).then((result) => { if (active) setData(result); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Dashboard could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, applied, refreshKey]);

  const isAdmin = session?.user.role.key === 'ADMIN';
  const canAccessPage = (pageKey: string) => canAction(session?.user, pageKey);
  const canAccessFollowUps = ['INDUSTRIAL_LEADS', 'RETAIL_LEADS', 'TEAAS_LEADS'].some(canAccessPage);
  const isTeamView = data?.scope === 'ORGANIZATION' || data?.scope === 'TEAM';
  const pipelineRows = useMemo(() => [...(data?.leads.pipeline ?? [])].sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)), [data]);
  const stageMax = Math.max(1, ...pipelineRows.map((row) => row.count));
  const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const setPreset = useCallback((value: string) => {
    setSelectedRange(value);
    if (value !== 'custom') setApplied({ range: value, from: '', to: '' });
  }, []);

  const applyCustomRange = () => {
    if (!customFrom || !customTo) { setError('Choose both dates before applying a custom range.'); return; }
    if (customFrom > customTo) { setError('From date must be on or before To date.'); return; }
    setApplied({ range: 'custom', from: customFrom, to: customTo });
  };

  const openStage = (row: PipelineRow) => `${LEAD_ROUTES[row.leadType]}?stage=${encodeURIComponent(row.stage)}`;

  async function exportCsv() {
    if (!session) return;
    const params = new URLSearchParams({ range: applied.range });
    if (applied.range === 'custom') { params.set('from', applied.from); params.set('to', applied.to); }
    try {
      const result = await apiRequest<DashboardData>(`/dashboard/export?${params}`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      downloadCsv(result);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Export failed.'); }
  }

  return <main className={styles.dashboard}>
    <header className={styles.hero}>
      <div className={styles.heroTop}>
        <div>
          <div className={styles.eyebrow}>CLEAR ENERGY · GRID V2</div>
          <h1>Workspace <em>pulse</em></h1>
          <p>{data?.scope === 'OWN' ? 'Your numbers and today’s work' : 'Sales and operations at a glance'}{data ? ` · ${data.dateRange.label}` : ''}</p>
        </div>
        <div className={styles.toolbar}>
          <label className={styles.visuallyHidden} htmlFor="dashboard-range">Date range</label>
          <select id="dashboard-range" value={selectedRange} onChange={(event) => setPreset(event.target.value)}>
            {RANGE_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
          {selectedRange === 'custom' && <div className={styles.customRange}>
            <label><span className={styles.visuallyHidden}>From date</span><input type="date" value={customFrom} max={todayIst} onChange={(event) => setCustomFrom(event.target.value)}/></label>
            <label><span className={styles.visuallyHidden}>To date</span><input type="date" value={customTo} max={todayIst} onChange={(event) => setCustomTo(event.target.value)}/></label>
            <button type="button" className={styles.buttonPrimary} onClick={applyCustomRange}>Apply</button>
          </div>}
          <Permission module="DASHBOARD" action="export"><button type="button" className={styles.button} onClick={() => void exportCsv()} disabled={!data}>Download CSV</button></Permission>
          <button type="button" className={styles.button} onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>Refresh</button>
        </div>
      </div>
      {data && <div className={styles.scopeNote}>{data.scope === 'ORGANIZATION' ? 'Organization view' : data.scope === 'TEAM' ? 'Your direct team view' : 'Your authorized records only'}</div>}
    </header>

    {error && <div className={styles.error} role="alert">{error}</div>}
    {loading && !data && <div className={styles.loading} role="status">Loading Dashboard…</div>}
    {!loading && !data && !error && <div className={styles.empty}>No Dashboard data is available.</div>}

    {data && <div className={styles.body}>
      {loading && <div className={styles.refreshing} role="status">Updating Dashboard…</div>}

      <section aria-labelledby="sales-heading">
        <SectionTitle id="sales-heading" title="Sales · selected period" action={<span className={styles.sectionNote}>Comparisons use the previous period of equal length</span>}/>
        <div className={styles.salesGrid}>
          <article className={styles.salesCard}><span>Leads created</span><strong>{data.sales.current.leadsCreated.toLocaleString('en-IN')}</strong><small>{deltaLabel(data.sales.current.leadsCreated, data.sales.previous.leadsCreated)}</small></article>
          <article className={styles.salesCard}><span>Proposals sent</span><strong>{data.sales.current.proposalsSent.toLocaleString('en-IN')}</strong><small>{deltaLabel(data.sales.current.proposalsSent, data.sales.previous.proposalsSent)}</small></article>
          <article className={styles.salesCard}><span>Won</span><strong>{data.sales.current.won.toLocaleString('en-IN')}</strong><small>{deltaLabel(data.sales.current.won, data.sales.previous.won)}</small></article>
          <article className={styles.salesCard}><span>Customer saving pipeline / year</span><strong>{exactFormat(data.sales.current.pipelineCustomerSavingPerYear, '₹')}</strong><small>Open Industrial and TEaaS leads · annualized snapshot</small></article>
        </div>
      </section>

      <section aria-labelledby="operations-heading">
        <SectionTitle id="operations-heading" title="Today operations" action={<span className={styles.sectionNote}>Current Asia/Kolkata business date</span>}/>
        <div className={styles.operationsGrid}>
          {canAccessPage('TASKS') ? <Link className={`${styles.operationCard} ${data.operations.overdueTasks ? styles.alertCard : ''}`} href="/tasks?overdueOnly=true">
            <span>Tasks overdue</span><strong>{data.operations.overdueTasks}</strong><small>Open and in progress</small>
          </Link> : <article className={styles.operationCard}>
            <span>Tasks overdue</span><strong>{data.operations.overdueTasks}</strong><small>Open and in progress</small>
          </article>}
          {canAccessFollowUps ? <Link className={`${styles.operationCard} ${data.operations.followUpsOverdue ? styles.alertCard : ''}`} href="/leads/follow-ups?status=overdue">
            <span>Follow-ups overdue</span><strong>{data.operations.followUpsOverdue}</strong><small>{data.operations.followUpsDueToday} due today</small>
          </Link> : <article className={styles.operationCard}>
            <span>Follow-ups overdue</span><strong>{data.operations.followUpsOverdue}</strong><small>{data.operations.followUpsDueToday} due today</small>
          </article>}
          <article className={styles.operationCard}><span>Checked in today</span><strong>{data.operations.attendance.checkedIn} / {data.operations.attendance.activeMembers}</strong><small>{data.operations.attendance.late} late · {data.operations.attendance.onLeave} on leave · {data.operations.attendance.noRecord} without a record</small></article>
          <article className={styles.operationCard}><span>Attendance records</span><strong>{data.operations.attendance.absent}</strong><small>Marked absent · {data.operations.attendance.dataSource}</small></article>
        </div>
      </section>

      <div className={styles.contentGrid}>
        <section className={styles.panel} aria-labelledby="trend-heading">
          <SectionTitle id="trend-heading" title="Leads created and won" action={<span className={styles.sectionNote}>{data.dateRange.label}</span>}/>
          <TrendChart rows={data.sales.trends}/>
        </section>
        <section className={styles.panel} aria-labelledby="pipeline-heading">
          <SectionTitle id="pipeline-heading" title="Pipeline by stage" action={<span className={styles.sectionNote}>Current active leads</span>}/>
          {pipelineRows.length === 0 ? <div className={styles.empty}>No active leads in this scope.</div> : <div className={styles.stageList}>
            {pipelineRows.map((row) => {
              const content = <><div className={styles.stageText}><span>{STAGE_LABEL[row.stage] ?? row.stage}</span><small>{TYPE_LABEL[row.leadType] ?? row.leadType}</small><b>{row.count}</b></div><div className={styles.barTrack}><div className={styles.barFill} style={{ width: `${Math.max(0, (row.count / stageMax) * 100)}%` }}/></div></>;
              return canAccessPage(LEAD_PERMISSIONS[row.leadType])
                ? <Link className={styles.stageRow} href={openStage(row)} key={`${row.stage}-${row.leadType}`}>{content}</Link>
                : <div className={styles.stageRow} key={`${row.stage}-${row.leadType}`}>{content}</div>;
            })}
          </div>}
        </section>
      </div>

      <section>
        <SectionTitle title="Lead type statistics" action={<span className={styles.sectionNote}>Pipeline quantities stay in their original units</span>}/>
        <div className={styles.typeGrid}>
          {(['INDUSTRIAL', 'RETAIL', 'TEAAS'] as const).map((type) => {
            const stat = data.leads.byType[type];
            return <article className={styles.typeCard} key={type}>
              <div className={styles.typeHeader}><h3>{TYPE_LABEL[type]}</h3>{canAccessPage(LEAD_PERMISSIONS[type]) && <Link href={LEAD_ROUTES[type]}>Open leads →</Link>}</div>
              <div className={styles.typeMetrics}>
                <div><span>Open</span><strong>{stat.open}</strong></div>
                <div><span>Created in period</span><strong>{stat.createdInPeriod}</strong></div>
                <div><span>Proposals sent</span><strong>{stat.proposalsSentInPeriod}</strong></div>
                <div><span>Won in period</span><strong>{stat.wonInPeriod}</strong></div>
                {type === 'INDUSTRIAL' && <>
                  <div><span>Pipeline fuel / month</span><strong>{exactFormat(stat.pipelineFuelKgPerMonth)} kg</strong></div>
                  <div><span>Customer saving / year</span><strong>{exactFormat(stat.customerSavingPerYear, '₹')}</strong></div>
                </>}
                {type === 'RETAIL' && <>
                  <div><span>Supplying</span><strong>{stat.supplying ?? 0}</strong></div>
                {isAdmin && stat.pipelineMarginPerMonth !== undefined && <div className={styles.adminMargin}><span>Retail margin per month (Admin)</span><strong>{exactFormat(stat.pipelineMarginPerMonth, '₹')}</strong></div>}
                </>}
                {type === 'TEAAS' && <>
                  <div><span>Heat load / month</span><strong>{exactFormat(stat.pipelineGcalPerMonth)} Gcal</strong></div>
                  <div><span>Customer saving / month</span><strong>{exactFormat(stat.customerSavingPerMonth, '₹')}</strong></div>
                </>}
              </div>
              <div className={styles.priorityStrip} aria-label={`${TYPE_LABEL[type]} priority distribution`}>
                {(['HIGH', 'MEDIUM', 'LOW', 'UNRATED'] as const).map((priority) => <span key={priority}>{priority === 'UNRATED' ? 'Unrated' : priority}: <b>{stat.priorities[priority] ?? 0}</b></span>)}
              </div>
            </article>;
          })}
        </div>
      </section>

      <div className={styles.contentGrid}>
        <section className={styles.panel}>
          <SectionTitle title="Tasks by status" action={canAccessPage('TASKS') && <Link className={styles.textLink} href="/tasks">Open tasks →</Link>}/>
          <div className={styles.taskStatusGrid}>
            {Object.entries({ OPEN: 'Open', IN_PROGRESS: 'In progress', COMPLETED: 'Completed', CANCELLED: 'Cancelled' }).map(([status, label]) => canAccessPage('TASKS') ? <Link href={`/tasks?status=${status}`} className={styles.taskStatus} key={status}><span>{label}</span><b>{data.tasks.byStatus[status] ?? 0}</b></Link> : <div className={styles.taskStatus} key={status}><span>{label}</span><b>{data.tasks.byStatus[status] ?? 0}</b></div>)}
          </div>
          <p className={styles.sectionNote}>Each task is counted once, even when assigned to several Members. Overdue: {data.tasks.overdue}.</p>
        </section>
        <section className={styles.panel}>
          <SectionTitle title="Follow-ups" action={canAccessFollowUps && <Link className={styles.textLink} href="/leads/follow-ups?status=pending">Open follow-ups →</Link>}/>
          <div className={styles.taskStatusGrid}>
            {([['pending', 'Pending', data.followUps.pending], ['today', 'Due today', data.followUps.dueToday], ['overdue', 'Overdue', data.followUps.overdue], ['completed', 'Completed in period', data.followUps.completedInPeriod]] as const).map(([status, label, count]) => canAccessFollowUps ? <Link className={styles.taskStatus} href={`/leads/follow-ups?status=${status}`} key={status}><span>{label}</span><b>{count}</b></Link> : <div className={styles.taskStatus} key={status}><span>{label}</span><b>{count}</b></div>)}
          </div>
        </section>
      </div>

      {isTeamView && <section className={styles.panel}>
        <SectionTitle title="Sales team performance" action={<span className={styles.sectionNote}>Metrics use current lead owner; Visits use recorded FieldVisit rows</span>}/>
        {data.teamPerformance.length === 0 ? <div className={styles.empty}>No active team Members have sales records in this scope.</div> : <div className={styles.tableScroll}><table className={styles.teamTable}>
          <thead><tr><th>Member</th><th>Office</th><th>Leads</th><th>Proposals</th><th>Won</th><th>Win rate</th><th>Visits</th></tr></thead>
          <tbody>{data.teamPerformance.map((row) => <tr key={row.userId}><td><strong>{row.displayName}</strong><small>{row.roleKey}</small></td><td>{row.office ?? '—'}</td><td>{row.leadsCreated}</td><td>{row.proposalsSent}</td><td>{row.won}</td><td>{row.winRatePercent}%</td><td>{row.visits}</td></tr>)}</tbody>
        </table></div>}
      </section>}
      {!isTeamView && data.teamPerformance.length > 0 && <section className={styles.panel}>
        <SectionTitle title="My sales numbers"/>
        <div className={styles.taskStatusGrid}><div className={styles.taskStatus}><span>Leads</span><b>{data.teamPerformance[0].leadsCreated}</b></div><div className={styles.taskStatus}><span>Proposals</span><b>{data.teamPerformance[0].proposalsSent}</b></div><div className={styles.taskStatus}><span>Won</span><b>{data.teamPerformance[0].won}</b></div><div className={styles.taskStatus}><span>Visits recorded</span><b>{data.teamPerformance[0].visits}</b></div></div>
      </section>}

      <div className={styles.contentGrid}>
        <section className={styles.panel}>
          <SectionTitle title="Field activity"/>
          <div className={styles.boundaryCard}><strong>{data.fieldActivity.visitsInPeriod} visits recorded in this period</strong><p>{data.fieldActivity.message}</p><small>Attendance above uses only saved Attendance records. GPS routes, travel time, and unplanned stops are not shown.</small></div>
        </section>
        <section className={styles.panel}>
          <SectionTitle title="Who’s out · next 2 weeks"/>
          <div className={styles.boundaryCard}><strong>{data.leave.available ? 'Leave data available' : 'Leave data unavailable'}</strong><p>{data.leave.message}</p></div>
        </section>
      </div>
    </div>}
  </main>;
}

export default DashboardPage;
