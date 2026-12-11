'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { useAppSession } from '@/components/app-shell';

type PlantType = { id: string; name: string; extended: boolean; enabled: boolean; _count: { equipment: number } };
type Equipment = { id: string; name: string; category: string | null; typicalCurrentFuel: string | null; gasSideChange: string | null; active: boolean; _count: { plantMappings: number } };
type Fuel = { id: string; name: string; group: string; unit: string; description: string | null; estimated: boolean; ncvKcalPerUnit: string | null; density: string | null; combustionEfficiency: string | null; kgLpgPerUnit: string | null; co2KgPerUnit: string | null; active: boolean };
type Mapping = { id: string; sortOrder: number; active: boolean; plantType: { id: string; name: string; enabled?: boolean }; equipment: { id: string; name: string; active?: boolean } };
type Industry = { id: string; name: string; active: boolean };
type IndustryMapping = { id: string; sortOrder: number; active: boolean; industryType: Industry; equipment: Equipment };
type Tab = 'plant-types' | 'equipment' | 'fuels' | 'plant-equipment' | 'industry-equipment';
type FormValues = Record<string, string | boolean>;
const empty: Record<Tab, FormValues> = {
  'plant-types': { name: '', extended: false, enabled: true },
  equipment: { name: '', category: '', typicalCurrentFuel: '', gasSideChange: '', active: true },
  fuels: { name: '', group: 'LIQUID', unit: '', description: '', estimated: false, ncvKcalPerUnit: '', density: '', combustionEfficiency: '', kgLpgPerUnit: '', co2KgPerUnit: '', active: true },
  'plant-equipment': { plantTypeId: '', equipmentId: '', sortOrder: '0' },
  'industry-equipment': { industryTypeId: '', equipmentId: '', sortOrder: '0' },
};
const tabs: Array<{ id: Tab; label: string }> = [{ id: 'plant-types', label: 'Plant types' }, { id: 'equipment', label: 'Equipment' }, { id: 'fuels', label: 'Fuels' }, { id: 'plant-equipment', label: 'Plant ↔ equipment' }, { id: 'industry-equipment', label: 'Industry ↔ equipment' }];

export default function AdminMastersPage() {
  const session = useAppSession();
  const [tab, setTab] = useState<Tab>('plant-types');
  const [plants, setPlants] = useState<PlantType[]>([]); const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [fuels, setFuels] = useState<Fuel[]>([]); const [mappings, setMappings] = useState<Mapping[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]); const [industryMappings, setIndustryMappings] = useState<IndustryMapping[]>([]);
  const [form, setForm] = useState<FormValues>(empty['plant-types']); const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false); const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    try {
      const [plantRows, equipmentRows, fuelRows, mappingRows, industryRows, industryMappingRows] = await Promise.all([
        apiRequest<PlantType[]>('/admin/masters/plant-types', { headers }),
        apiRequest<Equipment[]>('/admin/masters/equipment', { headers }),
        apiRequest<Fuel[]>('/admin/masters/fuels', { headers }),
        apiRequest<Mapping[]>('/admin/masters/plant-equipment', { headers }),
        apiRequest<Industry[]>('/admin/masters/industry-types', { headers }),
        apiRequest<IndustryMapping[]>('/admin/masters/industry-equipment', { headers }),
      ]);
      setPlants(plantRows); setEquipment(equipmentRows); setFuels(fuelRows); setMappings(mappingRows); setIndustries(industryRows); setIndustryMappings(industryMappingRows);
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

  function beginMappingEdit(row: Mapping | IndustryMapping, kind: 'plant-equipment' | 'industry-equipment') {
    setTab(kind); setEditing(row.id); setError(''); setNotice('');
    setForm(kind === 'plant-equipment'
      ? { plantTypeId: (row as Mapping).plantType.id, equipmentId: row.equipment.id, sortOrder: String(row.sortOrder) }
      : { industryTypeId: (row as IndustryMapping).industryType.id, equipmentId: row.equipment.id, sortOrder: String(row.sortOrder) });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!session) return;
    setBusy(true); setError(''); setNotice('');
    const path = `/admin/masters/${tab}${editing ? `/${editing}` : ''}`;
    const payload: Record<string, unknown> = Object.fromEntries(Object.entries(form).filter(([, value]) => value !== ''));
    if (tab === 'plant-equipment' || tab === 'industry-equipment') {
      payload.sortOrder = Number(form.sortOrder || 0);
      if (editing) { const order = payload.sortOrder; Object.keys(payload).forEach(key => delete payload[key]); payload.sortOrder = order; }
    }
    try {
      await apiRequest(path, { method: editing ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify(payload) });
      setNotice(editing ? 'Master record saved.' : 'Master record created.'); setEditing(null); setForm(empty[tab]); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save master record.'); }
    finally { setBusy(false); }
  }

  async function toggleMapping(row: Mapping | IndustryMapping, kind: 'plant-equipment' | 'industry-equipment') {
    if (!session) return;
    const relation = kind === 'plant-equipment' ? (row as Mapping).plantType : (row as IndustryMapping).industryType;
    setError(''); setNotice('');
    try {
      await apiRequest(`/admin/masters/${kind}/${row.id}`, { method: 'PATCH', headers: { Authorization: `Bearer ${session.accessToken}` }, body: JSON.stringify({ active: !row.active }) });
      setNotice(`${relation.name}/equipment mapping ${row.active ? 'deactivated' : 'activated'} and recorded in System Activity.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update mapping.'); }
  }

  const field = (key: string, label: string, kind: 'text' | 'number' | 'checkbox' | 'select' = 'text', options?: string[]) => <label key={key} className={kind === 'checkbox' ? 'master-check' : ''}>{kind === 'checkbox' ? <><input type="checkbox" checked={Boolean(form[key])} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />{label}</> : <>{label}{kind === 'select' ? <select required={key === 'group'} value={String(form[key] ?? '')} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>{options?.map((option) => <option key={option} value={option}>{option}</option>)}</select> : <input required={['name', 'unit'].includes(key)} type={kind === 'number' ? 'number' : 'text'} step={kind === 'number' ? 'any' : undefined} value={String(form[key] ?? '')} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}</>}</label>;

  return <div className="page-content">
    <header className="page-header"><div><p className="eyebrow">ADMINISTRATION</p><h1>Masters</h1><p className="page-subtitle">Manage the source lists used by lead forms and estimates.</p></div></header>
    {(error || notice) && <div className={`notice ${error ? 'error-notice' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</div>}
    <div className="master-tabs" role="tablist" aria-label="Master categories">{tabs.map((item) => <button type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'selected' : ''} key={item.id} onClick={() => selectTab(item.id)}>{item.label}</button>)}</div>
    <label className="master-search">Search {tabs.find((item) => item.id === tab)?.label.toLowerCase()}<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name…" /></label>
    {tab === 'plant-types' || tab === 'equipment' || tab === 'fuels' ? <>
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
          {tab === 'plant-types' && plants.filter((row) => row.name.toLowerCase().includes(search.toLowerCase())).map((row) => <tr key={row.id}><td>{row.name}</td><td>{row._count.equipment}</td><td>{row.extended ? 'Yes' : 'No'}</td><td><span className={`status-pill ${row.enabled ? 'status-good' : ''}`}>{row.enabled ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => beginEdit(row)}>Edit</button></td></tr>)}
          {tab === 'equipment' && equipment.filter((row) => row.name.toLowerCase().includes(search.toLowerCase())).map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.category ?? '—'}</td><td>{row._count.plantMappings}</td><td><span className={`status-pill ${row.active ? 'status-good' : ''}`}>{row.active ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => beginEdit(row)}>Edit</button></td></tr>)}
          {tab === 'fuels' && fuels.filter((row) => row.name.toLowerCase().includes(search.toLowerCase())).map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.group}</td><td>{row.unit}</td><td>{row.kgLpgPerUnit ?? '—'}</td><td><span className={`status-pill ${row.active ? 'status-good' : ''}`}>{row.active ? 'Active' : 'Inactive'}</span></td><td><button className="text-button" onClick={() => beginEdit(row)}>Edit</button></td></tr>)}
        </tbody></table></div>
      </section>
    </> : tab === 'plant-equipment' ? <>
      <section className="content-card master-edit-card"><div className="section-heading"><div><h2>{editing ? 'Edit plant/equipment mapping' : 'Link a plant type and equipment'}</h2><p>Choose existing values. Existing lead records remain unchanged.</p></div>{editing && <button type="button" className="secondary-button" onClick={() => { setEditing(null); setForm(empty[tab]); }}>Cancel</button>}</div><form className="master-form" onSubmit={(event) => void save(event)}>
        <label>Plant type<select disabled={!!editing} required value={String(form.plantTypeId)} onChange={(e) => setForm({ ...form, plantTypeId: e.target.value })}><option value="">Select plant type</option>{plants.filter((item) => item.enabled || item.id === form.plantTypeId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Equipment<select disabled={!!editing} required value={String(form.equipmentId)} onChange={(e) => setForm({ ...form, equipmentId: e.target.value })}><option value="">Select equipment</option>{equipment.filter((item) => item.active || item.id === form.equipmentId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {field('sortOrder', 'Display order', 'number')}<div className="form-actions"><button disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save mapping' : 'Create mapping'}</button></div>
      </form></section>
      <section className="content-card master-list-card"><div className="section-heading"><div><h2>Plant/equipment mappings</h2><p>{mappings.length} existing mappings</p></div></div><div className="table-scroll"><table className="user-table"><thead><tr><th>Plant type</th><th>Equipment</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>{mappings.filter((row) => `${row.plantType.name} ${row.equipment.name}`.toLowerCase().includes(search.toLowerCase())).map((row) => <tr key={row.id}><td>{row.plantType.name}</td><td>{row.equipment.name}</td><td>{row.sortOrder}</td><td>{row.active ? 'Active' : 'Inactive'}</td><td><button className="text-button" type="button" onClick={() => beginMappingEdit(row, 'plant-equipment')}>Edit</button> <button className="text-button" type="button" onClick={() => void toggleMapping(row, 'plant-equipment')}>{row.active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div></section>
    </> : <>
      <section className="content-card master-edit-card"><div className="section-heading"><div><h2>{editing ? 'Edit industry/equipment mapping' : 'Link an industry and equipment'}</h2><p>Choose active values; inactive mappings remain in the list for history.</p></div>{editing && <button type="button" className="secondary-button" onClick={() => { setEditing(null); setForm(empty[tab]); }}>Cancel</button>}</div><form className="master-form" onSubmit={(event) => void save(event)}>
        <label>Industry<select disabled={!!editing} required value={String(form.industryTypeId)} onChange={(e) => setForm({ ...form, industryTypeId: e.target.value })}><option value="">Select industry</option>{industries.filter((item) => item.active || item.id === form.industryTypeId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Equipment<select disabled={!!editing} required value={String(form.equipmentId)} onChange={(e) => setForm({ ...form, equipmentId: e.target.value })}><option value="">Select equipment</option>{equipment.filter((item) => item.active || item.id === form.equipmentId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {field('sortOrder', 'Display order', 'number')}<div className="form-actions"><button disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save mapping' : 'Create mapping'}</button></div>
      </form></section>
      <section className="content-card master-list-card"><div className="section-heading"><div><h2>Industry/equipment mappings</h2><p>{industryMappings.length} existing mappings</p></div></div><div className="table-scroll"><table className="user-table"><thead><tr><th>Industry</th><th>Equipment</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>{industryMappings.filter((row) => `${row.industryType.name} ${row.equipment.name}`.toLowerCase().includes(search.toLowerCase())).map((row) => <tr key={row.id}><td>{row.industryType.name}</td><td>{row.equipment.name}</td><td>{row.sortOrder}</td><td>{row.active ? 'Active' : 'Inactive'}</td><td><button className="text-button" type="button" onClick={() => beginMappingEdit(row, 'industry-equipment')}>Edit</button> <button className="text-button" type="button" onClick={() => void toggleMapping(row, 'industry-equipment')}>{row.active ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div></section>
    </>}
  </div>;
}
