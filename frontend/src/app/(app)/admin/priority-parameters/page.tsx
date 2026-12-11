'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { ScoringConfigurationEditor } from '@/components/scoring-configuration-editor';
import { apiRequest } from '@/lib/api';

type PricingParameter = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  lpgPricePerKg: string;
  netOffPerKg: string;
  transportPerKg: string;
  maintenancePercent: string;
  preHeatPerUnit: string;
  lpgCo2KgPerKg: string;
  reason: string | null;
  createdAt: string;
};

function fmt2(n: string) { return parseFloat(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); }
function fmtDate(s: string) { return new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }

export default function PriorityParametersPage() {
  const session = useAppSession();
  const [records, setRecords] = useState<PricingParameter[]>([]);
  const [current, setCurrent] = useState<PricingParameter | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  // Form state
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState('');
  const [lpgPricePerKg, setLpgPricePerKg] = useState('');
  const [netOffPerKg, setNetOffPerKg] = useState('0');
  const [transportPerKg, setTransportPerKg] = useState('0');
  const [maintenancePercent, setMaintenancePercent] = useState('0');
  const [preHeatPerUnit, setPreHeatPerUnit] = useState('0');
  const [lpgCo2KgPerKg, setLpgCo2KgPerKg] = useState('2.9816');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    try {
      const [all, curr] = await Promise.all([
        apiRequest<PricingParameter[]>('/leads/pricing-parameters', { headers }),
        apiRequest<PricingParameter | null>('/leads/pricing-parameters/current', { headers }),
      ]);
      setRecords(all);
      setCurrent(curr);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load pricing parameters.'); }
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  // Pre-fill from current parameters
  useEffect(() => {
    if (current) {
      setLpgPricePerKg(parseFloat(current.lpgPricePerKg).toFixed(2));
      setNetOffPerKg(parseFloat(current.netOffPerKg).toFixed(2));
      setTransportPerKg(parseFloat(current.transportPerKg).toFixed(2));
      setMaintenancePercent(parseFloat(current.maintenancePercent).toFixed(2));
      setPreHeatPerUnit(parseFloat(current.preHeatPerUnit).toFixed(2));
      setLpgCo2KgPerKg(parseFloat(current.lpgCo2KgPerKg).toFixed(4));
    }
  }, [current]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    if (!lpgPricePerKg || parseFloat(lpgPricePerKg) <= 0) { setError('LPG price per kg is required and must be positive.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest('/leads/pricing-parameters', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({
          effectiveFrom,
          effectiveTo: effectiveTo || undefined,
          lpgPricePerKg: parseFloat(lpgPricePerKg),
          netOffPerKg: parseFloat(netOffPerKg),
          transportPerKg: parseFloat(transportPerKg),
          maintenancePercent: parseFloat(maintenancePercent),
          preHeatPerUnit: parseFloat(preHeatPerUnit),
          lpgCo2KgPerKg: parseFloat(lpgCo2KgPerKg),
          reason: reason.trim() || undefined,
        }),
      });
      setNotice('Pricing parameters saved successfully.');
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save parameters.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-content">
      <header className="page-header">
        <div>
          <p className="eyebrow">ADMINISTRATION</p>
          <h1>Priority Parameters</h1>
          <p className="page-subtitle">Configure LPG pricing and scoring parameters used in lead calculations.</p>
        </div>
        <button type="button" className="primary-action-btn" onClick={() => { setShowForm(s => !s); setError(''); setNotice(''); }}>
          {showForm ? 'Cancel' : '+ New entry'}
        </button>
      </header>

      {(error || notice) && <div className={`notice ${error ? 'error-notice' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>}

      <ScoringConfigurationEditor leadType="INDUSTRIAL" />

      {/* Current effective parameters */}
      {current && (
        <div className="content-card" style={{ marginBottom: 18 }}>
          <div className="section-heading"><div><h2>Current effective parameters</h2><p className="page-subtitle">Effective from {fmtDate(current.effectiveFrom)}{current.effectiveTo ? ` to ${fmtDate(current.effectiveTo)}` : ''}</p></div></div>
          <div className="calc-grid">
            <div className="calc-item"><span>LPG price / kg</span><strong>₹{fmt2(current.lpgPricePerKg)}</strong></div>
            <div className="calc-item"><span>Net off / kg</span><strong>₹{fmt2(current.netOffPerKg)}</strong></div>
            <div className="calc-item"><span>Transport / kg</span><strong>₹{fmt2(current.transportPerKg)}</strong></div>
            <div className="calc-item"><span>Maintenance %</span><strong>{fmt2(current.maintenancePercent)}%</strong></div>
            <div className="calc-item"><span>Pre-heat / unit</span><strong>₹{fmt2(current.preHeatPerUnit)}</strong></div>
            <div className="calc-item"><span>LPG CO₂ kg/kg</span><strong>{fmt2(current.lpgCo2KgPerKg)}</strong></div>
          </div>
          {current.reason && <p style={{ marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>Note: {current.reason}</p>}
        </div>
      )}
      {!current && records.length === 0 && (
        <div className="notice" role="status">No pricing parameters configured yet. Add your first entry to enable lead calculations.</div>
      )}

      {/* Add form */}
      {showForm && (
        <div className="content-card" style={{ marginBottom: 18 }}>
          <div className="section-heading"><div><h2>New pricing entry</h2></div></div>
          <form onSubmit={handleSubmit}>
            <div className="master-form">
              <label>
                Effective from *
                <input type="date" required value={effectiveFrom} onChange={e => setEffectiveFrom(e.target.value)} />
              </label>
              <label>
                Effective to
                <input type="date" min={effectiveFrom} value={effectiveTo} onChange={e => setEffectiveTo(e.target.value)} />
              </label>
              <label>
                LPG price / kg (₹) *
                <input type="number" required min="0" step="0.01" value={lpgPricePerKg} onChange={e => setLpgPricePerKg(e.target.value)} placeholder="e.g. 1050.00" />
              </label>
              <label>
                Net off / kg (₹)
                <input type="number" min="0" step="0.01" value={netOffPerKg} onChange={e => setNetOffPerKg(e.target.value)} />
              </label>
              <label>
                Transport / kg (₹)
                <input type="number" min="0" step="0.01" value={transportPerKg} onChange={e => setTransportPerKg(e.target.value)} />
              </label>
              <label>
                Maintenance %
                <input type="number" min="0" step="0.01" value={maintenancePercent} onChange={e => setMaintenancePercent(e.target.value)} />
              </label>
              <label>
                Pre-heat per unit (₹)
                <input type="number" min="0" step="0.01" value={preHeatPerUnit} onChange={e => setPreHeatPerUnit(e.target.value)} />
              </label>
              <label>
                LPG CO₂ kg / kg LPG
                <input type="number" min="0" step="0.0001" value={lpgCo2KgPerKg} onChange={e => setLpgCo2KgPerKg(e.target.value)} />
              </label>
              <label className="span-2">
                Reason / note
                <input type="text" value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. August 2026 price revision" maxLength={500} />
              </label>
            </div>
            <div className="form-actions" style={{ marginTop: 16 }}>
              <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save parameters'}</button>
            </div>
          </form>
        </div>
      )}

      {/* History */}
      {records.length > 0 && (
        <div className="content-card">
          <div className="section-heading"><div><h2>Parameter history</h2></div></div>
          <div className="table-scroll">
            <table className="user-table">
              <thead>
                <tr>
                  <th>Effective from</th>
                  <th>Effective to</th>
                  <th>LPG ₹/kg</th>
                  <th>Net off</th>
                  <th>Transport</th>
                  <th>Maintenance %</th>
                  <th>Pre-heat</th>
                  <th>Reason</th>
                  <th>Entered</th>
                </tr>
              </thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.effectiveFrom)}</td>
                    <td>{r.effectiveTo ? fmtDate(r.effectiveTo) : '—'}</td>
                    <td>₹{fmt2(r.lpgPricePerKg)}</td>
                    <td>₹{fmt2(r.netOffPerKg)}</td>
                    <td>₹{fmt2(r.transportPerKg)}</td>
                    <td>{fmt2(r.maintenancePercent)}%</td>
                    <td>₹{fmt2(r.preHeatPerUnit)}</td>
                    <td>{r.reason ?? '—'}</td>
                    <td>{fmtDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
