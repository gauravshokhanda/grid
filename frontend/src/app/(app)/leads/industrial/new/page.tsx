'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type PlantType = { id: string; name: string; enabled: boolean };
type Fuel = { id: string; name: string; unit: string; group: string; kgLpgPerUnit: string | null };
type EquipmentOption = { id: string; name: string; category: string | null };
type Owner = { id: string; displayName: string };

type Contact = { name: string; designation: string; phone: string; email: string; isPrimary: boolean };

const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Delhi','Jammu & Kashmir','Ladakh','Puducherry','Chandigarh','Dadra & Nagar Haveli','Lakshadweep','Andaman & Nicobar'];
const MOBILITY = [{ value: '', label: 'Select…' }, { value: 'FIXED', label: 'Fixed' }, { value: 'PORTABLE', label: 'Portable / Mobile' }, { value: 'SEMI_PORTABLE', label: 'Semi-portable' }];
const SOURCES = ['Cold call', 'Walk-in', 'Referral', 'Website', 'Trade fair', 'Existing customer', 'Other'];

function emptyContact(): Contact { return { name: '', designation: '', phone: '', email: '', isPrimary: false }; }

export default function NewIndustrialLeadPage() {
  const session = useAppSession();
  const router = useRouter();
  const [plantTypes, setPlantTypes] = useState<PlantType[]>([]);
  const [fuels, setFuels] = useState<Fuel[]>([]);
  const [equipmentOptions, setEquipmentOptions] = useState<EquipmentOption[]>([]);
  const [equipmentJson, setEquipmentJson] = useState<string[]>([]);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([emptyContact()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Form state
  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [source, setSource] = useState('');
  const [remarks, setRemarks] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [plantTypeId, setPlantTypeId] = useState('');
  const [fuelId, setFuelId] = useState('');
  const [plantMobility, setPlantMobility] = useState('');
  const [dailyMin, setDailyMin] = useState('');
  const [dailyMax, setDailyMax] = useState('');
  const [dailyUnit, setDailyUnit] = useState('');
  const [hoursPerDay, setHoursPerDay] = useState('');
  const [workingDays, setWorkingDays] = useState('26');
  const [currentFuelPrice, setCurrentFuelPrice] = useState('');
  const [fuelNotes, setFuelNotes] = useState('');

  const loadOptions = useCallback(async () => {
    if (!session) return;
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    try {
      const [mastersRes, usersRes] = await Promise.all([
        apiRequest<{ plantTypes: PlantType[]; fuels: Fuel[] }>('/leads/industrial/master-options', { headers }),
        apiRequest<{ data: Owner[] }>('/auth/assignment-options?module=INDUSTRIAL_LEADS', { headers }).catch(() => ({ data: [] })),
      ]);
      setPlantTypes(mastersRes.plantTypes);
      setFuels(mastersRes.fuels);
      setOwners(usersRes.data ?? []);
      setOwnerId(session.user.id);
    } catch { /* non-fatal */ }
  }, [session]);

  useEffect(() => { void loadOptions(); }, [loadOptions]);

  useEffect(() => {
    if (!session || !plantTypeId) { setEquipmentOptions([]); return; }
    apiRequest<{ equipment: EquipmentOption[] }>(`/leads/industrial/master-options?plantTypeId=${encodeURIComponent(plantTypeId)}`, { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then(result => setEquipmentOptions(result.equipment)).catch(() => setEquipmentOptions([]));
  }, [session, plantTypeId]);

  // Auto-fill unit from selected fuel
  useEffect(() => {
    if (fuelId && !dailyUnit) {
      const f = fuels.find(f => f.id === fuelId);
      if (f) setDailyUnit(f.unit);
    }
  }, [fuelId, fuels, dailyUnit]);

  function updateContact(index: number, field: keyof Contact, value: string | boolean) {
    setContacts(prev => prev.map((c, i) => i === index ? { ...c, [field]: value } : c));
  }
  function addContact() { setContacts(prev => [...prev, emptyContact()]); }
  function removeContact(index: number) { setContacts(prev => prev.filter((_, i) => i !== index)); }
  function setPrimary(index: number) {
    setContacts(prev => prev.map((c, i) => ({ ...c, isPrimary: i === index })));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    if (!companyName.trim()) { setError('Company name is required.'); return; }

    const payload: Record<string, unknown> = {
      companyName: companyName.trim(),
      ...(city && { city: city.trim() }),
      ...(state && { state }),
      ...(address && { address: address.trim() }),
      ...(gstin && { gstin: gstin.trim() }),
      ...(source && { source }),
      ...(remarks && { remarks: remarks.trim() }),
      ...(ownerId && { ownerId }),
      ...(plantTypeId && { plantTypeId }),
      ...(equipmentJson.length > 0 && { equipmentJson }),
      ...(fuelId && { fuelId }),
      ...(plantMobility && { plantMobility }),
      ...(dailyMin && { dailyMin: parseFloat(dailyMin) }),
      ...(dailyMax && { dailyMax: parseFloat(dailyMax) }),
      ...(dailyUnit && { dailyUnit: dailyUnit.trim() }),
      ...(hoursPerDay && { hoursPerDay: parseFloat(hoursPerDay) }),
      ...(workingDays && { workingDays: parseInt(workingDays) }),
      ...(currentFuelPrice && { currentFuelPrice: parseFloat(currentFuelPrice) }),
      ...(fuelNotes && { fuelNotes: fuelNotes.trim() }),
      contacts: contacts.filter(c => c.name.trim()).map(c => ({
        name: c.name.trim(),
        ...(c.designation && { designation: c.designation.trim() }),
        ...(c.phone && { phone: c.phone.trim() }),
        ...(c.email && { email: c.email.trim() }),
        isPrimary: c.isPrimary,
      })),
    };

    setBusy(true); setError('');
    try {
      const created = await apiRequest<{ id: string }>('/leads/industrial', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify(payload),
      });
      router.push(`/leads/industrial/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create lead.');
      setBusy(false);
    }
  }

  const selectedFuel = fuels.find(f => f.id === fuelId);

  return (
    <div className="page-content">
      <header className="page-header">
        <div>
          <p className="eyebrow"><Link href="/leads/industrial">Industrial Leads</Link> / New</p>
          <h1>New Industrial Lead</h1>
        </div>
      </header>

      {error && <div className="notice error-notice" role="alert">{error}</div>}

      <form onSubmit={handleSubmit} className="lead-form-grid">
        {/* Company section */}
        <section className="content-card lead-section">
          <div className="section-heading"><div><h2>Company</h2></div></div>
          <div className="lead-form-fields">
            <label className="span-2">
              Company name *
              <input type="text" required value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="e.g. Acme Textiles Pvt Ltd" />
            </label>
            <label>
              City
              <input type="text" value={city} onChange={e => setCity(e.target.value)} placeholder="City" />
            </label>
            <label>
              State
              <select value={state} onChange={e => setState(e.target.value)}>
                <option value="">Select state…</option>
                {STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="span-2">
              Address
              <input type="text" value={address} onChange={e => setAddress(e.target.value)} placeholder="Street / Area" />
            </label>
            <label>
              GSTIN
              <input type="text" value={gstin} onChange={e => setGstin(e.target.value)} placeholder="22AAAAA0000A1Z5" maxLength={15} />
            </label>
            <label>
              Source
              <select value={source} onChange={e => setSource(e.target.value)}>
                <option value="">Select source…</option>
                {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              Assigned to
              <Permission module="INDUSTRIAL_LEADS" action="assign"><select value={ownerId} onChange={e => setOwnerId(e.target.value)}>
                <option value="">Self</option>
                {owners.map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}
              </select></Permission>
            </label>
            <label className="span-3">
              Remarks
              <textarea value={remarks} onChange={e => setRemarks(e.target.value)} rows={2} placeholder="Internal notes…" />
            </label>
          </div>
        </section>

        {/* Contacts section */}
        <section className="content-card lead-section">
          <div className="section-heading">
            <div><h2>Contacts</h2></div>
            <button type="button" className="secondary-button" onClick={addContact}>+ Add contact</button>
          </div>
          {contacts.map((c, i) => (
            <div key={i} className="contact-row">
              <div className="lead-form-fields">
                <label>
                  Name *
                  <input type="text" required={i === 0} value={c.name} onChange={e => updateContact(i, 'name', e.target.value)} />
                </label>
                <label>
                  Designation
                  <input type="text" value={c.designation} onChange={e => updateContact(i, 'designation', e.target.value)} placeholder="e.g. Owner, GM" />
                </label>
                <label>
                  Phone
                  <input type="tel" value={c.phone} onChange={e => updateContact(i, 'phone', e.target.value)} />
                </label>
                <label>
                  Email
                  <input type="email" value={c.email} onChange={e => updateContact(i, 'email', e.target.value)} />
                </label>
              </div>
              <div className="contact-actions">
                <label className="master-check">
                  <input type="checkbox" checked={c.isPrimary} onChange={() => setPrimary(i)} />
                  Primary
                </label>
                {contacts.length > 1 && (
                  <button type="button" className="text-button danger-button" onClick={() => removeContact(i)}>Remove</button>
                )}
              </div>
            </div>
          ))}
        </section>

        {/* Industrial details section */}
        <section className="content-card lead-section">
          <div className="section-heading"><div><h2>Industrial details</h2><p className="page-subtitle">Plant type, current fuel and consumption data</p></div></div>
          <div className="lead-form-fields">
            <label>
              Plant type
              <select value={plantTypeId} onChange={e => { setPlantTypeId(e.target.value); setEquipmentJson([]); }}>
                <option value="">Select plant type…</option>
                {plantTypes.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label>
              Plant mobility
              <select value={plantMobility} onChange={e => setPlantMobility(e.target.value)}>
                {MOBILITY.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </label>
            <label>
              Equipment
              <select disabled={!plantTypeId} value="" onChange={e => { if (e.target.value) setEquipmentJson(prev => [...prev, equipmentOptions.find(item => item.id === e.target.value)!.name]); }}>
                <option value="">{plantTypeId ? 'Select equipment…' : 'Select plant type first'}</option>
                {equipmentOptions.filter(item => !equipmentJson.includes(item.name)).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              {equipmentJson.length > 0 && <span>{equipmentJson.map((name, index) => <span key={`${name}-${index}`}>{name} <button type="button" className="text-button" onClick={() => setEquipmentJson(prev => prev.filter((_, i) => i !== index))}>Remove</button>{index < equipmentJson.length - 1 ? ', ' : ''}</span>)}</span>}
            </label>
            <label>
              Current fuel
              <select value={fuelId} onChange={e => setFuelId(e.target.value)}>
                <option value="">Select fuel…</option>
                {fuels.filter(f => f.group !== 'GASEOUS').map(f => (
                  <option key={f.id} value={f.id}>{f.name} ({f.unit})</option>
                ))}
              </select>
            </label>
            <label>
              Consumption unit
              <input type="text" value={dailyUnit} onChange={e => setDailyUnit(e.target.value)} placeholder={selectedFuel?.unit ?? 'e.g. kg, litre, MT'} />
            </label>
            <label>
              Daily min {dailyUnit ? `(${dailyUnit})` : ''}
              <input type="number" min="0" step="any" value={dailyMin} onChange={e => setDailyMin(e.target.value)} placeholder="Min consumption" />
            </label>
            <label>
              Daily max {dailyUnit ? `(${dailyUnit})` : ''}
              <input type="number" min="0" step="any" value={dailyMax} onChange={e => setDailyMax(e.target.value)} placeholder="Max consumption" />
            </label>
            <label>
              Working days / month
              <input type="number" min="1" max="31" step="1" value={workingDays} onChange={e => setWorkingDays(e.target.value)} />
            </label>
            <label>
              Hours / day
              <input type="number" min="0" max="24" step="0.5" value={hoursPerDay} onChange={e => setHoursPerDay(e.target.value)} placeholder="e.g. 10" />
            </label>
            <label>
              Current fuel price {dailyUnit ? `(₹/${dailyUnit})` : '(₹/unit)'}
              <input type="number" min="0" step="any" value={currentFuelPrice} onChange={e => setCurrentFuelPrice(e.target.value)} placeholder="Leave blank to use benchmark" />
            </label>
            <label className="span-3">
              Fuel notes
              <textarea value={fuelNotes} onChange={e => setFuelNotes(e.target.value)} rows={2} placeholder="Notes about current fuel usage, storage, etc." />
            </label>
          </div>
        </section>

        <div className="form-submit-row">
          <Link href="/leads/industrial" className="secondary-button">Cancel</Link>
          <button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create lead'}</button>
        </div>
      </form>
    </div>
  );
}
