'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';
import { LeadImportExport } from '@/components/lead-import-export';

type LeadStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY' | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'ON_HOLD' | 'WON' | 'LOST';
type Priority = 'HIGH' | 'MEDIUM' | 'LOW';

type LeadRow = {
  id: string;
  companyName: string;
  city: string | null;
  state: string | null;
  stage: LeadStage;
  stageLabel: string;
  owner: { id: string; displayName: string } | null;
  primaryContact: { name: string; phone: string | null } | null;
  plantType: { id: string; name: string } | null;
  fuel: { id: string; name: string; unit: string } | null;
  dailyMin: string | null;
  dailyMax: string | null;
  dailyUnit: string | null;
  monthlyQuantity: string | null;
  workingDays: number | null;
  score: number | null;
  priority: Priority | null;
  savingPerMonth: string | null;
  lpgKgPerMonth: string | null;
  followUpDue: string | null;
  createdAt: string;
};

type ListResponse = { data: LeadRow[]; total: number; page: number; limit: number };

const STAGE_COLORS: Record<LeadStage, string> = {
  NEW: 'stage-new', CONTACTED: 'stage-contacted', QUALIFIED: 'stage-qualified',
  SITE_SURVEY: 'stage-survey', PROPOSAL_SENT: 'stage-proposal', NEGOTIATION: 'stage-negotiation',
  ON_HOLD: 'stage-hold', WON: 'stage-won', LOST: 'stage-lost',
};
const PRIORITY_COLORS: Record<Priority, string> = { HIGH: 'priority-high', MEDIUM: 'priority-medium', LOW: 'priority-low' };

const STAGES: Array<{ value: string; label: string }> = [
  { value: '', label: 'All stages' },
  { value: 'NEW', label: 'New' }, { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUALIFIED', label: 'Qualified' }, { value: 'SITE_SURVEY', label: 'Site Survey' },
  { value: 'PROPOSAL_SENT', label: 'Proposal Sent' }, { value: 'NEGOTIATION', label: 'Negotiation' },
  { value: 'ON_HOLD', label: 'On Hold' }, { value: 'WON', label: 'Won' }, { value: 'LOST', label: 'Lost' },
];
const PRIORITIES: Array<{ value: string; label: string }> = [
  { value: '', label: 'All priorities' },
  { value: 'HIGH', label: 'High' }, { value: 'MEDIUM', label: 'Medium' }, { value: 'LOW', label: 'Low' },
];

function fmt(n: string | null | undefined, decimals = 0) {
  if (n == null) return '—';
  const num = parseFloat(n);
  if (isNaN(num)) return '—';
  return num.toLocaleString('en-IN', { maximumFractionDigits: decimals });
}

function daysUntil(dateStr: string | null): string {
  if (!dateStr) return '—';
  const diff = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff === 0) return 'Today';
  return `In ${diff}d`;
}

export default function IndustrialLeadsPage() {
  const session = useAppSession();
  const [data, setData] = useState<ListResponse | null>(null);
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('');
  const [queryInitialized, setQueryInitialized] = useState(false);
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc'|'desc'>('desc');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initialStage = new URLSearchParams(window.location.search).get('stage') ?? '';
    if (STAGES.some((item) => item.value === initialStage)) setStage(initialStage);
    setQueryInitialized(true);
  }, []);

  const load = useCallback(async (p = page) => {
    if (!session) return;
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ page: String(p), limit: '20' });
      params.set('sortBy',sortBy);params.set('sortOrder',sortOrder);
      if (search.trim()) params.set('search', search.trim());
      if (stage) params.set('stage', stage);
      if (priority) params.set('priority', priority);
      const result = await apiRequest<ListResponse>(`/leads/industrial?${params}`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      setData(result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load leads.'); }
    finally { setLoading(false); }
  }, [session, search, stage, priority, page, sortBy, sortOrder]);

  useEffect(() => { if (queryInitialized) void load(); }, [load, queryInitialized]);

  function applyFilters() { setPage(1); void load(1); }

  const totalPages = data ? Math.ceil(data.total / data.limit) : 1;
  const sortHeader=(label:string,key:string)=><th onClick={()=>{setSortOrder(sortBy===key&&sortOrder==='asc'?'desc':'asc');setSortBy(key);setPage(1);}} aria-sort={sortBy===key?(sortOrder==='asc'?'ascending':'descending'):'none'} style={{cursor:'pointer'}}>{label}{sortBy===key?(sortOrder==='asc'?' ▲':' ▼'):''}</th>;

  return (
    <div className="page-content">
      <header className="page-header">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Industrial Leads</h1>
          <p className="page-subtitle">Track and manage industrial LPG conversion prospects.</p>
        </div>
        <Permission module="INDUSTRIAL_LEADS" action="create"><Link href="/leads/industrial/new" className="primary-action-btn">+ New lead</Link></Permission>
      </header>

      <LeadImportExport kind="industrial" filters={{search,stage,priority,sortBy,sortOrder}} />

      {error && <div className="notice error-notice" role="alert">{error}</div>}

      <div className="leads-filters">
        <label>
          <input
            type="search" placeholder="Search company, city or contact…"
            value={search} onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && applyFilters()}
          />
        </label>
        <label>
          <select value={stage} onChange={e => { setStage(e.target.value); setPage(1); }}>
            {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label>
          <select value={priority} onChange={e => { setPriority(e.target.value); setPage(1); }}>
            {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <button type="button" onClick={applyFilters}>Search</button>
      </div>

      <div className="content-card leads-table-card">
        {loading && !data && <p className="loading-copy">Loading leads…</p>}
        {data && (
          <>
            <div className="table-scroll">
              <table className="leads-table">
                <thead>
                  <tr>
                    {sortHeader('Company','companyName')}
                    {sortHeader('Contact','primaryContact')}
                    {sortHeader('Plant type','plantType')}
                    {sortHeader('Fuel','fuel')}
                    {sortHeader('Monthly qty','monthlyQuantity')}
                    {sortHeader('Saving / mo','savingPerMonth')}
                    {sortHeader('Score','score')}
                    {sortHeader('Stage','stage')}
                    {sortHeader('Follow-up','followUpDue')}
                    {sortHeader('Owner','owner')}
                  </tr>
                </thead>
                <tbody>
                  {data.data.length === 0 && (
                    <tr><td colSpan={10} className="empty-cell">No leads found. <Permission module="INDUSTRIAL_LEADS" action="create"><Link href="/leads/industrial/new">Create your first lead.</Link></Permission></td></tr>
                  )}
                  {data.data.map(lead => (
                    <tr key={lead.id}>
                      <td>
                        <Link href={`/leads/industrial/${lead.id}`} className="lead-company-link">
                          <strong>{lead.companyName}</strong>
                          {(lead.city || lead.state) && <span>{[lead.city, lead.state].filter(Boolean).join(', ')}</span>}
                        </Link>
                      </td>
                      <td>
                        {lead.primaryContact ? (
                          <span className="contact-cell">
                            <span>{lead.primaryContact.name}</span>
                            {lead.primaryContact.phone && <small>{lead.primaryContact.phone}</small>}
                          </span>
                        ) : '—'}
                      </td>
                      <td>{lead.plantType?.name ?? '—'}</td>
                      <td>{lead.fuel ? `${lead.fuel.name}` : '—'}</td>
                      <td>
                        {lead.monthlyQuantity
                          ? `${fmt(lead.monthlyQuantity)} ${lead.dailyUnit ?? lead.fuel?.unit ?? ''}`
                          : lead.dailyMin
                            ? `${fmt(lead.dailyMin)}${lead.dailyMax ? `–${fmt(lead.dailyMax)}` : ''}/day`
                            : '—'}
                      </td>
                      <td>{lead.savingPerMonth ? `₹${fmt(lead.savingPerMonth, 0)}/mo` : '—'}</td>
                      <td>
                        {lead.score != null && (
                          <span className={`priority-badge ${lead.priority ? PRIORITY_COLORS[lead.priority] : ''}`}>
                            {lead.score} · {lead.priority ?? '—'}
                          </span>
                        )}
                        {lead.score == null && '—'}
                      </td>
                      <td><span className={`stage-badge ${STAGE_COLORS[lead.stage]}`}>{lead.stageLabel}</span></td>
                      <td className={lead.followUpDue && new Date(lead.followUpDue) < new Date() ? 'overdue-cell' : ''}>
                        {daysUntil(lead.followUpDue)}
                      </td>
                      <td>{lead.owner?.displayName ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="pagination">
                <button type="button" disabled={page <= 1} onClick={() => { setPage(p => p - 1); void load(page - 1); }}>← Prev</button>
                <span>Page {page} of {totalPages} &nbsp;·&nbsp; {data.total} leads</span>
                <button type="button" disabled={page >= totalPages} onClick={() => { setPage(p => p + 1); void load(page + 1); }}>Next →</button>
              </div>
            )}
            {totalPages <= 1 && data.data.length > 0 && (
              <div className="pagination"><span>{data.total} lead{data.total !== 1 ? 's' : ''}</span></div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
