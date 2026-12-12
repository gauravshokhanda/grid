'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';
import styles from './field-activity.module.css';

type Point = { capturedAt: string; latitude: string; longitude: string; accuracyMeters: string | null };
type Member = { member: { id: string; displayName: string; manager: { displayName: string } | null; office: { id: string; name: string; latitude: string | null; longitude: string | null } | null }; status: string; session: { id: string; startedAt: string; endedAt: string | null; lastSyncAt: string | null } | null; attendance: { status: string; checkInAt: string | null; checkOutAt: string | null } | null; lastLocation: { latitude: string; longitude: string; capturedAt: string; accuracyMeters: string | null } | null; visits: Array<{ id: string; companyName: string; checkInAt: string; checkOutAt: string | null; timeOnSiteSeconds: number | null; checkInLat: string | null; checkInLng: string | null; checkOutLat: string | null; checkOutLng: string | null }>; unplannedStops: Array<{ id: string; startedAt: string; endedAt: string | null }>; route: { sessionId: string; points: Point[]; recordedPathDistanceMeters: number } | null };
type Overview = { date: string; summary: { fieldMembers: number; activeSessions: number; onVisit: number; travelling: number; unplannedStops: number; noSignal: number; distanceMeters: number; visits: number }; members: Member[]; alerts: Array<{ type: string; memberId: string; memberName: string; lastLocationAt: string | null }>; map: { available: boolean; message: string } };

export default function FieldActivityPage() {
  const session = useAppSession();
  const isAdmin = session?.user.role.key === 'ADMIN';
  const [data, setData] = useState<Overview | null>(null);
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const [officeId, setOfficeId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true); setError('');
    const query = new URLSearchParams({ date }); if (officeId) query.set('officeId', officeId);
    try {
      const result = await apiRequest<Overview>(`/field-activity/admin/overview?${query}`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      setData(result); setSelectedId(current => result.members.some(item => item.member.id === current) ? current : result.members[0]?.member.id ?? '');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load Field Activity.'); }
    finally { setLoading(false); }
  }, [session, date, officeId]);
  useEffect(() => { void load(); }, [load]);

  const selected = data?.members.find(item => item.member.id === selectedId) ?? data?.members[0] ?? null;
  const offices = useMemo(() => Array.from(new Map((data?.members ?? []).filter(item => item.member.office).map(item => [item.member.office!.id, item.member.office!])).values()), [data]);

  async function downloadReport(format: 'xlsx' | 'pdf') {
    if (!session || !data) return;
    setError('');
    const query = new URLSearchParams({ date }); if (officeId) query.set('officeId', officeId);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api/v1'}/field-activity/admin/report.${format}?${query}`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      if (!response.ok) { const body = await response.json().catch(() => null) as { message?: string } | null; throw new Error(body?.message ?? `Report download failed (${response.status}).`); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `grid-field-day-${date}.${format}`; anchor.click(); URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to download the field day report.'); }
  }

  return <div className={`page-content ${styles.page}`}>
    <header className="page-header"><div><p className="eyebrow">FIELD OPERATIONS · {isAdmin ? 'ADMIN' : 'TEAM'}</p><h1>Field Activity</h1><p className="page-subtitle">Recorded attendance, customer visits and GPS points for field-based Members.</p></div><div className={styles.actions}><label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label><label>Office<select value={officeId} onChange={e => setOfficeId(e.target.value)}><option value="">{isAdmin ? 'All offices' : 'My team offices'}</option>{offices.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><button className="btn btn-secondary" disabled={loading} onClick={() => void load()}>{loading ? 'Loading…' : 'Refresh'}</button>{isAdmin && <><button className="btn btn-secondary" disabled={!data} onClick={() => void downloadReport('xlsx')}>Download Excel</button><button className="btn btn-primary" disabled={!data} onClick={() => void downloadReport('pdf')}>Download PDF</button></>}</div></header>
    {error && <div className="notice error-notice" role="alert">{error}</div>}
    <section className={styles.tiles} aria-label="Field team summary">
      {[['Field Members',data?.summary.fieldMembers ?? 0],['On duty',data?.summary.activeSessions ?? 0],['On a visit',data?.summary.onVisit ?? 0],['Travelling',data?.summary.travelling ?? 0],['Unplanned stops',data?.summary.unplannedStops ?? 0],['No signal',data?.summary.noSignal ?? 0],['Visits',data?.summary.visits ?? 0],['Recorded path',`${((data?.summary.distanceMeters ?? 0)/1000).toFixed(2)} km`]].map(([label,value]) => <article className="stat-card" key={String(label)}><span>{label}</span><strong>{value}</strong></article>)}
    </section>
    {loading && !data ? <div className="content-card"><p className="loading-copy">Loading saved field activity…</p></div> : !data?.members.length ? <div className="content-card"><p className="empty-state">No active field-based Members or saved field activity for this filter.</p></div> : <div className={styles.grid}>
      <section className={`content-card ${styles.team}`}><div className="section-heading"><div><h2>Field team</h2><p>Location status reflects the most recent recorded point.</p></div></div>{data.members.map(item => <button type="button" key={item.member.id} className={`${styles.member} ${selectedId === item.member.id ? styles.selected : ''}`} onClick={() => setSelectedId(item.member.id)}><span><b>{item.member.displayName}</b><small>{item.member.office?.name ?? 'No office'} · {item.member.manager?.displayName ?? 'No Manager'}</small></span><span className={`${styles.status} ${item.status === 'NO_SIGNAL' ? styles.stale : ''}`}>{item.status.replaceAll('_',' ')}</span></button>)}</section>
      <section className={`content-card ${styles.detail}`}>
        {selected && <><div className="section-heading"><div><h2>{selected.member.displayName}</h2><p>{selected.member.office?.name ?? 'No office'} · {selected.member.manager?.displayName ?? 'No Manager'}</p></div><span className={`${styles.status} ${selected.status === 'NO_SIGNAL' ? styles.stale : ''}`}>{selected.status.replaceAll('_',' ')}</span></div>
          <div className={styles.metrics}><div><small>Attendance</small><b>{selected.attendance?.status ?? 'No record'}</b><span>{selected.attendance?.checkInAt ? new Date(selected.attendance.checkInAt).toLocaleTimeString('en-IN') : '—'}</span></div><div><small>Visits</small><b>{selected.visits.length}</b><span>{selected.visits.filter(v => v.checkOutAt).length} completed</span></div><div><small>Recorded path</small><b>{((selected.route?.recordedPathDistanceMeters ?? 0)/1000).toFixed(2)} km</b><span>Point-to-point GPS; not road mileage</span></div><div><small>Last point</small><b>{selected.lastLocation ? new Date(selected.lastLocation.capturedAt).toLocaleTimeString('en-IN') : 'Unavailable'}</b><span>{selected.lastLocation ? `${selected.lastLocation.latitude}, ${selected.lastLocation.longitude}` : 'No location captured'}</span></div></div>
          <div className={styles.map}><h3>Recorded route</h3><p>{data.map.message}</p>{selected.route?.points.length ? <ol>{selected.route.points.map((point,index) => <li key={`${point.capturedAt}-${index}`}><time>{new Date(point.capturedAt).toLocaleTimeString('en-IN')}</time><span>{point.latitude}, {point.longitude}</span></li>)}</ol> : <div className="empty-state">No GPS points were recorded for this Member on the selected day.</div>}</div>
          <div className={styles.visits}><h3>Visit timeline</h3>{selected.visits.length ? selected.visits.map(visit => <article key={visit.id}><b>{visit.companyName}</b><span>Arrived {new Date(visit.checkInAt).toLocaleTimeString('en-IN')} · {visit.checkOutAt ? `Left ${new Date(visit.checkOutAt).toLocaleTimeString('en-IN')}` : 'Still on site'}</span><small>{visit.timeOnSiteSeconds == null ? 'Time on site is in progress' : `${Math.floor(visit.timeOnSiteSeconds/60)} min on site`}</small></article>) : <p className="empty-state">No customer visits for this Member on this day.</p>}
            {selected.unplannedStops.map(stop => <article key={stop.id}><b>Unplanned stop</b><span>{new Date(stop.startedAt).toLocaleTimeString('en-IN')} · {stop.endedAt ? `until ${new Date(stop.endedAt).toLocaleTimeString('en-IN')}` : 'in progress'}</span></article>)}
          </div>
        </>}
      </section>
    </div>}
    {!!data?.alerts.length && <section className={`content-card ${styles.alerts}`}><h2>Alerts</h2>{data.alerts.map(alert => <p key={`${alert.type}-${alert.memberId}`}>{alert.type === 'NO_SIGNAL' ? `${alert.memberName}: no GPS point received in the last 15 minutes` : `${alert.memberName}: an unplanned stationary period was detected`}{alert.lastLocationAt ? ` · last point ${new Date(alert.lastLocationAt).toLocaleTimeString('en-IN')}` : ''}.</p>)}</section>}
  </div>;
}
