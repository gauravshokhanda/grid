'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';

type PlantType = { id: string; name: string; extended: boolean; enabled: boolean; _count: { equipment: number } };
type Equipment = { id: string; name: string; category: string | null; typicalCurrentFuel: string | null; gasSideChange: string | null; active: boolean; _count: { plantMappings: number } };
type Fuel = { id: string; name: string; group: string; unit: string; description: string | null; estimated: boolean; ncvKcalPerUnit: string | null; density: string | null; combustionEfficiency: string | null; kgLpgPerUnit: string | null; co2KgPerUnit: string | null; active: boolean };
type Mapping = { id: string; sortOrder: number; plantType: { id: string; name: string }; equipment: { id: string; name: string } };
type Tab = 'plant-types' | 'equipment' | 'fuels' | 'plant-equipment';
type FormValues = Record<string, string | boolean>;
const empty: Record<Tab, FormValues> = {
  'plant-types': { name: '', extended: false, enabled: true },
  equipment: { name: '', category: '', typicalCurrentFuel: '', gasSideChange: '', active: true },
  fuels: { name: '', group: 'LIQUID', unit: '', description: '', estimated: false, ncvKcalPerUnit: '', density: '', combustionEfficiency: '', kgLpgPerUnit: '', co2KgPerUnit: '', active: true },
  'plant-equipment': { plantTypeId: '', equipmentId: '', sortOrder: '0' },
};
const tabs: Array<{ id: Tab; label: string }> = [{ id: 'plant-types', label: 'Plant types' }, { id: 'equipment', label: 'Equipment' }, { id: 'fuels', label: 'Fuels' }, { id: 'plant-equipment', label: 'Plant ↔ equipment' }];

export default function AdminMastersPage() {
  const session = useAppSession();
  const [tab, setTab] = useState<Tab>('plant-types');
  const [plants, setPlants] = useState<PlantType[]>([]); const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [fuels, setFuels] = useState<Fuel[]>([]); const [mappings, setMappings] = useState<Mapping[]>([]);
  const [form, setForm] = useState<FormValues>(empty['plant-types']); const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    try {
      const [plantRows, equipmentRows, fuelRows, mappingRows] = await Promise.all([
        apiRequest<PlantType[]>('/admin/masters/plant-types', { headers }),
        apiRequest<Equipment[]>('/admin/masters/equipment', { headers }),
        apiRequest<Fuel[]>('/admin/masters/fuels', { headers }),
        apiRequest<Mapping[]>('/admin/masters/plant-equipment', { headers }),
      ]);
      setPlants(plantRows); setEquipment(equipmentRows); setFuels(fuelRows); setMappings(mappingRows);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load Admin Masters.'); }
  }, [session]);
  useEffect(() => { void load(); }, [load]);

  function selectTab(next: Tab) { setTab(next); setEditing(null); setForm(empty[next]); setError(''); setNotice(''); }
  function beginEdit(row: PlantType | Equipment | Fuel) {
    setEditing(row.id); setError(''); setNotice('');
    if (tab === 'plant-types') { const item = row as PlantType; setForm({ name: item.name, extended: item.extended, enabled: item.enabled }); }
    if (tab === 'equipment') { const item = row as Equipment; setForm({ name: item.name, category: item.category ?? '', typicalCurrentFuel: item.typicalCurrentFuel ?? '', gasSideChange: item.gasSideChange ?? '', active: item.active }); }
    if (tab === 'fuels') { const item = row as Fuel; setForm({ name: item.name, group: item.group, unit: item.unit, description: item.description ?? '', estimated: item.estimated, ncvKcalPerUnit: item.ncvKcalPerUnit ?? '', density: item.density ?? '', combustionEfficiency: item.combustionEfficiency ?? '', kgLpgPerUnit: item.kgLpgPerUnit ?? '', co2KgPerUnit: item.co2KgPerUnit ?? '', active: item.active }); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!session) return;
    setBusy(true); setError(''); setNotice('');
    const path = `/admin/masters/${tab}${editing ? `/${editing}` : ''}`;
    const payload: Record<string, unknown> = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''));
    if (tab === 'plant-equipment') payload.sortOrder = Number(form.sortOrder || 0);
    try {
      await apiRequest(path, { method: editing ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify(payload) });
      setNotice(editing ? 'Master record saved.' : 'Master record created.'); setEditing(null); setForm(empty[tab]); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save master record.'); }
    finally { setBusy(false); }
  }

  async function unlinkMapping(row: Mapping) {
    if (!session || !window.confirm(`Remove the ${row.plantType.name} ↔ ${row.equipment.name} mapping?`)) return;
    setError(''); setNotice('');
    try {
      await apiRequest(`/admin/masters/plant-equipment/${row.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${session.accessToken}` } });
      setNotice('Plant/equipment mapping removed and recorded in System Activity.'); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to remove mapping.'); }
  }

  const field = (key: string, label: string, kind: 'text' | 'number' | 'checkbox' | 'select' = 'text', options?: string[]) => <label key={key} className={kind === 'checkbox' ? 'master-check' : ''}>{kind === 'checkbox' ? <><input type="checkbox" checked={Boolean(form[key])} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />{label}</> : <>{label}{kind === 'select' ? <select required={key === 'group'} value={String(form[key] ?? '')} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>{options?.map((option) => <option key={option} value={option}>{option}</option>)}</select> : <input required={['name', 'unit'].includes(key)} type={kind === 'number' ? 'number' : 'text'} step={kind === 'number' ? 'any' : undefined} value={String(form[key] ?? '')} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}</>}</label>;

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>Masters</h1><p className="page-subtitle">Manage the source lists used by lead forms and estimates.</p></div></header>
    {(error || notice) && <div className={`notice ${error ? 'error-notice' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    <div className="master-tabs" role="tablist" aria-label="Master categories">{tabs.map((item) => <button type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'selected' : ''} key={item.id} onClick={() => selectTab(item.id)}>{item.label}</button>)}</div>
    {tab !== 'plant-equipment' ? <>
      <section className="content-card master-edit-card"><div className="section-heading"><div><h2>{editing ? 'Edit record' : `Add ${tabs.find((item) => item.id === tab)?.label.toLowerCase()}`}</h2><p>Changes are recorded in System Activity.</p></div>{editing && <button type="button" className="secondary-button" onClick={() => { setEditing(null); setForm(empty[tab]); }}>Cancel</button>}</div>
        <form className="master-form" onSubmit={(event) => void save(event)}>
          {tab === 'plant-types' && <>{field('name', 'Plant type')}{field('extended', 'Extended category', 'checkbox')}{field('enabled', 'Enabled', 'checkbox')}</>}
          {tab === 'equipment' && <>{field('name', 'Equipment name')}{field('category', 'Category')}{field('typicalCurrentFuel', 'Typical current fuel')}{field('gasSideChange', 'Gas-side change')}{field('active', 'Active', 'checkbox')}</>}
          {tab === 'fuels' && <>{field('name', 'Fuel name')}{field('group', 'Fuel group', 'select', ['LIQUID', 'SOLID', 'ELECTRICITY', 'GASEOUS', 'OTHER'])}{field('unit', 'Unit')}{field('description', 'Description')}{field('ncvKcalPerUnit', 'NCV per unit', 'number')}{field('density', 'Density', 'number')}{field('combustionEfficiency', 'Combustion efficiency', 'number')}{field('kgLpgPerUnit', 'kg LPG per unit', 'number')}{field('co2KgPerUnit', 'CO₂ kg per unit', 'number')}{field('estimated', 'Estimated value', 'checkbox')}{field('active', 'Active', 'checkbox')}</>}
          <div className="form-actions"><button disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save changes' : 'Add record'}</button></div>
        </form>
      </section>
      <section className="content-card master-list-card"><div className="section-heading"><div><h2>{tabs.find((item) => item.id === tab)?.label}</h2><p>Active and inactive values from MySQL.</p></div></div>
        <div className="table-scroll"><table className="user-table"><thead><tr>{tab === 'plant-types' ? <><th>Name</th><th>Equipment links</th><th>Extended</th><th>Status</th><th>Actions</th></> : tab === 'equipment' ? <><th>Name</th><th>Category</th><th>Plant links</th><th>Status</th><th>Actions</th></> : <><th>Name</th><th>Group</th><th>Unit</th><th>kg LPG / unit</th><th>Status</th><th>Actions</th></>}</tr></thead><tbody>
          {tab === 'plant-types' && plants.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row._count.equipment}</td><td>{row.extended ? 'Yes' : 'No'}</td><td><span className={`status-pill ${row.enabled ? 'status-good' : ''}`}>{row.enabled ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => beginEdit(row)}>Edit</button></td></tr>)}
          {tab === 'equipment' && equipment.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.category ?? '—'}</td><td>{row._count.plantMappings}</td><td><span className={`status-pill ${row.active ? 'status-good' : ''}`}>{row.active ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => beginEdit(row)}>Edit</button></td></tr>)}
          {tab === 'fuels' && fuels.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.group}</td><td>{row.unit}</td><td>{row.kgLpgPerUnit ?? '—'}</td><td><span className={`status-pill ${row.active ? 'status-good' : ''}`}>{row.active ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => beginEdit(row)}>Edit</button></td></tr>)}
        </tbody></table></div>
      </section>
    </> : <>
      <section className="content-card master-edit-card"><div className="section-heading"><div><h2>Link a plant type and equipment</h2><p>Choose existing values. Existing lead records remain unchanged.</p></div></div><form className="master-form" onSubmit={(event) => void save(event)}>
        <label>Plant type<select required value={String(form.plantTypeId)} onChange={(e) => setForm({ ...form, plantTypeId: e.target.value })}><option value="">Select plant type</option>{plants.filter((item) => item.enabled).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Equipment<select required value={String(form.equipmentId)} onChange={(e) => setForm({ ...form, equipmentId: e.target.value })}><option value="">Select equipment</option>{equipment.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {field('sortOrder', 'Display order', 'number')}<div className="form-actions"><button disabled={busy} type="submit">{busy ? 'Saving…' : 'Create mapping'}</button></div>
      </form></section>
      <section className="content-card master-list-card"><div className="section-heading"><div><h2>Plant/equipment mappings</h2><p>{mappings.length} existing mappings</p></div></div><div className="table-scroll"><table className="user-table"><thead><tr><th>Plant type</th><th>Equipment</th><th>Order</th><th>Actions</th></tr></thead><tbody>{mappings.map((row) => <tr key={row.id}><td>{row.plantType.name}</td><td>{row.equipment.name}</td><td>{row.sortOrder}</td><td><button className="text-button danger-button" type="button" onClick={() => void unlinkMapping(row)}>Remove link</button></td></tr>)}</tbody></table></div></section>
    </>}
  </div>;
}
