'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';

type Office = { id: string; name: string; address: string | null; latitude: string | number | null; longitude: string | number | null; checkInRadiusMeters: number; active: boolean; _count?: { users: number } };
type User = { id: string; displayName: string; officeId: string | null; role: { key: string } };
type Schedule = { userId: string; officeCheckIn: string | null; workStart: string | null; workEnd: string | null; reportDue: string | null; graceMinutes: number; activeDaysMask: number; timezone: string };
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function AdminOfficesPage() {
  const session = useAppSession();
  const [offices, setOffices] = useState<Office[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [editing, setEditing] = useState('');
  const [search, setSearch] = useState('');
  const [assignment, setAssignment] = useState({ userId: '', officeId: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ name: '', address: '', latitude: '', longitude: '', active: true });
  const [schedule, setSchedule] = useState({ userId: '', officeCheckIn: '', reportDue: '', workStart: '', workEnd: '', graceMinutes: '30', activeDaysMask: '31' });

  const auth: Record<string, string> = session ? { Authorization: `Bearer ${session.accessToken}` } : {};
  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [officeRows, userRows, scheduleRows] = await Promise.all([
        apiRequest<Office[]>('/admin/offices', { headers: auth }),
        apiRequest<User[]>('/admin/users?status=ACTIVE', { headers: auth }),
        apiRequest<Schedule[]>('/admin/reporting-schedules', { headers: auth }),
      ]);
      setOffices(officeRows); setUsers(userRows); setSchedules(scheduleRows);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load office settings.'); }
  }, [session]);
  useEffect(() => { void load(); }, [load]);

  async function saveOffice(event: FormEvent) {
    event.preventDefault(); if (!session) return; setError(''); setNotice('');
    const payload = { name: form.name, address: form.address || null, latitude: form.latitude ? Number(form.latitude) : null, longitude: form.longitude ? Number(form.longitude) : null, active: form.active };
    try {
      await apiRequest(editing ? `/admin/offices/${editing}` : '/admin/offices', { method: editing ? 'PATCH' : 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      setEditing(''); setForm({ name: '', address: '', latitude: '', longitude: '', active: true }); setNotice('Office settings saved.'); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save the office.'); }
  }

  async function saveSchedule(event: FormEvent) {
    event.preventDefault(); if (!session || !schedule.userId) return; setError(''); setNotice('');
    const payload = { officeCheckIn: schedule.officeCheckIn || null, reportDue: schedule.reportDue || null, workStart: schedule.workStart || null, workEnd: schedule.workEnd || null, graceMinutes: Number(schedule.graceMinutes), activeDaysMask: Number(schedule.activeDaysMask), timezone: 'Asia/Kolkata' };
    try { await apiRequest(`/admin/users/${schedule.userId}/reporting-schedule`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); setNotice('Reporting timings saved.'); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save reporting timings.'); }
  }
  async function saveAssignment(event: FormEvent) {
    event.preventDefault(); if (!session || !assignment.userId) return; setError(''); setNotice('');
    try { await apiRequest(`/admin/users/${assignment.userId}`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ officeId: assignment.officeId || null }) }); setNotice('Member office assignment saved.'); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save Member assignment.'); }
  }

  function editOffice(row: Office) {
    setEditing(row.id); setForm({ name: row.name, address: row.address ?? '', latitude: row.latitude == null ? '' : String(row.latitude), longitude: row.longitude == null ? '' : String(row.longitude), active: row.active });
  }

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>Offices and reporting timings</h1><p className="page-subtitle">Saved office coordinates and attendance settings used by Field Activity.</p></div></header>
    {(error || notice) && <div className={`notice ${error ? 'error-notice' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    <section className="content-card"><div className="section-heading"><div><h2>{editing ? 'Edit office' : 'Add office'}</h2><p>Coordinates are stored in MySQL. Office check-in uses the contract’s fixed 200 m radius.</p></div></div>
      <form className="user-form" onSubmit={(event) => void saveOffice(event)}>
        <label>Office name<input required maxLength={150} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
        <label>Address<input maxLength={500} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label>
        <label>Latitude<input type="number" min="-90" max="90" step="0.0000001" value={form.latitude} onChange={e => setForm({ ...form, latitude: e.target.value })} /></label>
        <label>Longitude<input type="number" min="-180" max="180" step="0.0000001" value={form.longitude} onChange={e => setForm({ ...form, longitude: e.target.value })} /></label>
        <label>Check-in radius<input readOnly value="200 m (contract requirement)" /></label>
        <label>Active<select value={form.active ? 'true' : 'false'} onChange={e => setForm({ ...form, active: e.target.value === 'true' })}><option value="true">Active</option><option value="false">Inactive</option></select></label>
        <div className="form-actions"><button type="submit">{editing ? 'Save office' : 'Create office'}</button>{editing && <button className="secondary-button" type="button" onClick={() => { setEditing(''); setForm({ name: '', address: '', latitude: '', longitude: '', active: true }); }}>Cancel</button>}</div>
      </form>
      <label>Search offices<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or address" /></label>
      <div className="table-scroll"><table className="user-table"><thead><tr><th>Office</th><th>Saved location</th><th>Radius</th><th>Members</th><th>Status</th><th></th></tr></thead><tbody>{offices.filter(row => `${row.name} ${row.address ?? ''}`.toLowerCase().includes(search.toLowerCase())).map(row => <tr key={row.id}><td>{row.name}<span>{row.address}</span></td><td>{row.latitude ?? '—'}, {row.longitude ?? '—'}</td><td>{row.checkInRadiusMeters} m</td><td>{row._count?.users ?? 0}</td><td>{row.active ? 'Active' : 'Inactive'}</td><td><button className="text-button" type="button" onClick={() => editOffice(row)}>Edit</button></td></tr>)}</tbody></table></div>
      {!offices.length && <p className="empty-state">No offices are configured yet.</p>}
      <form className="user-form" onSubmit={e => void saveAssignment(e)}><label>Assign Member<select required value={assignment.userId} onChange={e => { const userId = e.target.value; setAssignment({ userId, officeId: users.find(u => u.id === userId)?.officeId ?? '' }); }}><option value="">Select Member</option>{users.filter(u => u.role.key === 'MEMBER').map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}</select></label><label>Office<select value={assignment.officeId} onChange={e => setAssignment({ ...assignment, officeId: e.target.value })}><option value="">No office</option>{offices.filter(o => o.active || o.id === assignment.officeId).map(o => <option key={o.id} value={o.id}>{o.name}{o.active ? '' : ' (Inactive)'}</option>)}</select></label><div className="form-actions"><button disabled={!assignment.userId} type="submit">Save assignment</button></div></form>
    </section>
    <section className="content-card" id="reporting-timings"><div className="section-heading"><div><h2>Reporting timings</h2><p>Office check-in late status uses the saved check-in time and grace period. The client prototype specifies 30 minutes by default.</p></div></div>
      <form className="user-form" onSubmit={(event) => void saveSchedule(event)}>
        <label>Staff member<select required value={schedule.userId} onChange={e => { const id = e.target.value; const current = schedules.find(item => item.userId === id); setSchedule({ userId: id, officeCheckIn: current?.officeCheckIn ?? '', reportDue: current?.reportDue ?? '', workStart: current?.workStart ?? '', workEnd: current?.workEnd ?? '', graceMinutes: String(current?.graceMinutes ?? 30), activeDaysMask: String(current?.activeDaysMask ?? 31) }); }}><option value="">Select staff member</option>{users.map(u => <option value={u.id} key={u.id}>{u.displayName} ({u.role.key})</option>)}</select></label>
        <label>Office check-in time<input type="time" value={schedule.officeCheckIn} onChange={e => setSchedule({ ...schedule, officeCheckIn: e.target.value })} /></label>
        <label>Reporting due time<input type="time" value={schedule.reportDue} onChange={e => setSchedule({ ...schedule, reportDue: e.target.value })} /></label>
        <label>Work start<input type="time" value={schedule.workStart} onChange={e => setSchedule({ ...schedule, workStart: e.target.value })} /></label>
        <label>Work end<input type="time" value={schedule.workEnd} onChange={e => setSchedule({ ...schedule, workEnd: e.target.value })} /></label>
        <label>Grace period (minutes)<input type="number" min="0" max="720" value={schedule.graceMinutes} onChange={e => setSchedule({ ...schedule, graceMinutes: e.target.value })} /></label>
        <fieldset><legend>Working days</legend>{weekdays.map((day, index) => <label key={day} style={{ marginRight: 10 }}><input type="checkbox" checked={(Number(schedule.activeDaysMask) & (1 << index)) !== 0} onChange={e => setSchedule({ ...schedule, activeDaysMask: String(e.target.checked ? Number(schedule.activeDaysMask) | (1 << index) : Number(schedule.activeDaysMask) & ~(1 << index)) })} /> {day}</label>)}</fieldset>
        <div className="form-actions"><button disabled={!schedule.userId} type="submit">Save reporting timings</button></div>
      </form>
      <div className="table-scroll"><table className="user-table"><thead><tr><th>Staff member</th><th>Office</th><th>Report due</th><th>Grace</th><th>Work hours</th><th>Office check-in</th><th>Working days</th><th>Timezone</th></tr></thead><tbody>{schedules.map(row => { const staff = users.find(u => u.id === row.userId); return <tr key={row.userId}><td>{staff?.displayName ?? row.userId}</td><td>{offices.find(o => o.id === staff?.officeId)?.name ?? '—'}</td><td>{row.reportDue ?? '—'}</td><td>{row.graceMinutes} min</td><td>{row.workStart ?? '—'}–{row.workEnd ?? '—'}</td><td>{row.officeCheckIn ?? '—'}</td><td>{weekdays.filter((_, i) => (row.activeDaysMask & (1 << i)) !== 0).join(', ') || 'None'}</td><td>{row.timezone}</td></tr>; })}</tbody></table></div>
    </section>
  </div>;
}
