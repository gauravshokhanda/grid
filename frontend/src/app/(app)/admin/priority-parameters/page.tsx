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

type FuelPrice = { id: string; fuelId: string; effectiveFrom: string; effectiveTo: string | null; price: string; adder: string; currency: string; source: string | null; fuel: { id: string; name: string; unit: string } };
type RetailPrice = { id: string; businessType: string; cylinderType: string; brand: string | null; effectiveFrom: string; effectiveTo: string | null; priceInclGst: string; discount: string; margin: string | null; leadsRescored?: number };
type FuelOption = { id: string; name: string; unit: string };
type FollowUpParameter = { id: string | null; leadType: 'INDUSTRIAL' | 'RETAIL' | 'TEAAS'; stage: string; offsetDays: number | null; enabled: boolean; updatedAt: string | null };
const FOLLOW_UP_STAGES = [
  ['NEW', 'New'], ['CONTACTED', 'Contacted'], ['QUALIFIED', 'Qualified'], ['SITE_SURVEY', 'Site Survey'],
  ['PROPOSAL_SENT', 'Proposal Sent'], ['NEGOTIATION', 'Negotiation'], ['ON_HOLD', 'On Hold'], ['WON', 'Won'], ['LOST', 'Lost'],
] as const;
const FOLLOW_UP_TYPES = [['INDUSTRIAL', 'Industrial'], ['RETAIL', 'Retail Business'], ['TEAAS', 'TEaaS']] as const;

function fmt2(n: string) { return parseFloat(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); }
function fmtDate(s: string) { return new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
function fmtMonth(s: string) { return new Date(`${s.slice(0, 7)}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); }

export default function PriorityParametersPage() {
  const session = useAppSession();
  const [records, setRecords] = useState<PricingParameter[]>([]);
  const [fuelPrices, setFuelPrices] = useState<FuelPrice[]>([]);
  const [retailPrices, setRetailPrices] = useState<RetailPrice[]>([]);
  const [fuels, setFuels] = useState<FuelOption[]>([]);
  const [followUpParameters, setFollowUpParameters] = useState<FollowUpParameter[]>([]);
  const [current, setCurrent] = useState<PricingParameter | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingRetailId, setEditingRetailId] = useState<string | null>(null);
  const [editingFuelId, setEditingFuelId] = useState<string | null>(null);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [savingFollowUps, setSavingFollowUps] = useState(false);
  const [fuelForm, setFuelForm] = useState({ fuelId: '', effectiveFrom: new Date().toISOString().slice(0,10), effectiveTo: '', price: '', adder: '0', currency: 'INR', source: '' });
  const [retailForm, setRetailForm] = useState({ businessType: 'Retail Business', cylinderType: '19 kg', brand: '', effectiveFrom: new Date().toISOString().slice(0,10), effectiveTo: '', priceInclGst: '', discount: '0', margin: '' });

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
      const [all, curr, fuelRows, retailRows, fuelOptions, followUpRows] = await Promise.all([
        apiRequest<PricingParameter[]>('/leads/pricing-parameters', { headers }),
        apiRequest<PricingParameter | null>('/leads/pricing-parameters/current', { headers }),
        apiRequest<FuelPrice[]>('/leads/fuel-prices', { headers }),
        apiRequest<RetailPrice[]>('/leads/retail-prices', { headers }),
        apiRequest<FuelOption[]>('/admin/masters/fuels', { headers }),
        apiRequest<FollowUpParameter[]>('/leads/follow-up-parameters', { headers }),
      ]);
      setRecords(all);
      setCurrent(curr);
      setFuelPrices(fuelRows);
      setRetailPrices(retailRows);
      setFuels(fuelOptions);
      setFollowUpParameters(followUpRows);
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
      await apiRequest(`/leads/pricing-parameters${editingPriceId ? `/${editingPriceId}` : ''}`, {
        method: editingPriceId ? 'PATCH' : 'POST',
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
      setEditingPriceId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save parameters.');
    } finally {
      setBusy(false);
    }
  }

  function editPrice(row: PricingParameter) {
    setEditingPriceId(row.id); setEffectiveFrom(row.effectiveFrom.slice(0,10)); setEffectiveTo(row.effectiveTo?.slice(0,10) ?? '');
    setLpgPricePerKg(row.lpgPricePerKg); setNetOffPerKg(row.netOffPerKg); setTransportPerKg(row.transportPerKg); setMaintenancePercent(row.maintenancePercent); setPreHeatPerUnit(row.preHeatPerUnit); setLpgCo2KgPerKg(row.lpgCo2KgPerKg); setReason(row.reason ?? ''); setShowForm(true);
  }

  async function saveRetailPrice(e: FormEvent) {
    e.preventDefault(); if (!session) return; setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/leads/retail-prices${editingRetailId ? `/${editingRetailId}` : ''}`, { method: editingRetailId ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify({ ...retailForm, effectiveTo: retailForm.effectiveTo || undefined, priceInclGst: Number(retailForm.priceInclGst), discount: Number(retailForm.discount), margin: Number(retailForm.margin) }) });
      setNotice('Retail price and margin saved. Matching leads were recalculated.'); setEditingRetailId(null); setRetailForm({ ...retailForm, brand: '', priceInclGst: '', discount: '0', margin: '', effectiveFrom: new Date().toISOString().slice(0,10), effectiveTo: '' }); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save retail price.'); } finally { setBusy(false); }
  }

  async function saveFuelPrice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!session) return; setBusy(true); setError(''); setNotice('');
    const value = { ...fuelForm, effectiveTo: fuelForm.effectiveTo || undefined, price: Number(fuelForm.price), adder: Number(fuelForm.adder) };
    try { await apiRequest(`/leads/fuel-prices${editingFuelId ? `/${editingFuelId}` : ''}`, { method: editingFuelId ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify(value) }); setNotice('Fuel price history saved.'); setEditingFuelId(null); setFuelForm({ ...fuelForm, effectiveFrom: new Date().toISOString().slice(0,10), effectiveTo: '', price: '', adder: '0', source: '' }); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to save fuel price.'); } finally { setBusy(false); }
  }

  function getFollowUpParameter(leadType: FollowUpParameter['leadType'], stage: string): FollowUpParameter {
    return followUpParameters.find(row => row.leadType === leadType && row.stage === stage)
      ?? { id: null, leadType, stage, offsetDays: null, enabled: false, updatedAt: null };
  }

  function changeFollowUpParameter(leadType: FollowUpParameter['leadType'], stage: string, change: Partial<FollowUpParameter>) {
    setFollowUpParameters(current => {
      const row = current.find(item => item.leadType === leadType && item.stage === stage)
        ?? { id: null, leadType, stage, offsetDays: null, enabled: false, updatedAt: null };
      return [...current.filter(item => item.leadType !== leadType || item.stage !== stage), { ...row, ...change }];
    });
  }

  async function saveFollowUpParameters() {
    if (!session) return;
    setSavingFollowUps(true); setError(''); setNotice('');
    try {
      const items = FOLLOW_UP_TYPES.flatMap(([leadType]) => FOLLOW_UP_STAGES.map(([stage]) => {
        const row = getFollowUpParameter(leadType, stage);
        return { leadType, stage, offsetDays: row.offsetDays, enabled: row.enabled };
      }));
      await apiRequest('/leads/follow-up-parameters', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ items }),
      });
      setNotice('Follow-up cadence saved. Existing pending follow-ups were left unchanged.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save follow-up cadence.'); }
    finally { setSavingFollowUps(false); }
  }

  const priceBasisOverlaps = records.filter(row => row.id !== editingPriceId && !!effectiveFrom
    && row.effectiveFrom.slice(0,10) <= (effectiveTo || '9999-12-31')
    && effectiveFrom <= (row.effectiveTo?.slice(0,10) || '9999-12-31'));
  const retailOverlaps = retailPrices.filter(row => row.id !== editingRetailId && row.cylinderType === retailForm.cylinderType
    && row.effectiveFrom.slice(0,10) <= (retailForm.effectiveTo || '9999-12-31')
    && retailForm.effectiveFrom <= (row.effectiveTo?.slice(0,10) || '9999-12-31'));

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
              {priceBasisOverlaps.length > 0 && <p className="notice" role="status" style={{ gridColumn: '1 / -1' }}>This period overlaps {priceBasisOverlaps.length} saved period(s). V101 allows overlaps; the record with the latest start date applies.</p>}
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
                Reason / note *
                <input type="text" required value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. supplier price circular dated 01-Dec" maxLength={500} />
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
                  <th>Edit</th>
                  <th>Effective from</th>
                  <th>Effective to</th>
                  <th>Month</th>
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
                    <td><button type="button" className="secondary-action-btn" onClick={() => editPrice(r)}>Edit</button></td>
                    <td>{fmtDate(r.effectiveFrom)}</td>
                    <td>{r.effectiveTo ? fmtDate(r.effectiveTo) : '—'}</td>
                    <td>{fmtMonth(r.effectiveFrom)}</td>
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

      <section className="content-card" style={{ marginTop: 18 }}>
        <div className="section-heading"><div><h2>Fuel price history</h2><p className="page-subtitle">Monthly effective dated benchmark prices. Dates include both endpoints; when ranges overlap, the latest start date wins; a gap uses the latest earlier record.</p></div></div>
        <form onSubmit={saveFuelPrice} className="master-form">
          <label>Fuel<select required value={fuelForm.fuelId} onChange={e => setFuelForm({ ...fuelForm, fuelId: e.target.value })}><option value="" disabled>Select fuel</option>{fuels.map(f => <option key={f.id} value={f.id}>{f.name} (₹/{f.unit})</option>)}</select></label>
          <label>Effective from<input type="date" required value={fuelForm.effectiveFrom} onChange={e => setFuelForm({ ...fuelForm, effectiveFrom: e.target.value })} /></label>
          <label>Effective to<input type="date" min={fuelForm.effectiveFrom} value={fuelForm.effectiveTo} onChange={e => setFuelForm({ ...fuelForm, effectiveTo: e.target.value })} /></label>
          <label>Benchmark price<input type="number" min="0" step="0.0001" required value={fuelForm.price} onChange={e => setFuelForm({ ...fuelForm, price: e.target.value })} /></label>
          <label>Adder<input type="number" min="0" step="0.0001" required value={fuelForm.adder} onChange={e => setFuelForm({ ...fuelForm, adder: e.target.value })} /></label>
          <label>Source / invoice<input maxLength={255} value={fuelForm.source} onChange={e => setFuelForm({ ...fuelForm, source: e.target.value })} /></label>
          <div className="form-actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : editingFuelId ? 'Save fuel price' : 'Add fuel price'}</button>{editingFuelId && <button type="button" onClick={() => { setEditingFuelId(null); setFuelForm({ ...fuelForm, fuelId: '', price: '', source: '', effectiveTo: '' }); }}>Cancel</button>}</div>
        </form>
        <div className="table-scroll" style={{ marginTop: 14 }}><table className="user-table"><thead><tr><th>Edit</th><th>Fuel</th><th>From</th><th>To</th><th>Price</th><th>Adder</th><th>Source</th></tr></thead><tbody>{fuelPrices.map(row => <tr key={row.id}><td><button type="button" className="secondary-action-btn" onClick={() => { setEditingFuelId(row.id); setFuelForm({ fuelId: row.fuelId, effectiveFrom: row.effectiveFrom.slice(0,10), effectiveTo: row.effectiveTo?.slice(0,10) ?? '', price: row.price, adder: row.adder, currency: row.currency, source: row.source ?? '' }); }}>Edit</button></td><td>{row.fuel.name}</td><td>{fmtDate(row.effectiveFrom)}</td><td>{row.effectiveTo ? fmtDate(row.effectiveTo) : 'Until changed'}</td><td>{row.currency} {fmt2(row.price)}</td><td>{fmt2(row.adder)}</td><td>{row.source ?? '—'}</td></tr>)}{fuelPrices.length === 0 && <tr><td colSpan={7}>No fuel price history configured.</td></tr>}</tbody></table></div>
      </section>

      <section className="content-card" style={{ marginTop: 18 }}>
        <div className="section-heading"><div><h2>Retail Business price list</h2><p className="page-subtitle">Admin-only cylinder price, discount and margin history. Inclusive dates; where ranges overlap, latest start wins and gaps fall back to the latest earlier price. Values are not exposed to Manager or Member.</p></div></div>
        <form onSubmit={saveRetailPrice} className="master-form">
          <label>Business type<input required maxLength={100} value={retailForm.businessType} onChange={e => setRetailForm({ ...retailForm, businessType: e.target.value })} /></label>
          <label>Cylinder type<select required value={retailForm.cylinderType} onChange={e => setRetailForm({ ...retailForm, cylinderType: e.target.value })}>{['17 kg','19 kg','21 kg','33 kg','35 kg','47.5 kg'].map(x => <option key={x}>{x}</option>)}</select></label>
          <label>Brand<input maxLength={100} value={retailForm.brand} onChange={e => setRetailForm({ ...retailForm, brand: e.target.value })} /></label>
          <label>Effective from<input type="date" required value={retailForm.effectiveFrom} onChange={e => setRetailForm({ ...retailForm, effectiveFrom: e.target.value })} /></label>
          <label>Effective to<input type="date" min={retailForm.effectiveFrom} value={retailForm.effectiveTo} onChange={e => setRetailForm({ ...retailForm, effectiveTo: e.target.value })} /></label>
          <label>Our price incl. GST (₹)<input type="number" required min="0" step="0.0001" value={retailForm.priceInclGst} onChange={e => setRetailForm({ ...retailForm, priceInclGst: e.target.value })} /></label>
          <label>Discount we offer (₹/cylinder)<input type="number" required min="0" step="0.0001" value={retailForm.discount} onChange={e => setRetailForm({ ...retailForm, discount: e.target.value })} /></label>
          <label>Our margin (₹/cylinder)<input type="number" required min="0" step="0.0001" value={retailForm.margin} onChange={e => setRetailForm({ ...retailForm, margin: e.target.value })} /></label>
          {retailOverlaps.length > 0 && <p className="notice" role="status" style={{ gridColumn: '1 / -1' }}>This overlaps {retailOverlaps.length} saved {retailForm.cylinderType} period(s); the latest start date will apply.</p>}
          <div className="form-actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : editingRetailId ? 'Save changes' : 'Add retail price'}</button>{editingRetailId && <button type="button" onClick={() => { setEditingRetailId(null); setRetailForm({ ...retailForm, priceInclGst: '', margin: '' }); }}>Cancel edit</button>}</div>
        </form>
        <div className="table-scroll" style={{ marginTop: 14 }}><table className="user-table"><thead><tr><th>Edit</th><th>Business</th><th>Cylinder</th><th>Brand</th><th>From</th><th>To</th><th>Our price incl. GST</th><th>Discount</th><th>Our margin / cylinder</th></tr></thead><tbody>{retailPrices.map(row => <tr key={row.id}><td><button type="button" className="secondary-action-btn" onClick={() => { setEditingRetailId(row.id); setRetailForm({ businessType: row.businessType, cylinderType: row.cylinderType, brand: row.brand ?? '', effectiveFrom: row.effectiveFrom.slice(0,10), effectiveTo: row.effectiveTo?.slice(0,10) ?? '', priceInclGst: row.priceInclGst, discount: row.discount, margin: row.margin ?? '' }); }}>Edit</button></td><td>{row.businessType}</td><td>{row.cylinderType}</td><td>{row.brand ?? '—'}</td><td>{fmtDate(row.effectiveFrom)}</td><td>{row.effectiveTo ? fmtDate(row.effectiveTo) : 'Until changed'}</td><td>₹{fmt2(row.priceInclGst)}</td><td>₹{fmt2(row.discount)}</td><td>₹{fmt2(row.margin ?? '0')}</td></tr>)}{retailPrices.length === 0 && <tr><td colSpan={9}>No retail prices configured. Add approved values to enable Retail calculations.</td></tr>}</tbody></table></div>
      </section>

      <section className="content-card" style={{ marginTop: 18 }}>
        <div className="section-heading">
          <div><h2>Follow-up cadence parameters</h2><p className="page-subtitle">Set an interval in days by lead type and stage. Saving affects follow-ups created after the change; existing pending dates and completed history stay unchanged.</p></div>
        </div>
        {FOLLOW_UP_TYPES.map(([leadType, label]) => (
          <div key={leadType} style={{ marginBottom: 24 }}>
            <h3 style={{ margin: '10px 0' }}>{label}</h3>
            <div className="table-scroll"><table className="user-table">
              <thead><tr><th>Lead stage</th><th>Cadence enabled</th><th>Interval (days)</th></tr></thead>
              <tbody>{FOLLOW_UP_STAGES.map(([stage, stageLabel]) => {
                const row = getFollowUpParameter(leadType, stage);
                return <tr key={stage}>
                  <td>{stageLabel}</td>
                  <td><input aria-label={`${label} ${stageLabel} cadence enabled`} type="checkbox" checked={row.enabled} onChange={e => changeFollowUpParameter(leadType, stage, { enabled: e.target.checked })} /></td>
                  <td><input aria-label={`${label} ${stageLabel} interval days`} type="number" min="1" max="3650" step="1" value={row.offsetDays ?? ''} onChange={e => changeFollowUpParameter(leadType, stage, { offsetDays: e.target.value === '' ? null : Number(e.target.value) })} /></td>
                </tr>;
              })}</tbody>
            </table></div>
          </div>
        ))}
        <div className="form-actions"><button type="button" onClick={() => void saveFollowUpParameters()} disabled={savingFollowUps}>{savingFollowUps ? 'Saving…' : 'Save follow-up parameters'}</button></div>
      </section>
    </div>
  );
}
