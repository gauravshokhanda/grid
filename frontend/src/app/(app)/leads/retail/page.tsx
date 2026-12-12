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
  businessType: string | null;
  vendorName: string | null;
  cylindersPerMonth: number | null;
  dealValuePerYear: string | null;
  score: number | null;
  priority: Priority | null;
  marginPerMonth?: string | null; // Admin-only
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
  { value: 'ON_HOLD', label: 'On Hold' }, { value: 'WON', label: 'Supplying' }, { value: 'LOST', label: 'Lost' },
];
const PRIORITIES: Array<{ value: string; label: string }> = [
  { value: '', label: 'All priorities' },
  { value: 'HIGH', label: 'High' }, { value: 'MEDIUM', label: 'Medium' }, { value: 'LOW', label: 'Low' },
];

function fmt(n: string | number | null | undefined, decimals = 0) {
  if (n == null) return '—';
  const num = typeof n === 'string' ? parseFloat(n) : n;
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

export default function RetailLeadsPage() {
  const session = useAppSession();
  const [data, setData] = useState<ListResponse | null>(null);
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('');
  const [queryInitialized, setQueryInitialized] = useState(false);
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy,setSortBy]=useState('createdAt');
  const [sortOrder,setSortOrder]=useState<'asc'|'desc'>('desc');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const isAdmin = session?.user?.role?.key === 'ADMIN';

  useEffect(() => {
    const initialStage = new URLSearchParams(window.location.search).get('stage') ?? '';
    if (STAGES.some((item) => item.value === initialStage)) setStage(initialStage);
    setQueryInitialized(true);
  }, []);

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      params.set('sortBy',sortBy);params.set('sortOrder',sortOrder);
      if (search) params.set('search', search);
      if (stage) params.set('stage', stage);
      if (priority) params.set('priority', priority);
      const res = await apiRequest<ListResponse>(`/leads/retail?${params}`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      setData(res);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load retail leads.');
    } finally {
      setLoading(false);
    }
  }, [session, page, search, stage, priority,sortBy,sortOrder]);

  useEffect(() => { if (queryInitialized) void load(); }, [load, queryInitialized]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    void load();
  }

  const totalPages = data ? Math.ceil(data.total / 20) : 1;
  const sortHeader=(label:string,key:string)=><th onClick={()=>{setSortOrder(sortBy===key&&sortOrder==='asc'?'desc':'asc');setSortBy(key);setPage(1);}} aria-sort={sortBy===key?(sortOrder==='asc'?'ascending':'descending'):'none'} style={{cursor:'pointer'}}>{label}{sortBy===key?(sortOrder==='asc'?' ▲':' ▼'):''}</th>;

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow">Leads</div>
          <h1>Retail Business Leads</h1>
        </div>
        <Permission module="RETAIL_LEADS" action="create"><Link href="/leads/retail/new" className="btn btn-primary">+ New Lead</Link></Permission>
      </div>

      <LeadImportExport kind="retail" filters={{search,stage,priority,sortBy,sortOrder}} />

      <div className="leads-filters">
        <form onSubmit={handleSearch} style={{ display: 'contents' }}>
          <input
            className="search-input"
            type="search"
            placeholder="Search customer, area…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
          />
        </form>
        <select value={stage} onChange={e => { setStage(e.target.value); setPage(1); }}>
          {STAGES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select value={priority} onChange={e => { setPriority(e.target.value); setPage(1); }}>
          {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <div className="loading-state">Loading…</div>
      ) : (
        <>
          <div className="table-wrapper">
            <table className="leads-table">
              <thead>
                <tr>
                  {sortHeader('Customer','companyName')}
                  {sortHeader('Area','city')}
                  {sortHeader('Business','businessType')}
                  {sortHeader('Cyls/mo','cylindersPerMonth')}
                  {sortHeader('Existing vendor','vendorName')}
                  {sortHeader('Deal ₹/yr','dealValuePerYear')}
                  {isAdmin && sortHeader('Margin ₹/mo','marginPerMonth')}
                  {sortHeader('Score','score')}
                  {sortHeader('Stage','stage')}
                  {sortHeader('Follow-up','followUpDue')}
                  {sortHeader('Owner','owner')}
                </tr>
              </thead>
              <tbody>
                {data?.data.length === 0 && (
                  <tr><td colSpan={isAdmin ? 11 : 10} style={{ textAlign: 'center', color: 'var(--muted)' }}>No retail leads found.</td></tr>
                )}
                {data?.data.map(lead => (
                  <tr key={lead.id}>
                    <td>
                      <Link href={`/leads/retail/${lead.id}`} className="lead-link">
                        <strong>{lead.companyName}</strong>
                        {lead.primaryContact && (
                          <span className="sub-text">{lead.primaryContact.name}</span>
                        )}
                      </Link>
                    </td>
                    <td>{lead.city ?? '—'}{lead.state ? `, ${lead.state}` : ''}</td>
                    <td>{lead.businessType ?? '—'}</td>
                    <td>{fmt(lead.cylindersPerMonth)}</td>
                    <td>{lead.vendorName ?? '—'}</td>
                    <td>{lead.dealValuePerYear ? `₹${fmt(lead.dealValuePerYear)}` : '—'}</td>
                    {isAdmin && <td>{lead.marginPerMonth ? `₹${fmt(lead.marginPerMonth)}` : '—'}</td>}
                    <td>
                      {lead.score != null ? (
                        <span>
                          {lead.score}
                          {lead.priority && (
                            <span className={`priority-badge ${PRIORITY_COLORS[lead.priority]}`} style={{ marginLeft: '6px' }}>
                              {lead.priority[0]}
                            </span>
                          )}
                        </span>
                      ) : '—'}
                    </td>
                    <td>
                      <span className={`stage-badge ${STAGE_COLORS[lead.stage]}`}>{lead.stageLabel}</span>
                    </td>
                    <td className={lead.followUpDue && new Date(lead.followUpDue) < new Date() ? 'overdue' : ''}>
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
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Prev</button>
              <span>Page {page} of {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
