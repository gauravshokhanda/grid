import Link from 'next/link';

export default function AdminSettingsPage() {
  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>Settings</h1><p className="page-subtitle">Manage the confirmed Phase 1 office and reporting settings.</p></div></header>
    <section className="content-card"><div className="section-heading"><div><h2>Office locations</h2><p>Manage office addresses, coordinates, Member assignments and active status. Check-in uses the signed 200 m radius.</p></div></div><Link className="secondary-button" href="/admin/offices">Manage offices</Link></section>
    <section className="content-card"><div className="section-heading"><div><h2>Reporting timings</h2><p>Set each staff member’s check-in time, reporting deadline, work hours, grace period and working days. Business time uses Asia/Kolkata.</p></div></div><Link className="secondary-button" href="/admin/reporting-timings">Manage reporting timings</Link></section>
  </div>;
}
