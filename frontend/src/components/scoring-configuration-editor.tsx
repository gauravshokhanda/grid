'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type Band = { min: string; points: number };
type Rubric = {
  sizeLabel: 'volume' | 'heatLoad';
  size: { weight: number; bands: Band[]; positivePoints: number; emptyPoints: number };
  saving: { weight: number; bands: Band[]; positivePoints: number; emptyPoints: number };
  fuelFit: { weight: number; points: Record<string, number> };
  contact: { weight: number; basePoints: Record<string, number>; mobileBonus: number; emailBonus: number };
  stage: { weight: number; points: Record<string, number> };
  priority: { high: number; medium: number };
};
type ConfigResponse = { leadType: 'INDUSTRIAL' | 'TEAAS'; rubric: Rubric; updatedAt: string | null; persisted: boolean };
const FUEL_LABELS: Record<string, string> = { TYRE_OIL: 'Tyre oil', FO: 'FO', LDO: 'LDO', HSD_SKO: 'HSD / SKO', COAL_BIOMASS: 'Coal / biomass', UNKNOWN: 'Unknown', ALREADY_GAS: 'Already gas' };
const CONTACT_LABELS: Record<string, string> = { DECISION_MAKER: 'Decision maker', MANAGER_ENGINEER: 'Manager / engineer', UNKNOWN: 'Unknown' };
const STAGE_LABELS: Record<string, string> = { NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', SITE_SURVEY: 'Site Survey', PROPOSAL_SENT: 'Proposal Sent', NEGOTIATION: 'Negotiation', WON: 'Won', ON_HOLD: 'On Hold', LOST: 'Lost' };

export function ScoringConfigurationEditor({ leadType }: { leadType: 'INDUSTRIAL' | 'TEAAS' }) {
  const session = useAppSession();
  const [saved, setSaved] = useState<ConfigResponse | null>(null);
  const [rubric, setRubric] = useState<Rubric | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true); setError('');
    try {
      const config = await apiRequest<ConfigResponse>(`/leads/scoring-parameters/${leadType}`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      setSaved(config); setRubric(structuredClone(config.rubric));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load scoring configuration.'); }
    finally { setLoading(false); }
  }, [session, leadType]);
  useEffect(() => { void load(); }, [load]);

  function setTop<K extends keyof Rubric>(key: K, value: Rubric[K]) { setRubric(current => current ? { ...current, [key]: value } : current); }
  function updateBand(category: 'size' | 'saving', index: number, key: keyof Band, value: string) {
    if (!rubric) return;
    const bands = rubric[category].bands.map((band, i) => i === index ? { ...band, [key]: key === 'points' ? Number(value) : value } : band);
    setTop(category, { ...rubric[category], bands });
  }
  function updateMap(category: 'fuelFit' | 'stage', key: string, value: string) {
    if (!rubric) return;
    const field = category === 'fuelFit' ? 'points' : 'points';
    setTop(category, { ...rubric[category], [field]: { ...rubric[category][field], [key]: Number(value) } });
  }
  async function save() {
    if (!session || !saved || !rubric) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest<{ updatedAt: string; leadsRescored: number; outcome: string }>(`/leads/scoring-parameters/${leadType}`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ rubric, ...(saved.updatedAt ? { expectedUpdatedAt: saved.updatedAt } : {}) }),
      });
      setNotice(result.outcome === 'NO_CHANGE' ? 'Configuration is unchanged; no leads required re-scoring.' : `Configuration saved. ${result.leadsRescored} active ${leadType === 'TEAAS' ? 'TEaaS' : 'Industrial'} lead(s) re-scored successfully.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save scoring configuration.'); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="content-card" role="status">Loading {leadType === 'TEAAS' ? 'TEaaS' : 'Industrial'} scoring parameters…</div>;
  if (!rubric || !saved) return <div className="content-card"><div className="notice error-notice" role="alert">{error || 'Scoring configuration is unavailable.'}</div><button type="button" onClick={() => void load()}>Retry</button></div>;
  const measure = rubric.sizeLabel === 'heatLoad' ? 'Heat load (kcal/month)' : 'LPG volume (kg/month)';
  const maxPoints = (key: 'size' | 'saving' | 'fuelFit' | 'contact' | 'stage') => rubric[key].weight;
  const bandTable = (category: 'size' | 'saving', title: string, unit: string) => <div className="content-card" key={category}>
    <div className="section-heading"><div><h3>{title}</h3><p className="page-subtitle">Enter minimum thresholds in descending order. Category weightages must total 100.</p></div><label>Weightage<input type="number" min="0" max="100" step="1" value={rubric[category].weight} onChange={e => setTop(category, { ...rubric[category], weight: Number(e.target.value) })} /></label></div>
    <div className="table-wrap"><table><thead><tr><th>Minimum {unit}</th><th>Points</th></tr></thead><tbody>{rubric[category].bands.map((band, index) => <tr key={`${category}-${index}`}><td><input aria-label={`${title} minimum ${index + 1}`} type="number" min="0" step="any" value={band.min} onChange={e => updateBand(category,index,'min',e.target.value)} /></td><td><input aria-label={`${title} points ${index + 1}`} type="number" min="0" max={maxPoints(category)} step="1" value={band.points} onChange={e => updateBand(category,index,'points',e.target.value)} /></td></tr>)}</tbody></table></div>
    <div className="master-form" style={{ marginTop: 12 }}><label>Positive below all thresholds<input type="number" min="0" max={maxPoints(category)} value={rubric[category].positivePoints} onChange={e => setTop(category,{...rubric[category],positivePoints:Number(e.target.value)})} /></label><label>Zero / missing value<input type="number" min="0" max={maxPoints(category)} value={rubric[category].emptyPoints} onChange={e => setTop(category,{...rubric[category],emptyPoints:Number(e.target.value)})} /></label></div>
  </div>;

  return <section className="admin-scoring-config">
    <header className="section-heading"><div><h2>{leadType === 'TEAAS' ? 'TEaaS scoring rubric' : 'Industrial scoring rubric'}</h2><p className="page-subtitle">Saving recalculates every active lead of this type in one transaction. Existing calculation history is retained.</p></div>{saved.persisted && <small>Last saved {saved.updatedAt ? new Date(saved.updatedAt).toLocaleString('en-IN') : ''}</small>}</header>
    {(error || notice) && <div className={`notice ${error ? 'error-notice' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    {!saved.persisted && <div className="notice" role="status">Using the confirmed V101 scoring values. Saving creates a persisted configuration and re-scores active leads.</div>}
    {bandTable('size', leadType === 'TEAAS' ? 'Heat load' : 'Volume', measure)}
    {bandTable('saving', 'Monthly customer saving', '₹')}
    <div className="content-card"><div className="section-heading"><div><h3>Fuel fit points</h3></div><label>Weightage<input type="number" min="0" max="100" value={rubric.fuelFit.weight} onChange={e=>setTop('fuelFit',{...rubric.fuelFit,weight:Number(e.target.value)})}/></label></div><div className="master-form">{Object.entries(rubric.fuelFit.points).map(([key,value])=><label key={key}>{FUEL_LABELS[key]??key}<input type="number" min="0" max={rubric.fuelFit.weight} value={value} onChange={e=>updateMap('fuelFit',key,e.target.value)}/></label>)}</div></div>
    <div className="content-card"><div className="section-heading"><div><h3>Contact quality</h3></div><label>Weightage<input type="number" min="0" max="100" value={rubric.contact.weight} onChange={e=>setTop('contact',{...rubric.contact,weight:Number(e.target.value)})}/></label></div><div className="master-form">{Object.entries(rubric.contact.basePoints).map(([key,value])=><label key={key}>{CONTACT_LABELS[key]??key}<input type="number" min="0" max={rubric.contact.weight} value={value} onChange={e=>setTop('contact',{...rubric.contact,basePoints:{...rubric.contact.basePoints,[key]:Number(e.target.value)}})}/></label>)}<label>Mobile bonus<input type="number" min="0" max={rubric.contact.weight} value={rubric.contact.mobileBonus} onChange={e=>setTop('contact',{...rubric.contact,mobileBonus:Number(e.target.value)})}/></label><label>Email bonus<input type="number" min="0" max={rubric.contact.weight} value={rubric.contact.emailBonus} onChange={e=>setTop('contact',{...rubric.contact,emailBonus:Number(e.target.value)})}/></label></div></div>
    <div className="content-card"><div className="section-heading"><div><h3>Lead stage points</h3></div><label>Weightage<input type="number" min="0" max="100" value={rubric.stage.weight} onChange={e=>setTop('stage',{...rubric.stage,weight:Number(e.target.value)})}/></label></div><div className="master-form">{Object.entries(rubric.stage.points).map(([key,value])=><label key={key}>{STAGE_LABELS[key]??key}<input type="number" min="0" max={rubric.stage.weight} value={value} onChange={e=>updateMap('stage',key,e.target.value)}/></label>)}</div></div>
    <div className="content-card"><div className="section-heading"><div><h3>Priority classification</h3></div></div><div className="master-form"><label>High priority at or above<input type="number" min="1" max="100" value={rubric.priority.high} onChange={e=>setTop('priority',{...rubric.priority,high:Number(e.target.value)})}/></label><label>Medium priority at or above<input type="number" min="0" max="99" value={rubric.priority.medium} onChange={e=>setTop('priority',{...rubric.priority,medium:Number(e.target.value)})}/></label></div><p className="page-subtitle">Total category weightages: {rubric.size.weight + rubric.saving.weight + rubric.fuelFit.weight + rubric.contact.weight + rubric.stage.weight} / 100</p></div>
    <div className="form-actions"><button type="button" disabled={busy} onClick={()=>{setRubric(structuredClone(saved.rubric));setError('');setNotice('');}}>Cancel</button><button type="button" disabled={busy} onClick={()=>void save()}>{busy ? 'Saving and re-scoring…' : 'Save and re-score leads'}</button></div>
  </section>;
}
