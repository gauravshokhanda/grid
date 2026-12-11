'use client';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type Owner = { id: string; displayName: string };
type IndustryType = { id: string; name: string };
type EquipmentOption = { id: string; name: string; category: string | null };
type Contact = { name: string; designation: string; phone: string; email: string; isPrimary: boolean };

const EQ_TYPES = ['Boiler', 'Thermic fluid heater', 'Hot water generator', 'Hot air generator', 'Others'] as const;
type EqType = typeof EQ_TYPES[number];

type EquipmentLine = {
  type: string;
  equipmentId?: string;
  equipmentName?: string;
  steam: string; // Boiler: kg/hr
  kcal: string;  // Non-boiler: kcal/hr
  hrsPerDay: string;
  dpm: string;
};

const SOURCES = ['Tender / award list', 'Referral', 'Cold outreach', 'Website / inbound', 'Other'];
const BIO_TYPES = ['Rice husk', 'Wood chips', 'Briquettes', 'Pellets', 'Other biomass'];
const TENURE_OPTIONS = [5, 7, 10, 15];
const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Delhi','Jammu & Kashmir','Ladakh','Puducherry','Chandigarh','Dadra & Nagar Haveli','Lakshadweep','Andaman & Nicobar'];

function emptyEquipment(): EquipmentLine {
  return { type: 'Boiler', steam: '', kcal: '', hrsPerDay: '', dpm: '26' };
}
function emptyContact(): Contact {
  return { name: '', designation: '', phone: '', email: '', isPrimary: false };
}

export default function NewTeaasLeadPage() {
  const session = useAppSession();
  const router = useRouter();
  const [owners, setOwners] = useState<Owner[]>([]);
  const [industryTypes, setIndustryTypes] = useState<IndustryType[]>([]);
  const [equipmentOptions, setEquipmentOptions] = useState<EquipmentOption[]>([]);
  const [equipment, setEquipment] = useState<EquipmentLine[]>([emptyEquipment()]);
  const [contacts, setContacts] = useState<Contact[]>([emptyContact()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [source, setSource] = useState('');
  const [remarks, setRemarks] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [industryTypeId, setIndustryTypeId] = useState('');
  const [currentFuelType, setCurrentFuelType] = useState('');
  const [currentFuelQty, setCurrentFuelQty] = useState('');
  const [currentFuelUnit, setCurrentFuelUnit] = useState('');
  const [currentFuelPrice, setCurrentFuelPrice] = useState('');
  const [currentFuelBill, setCurrentFuelBill] = useState('');
  const [tariffSteam, setTariffSteam] = useState('');
  const [tariffKcal, setTariffKcal] = useState('');
  const [suppliesGas, setSuppliesGas] = useState(true);
  const [suppliesBio, setSuppliesBio] = useState(false);
  const [bioType, setBioType] = useState('');
  const [tenureMonths, setTenureMonths] = useState('');

  const loadOptions = useCallback(async () => {
    if (!session) return;
    try {
      const [usersRes, industryRes] = await Promise.all([
        apiRequest<{ data: Owner[] }>('/auth/assignment-options?module=TEAAS_LEADS', {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        }).catch(() => ({ data: [] })),
        apiRequest<IndustryType[]>('/leads/teaas/industry-types', {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        }),
      ]);
      setOwners(usersRes.data ?? []);
      setOwnerId(session.user.id);
      setIndustryTypes(Array.isArray(industryRes) ? industryRes : []);
    } catch { /* non-fatal */ }
  }, [session]);

  useEffect(() => { void loadOptions(); }, [loadOptions]);

  useEffect(() => {
    if (!session || !industryTypeId) { setEquipmentOptions([]); return; }
    apiRequest<EquipmentOption[]>(`/leads/teaas/industry-types?industryTypeId=${encodeURIComponent(industryTypeId)}`, { headers: { Authorization: `Bearer ${session.accessToken}` } })
      .then(setEquipmentOptions).catch(() => setEquipmentOptions([]));
  }, [session, industryTypeId]);

  function updateEq(index: number, field: keyof EquipmentLine, value: string) {
    setEquipment(prev => prev.map((e, i) => i === index ? { ...e, [field]: value } : e));
  }
  function updateEquipmentType(index: number, label: string) {
    const option = equipmentOptions.find(item => item.name === label);
    const boiler = label === 'Boiler' || Boolean(option?.category?.toLowerCase().includes('boiler'));
    setEquipment(prev => prev.map((e, i) => i === index ? { ...e, type: boiler ? 'Boiler' : label, equipmentId: option?.id, equipmentName: label } : e));
  }
  function addEq() { setEquipment(prev => [...prev, emptyEquipment()]); }
  function removeEq(index: number) { setEquipment(prev => prev.filter((_, i) => i !== index)); }

  function updateContact(index: number, field: keyof Contact, value: string | boolean) {
    setContacts(prev => prev.map((c, i) => i === index ? { ...c, [field]: value } : c));
  }
  function addContact() { setContacts(prev => [...prev, emptyContact()]); }
  function removeContact(index: number) { setContacts(prev => prev.filter((_, i) => i !== index)); }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    setError('');
    try {
      const equipmentPayload = equipment
        .filter(eq => eq.hrsPerDay && eq.dpm)
        .map(eq => ({
          type: eq.type,
          ...(eq.equipmentId && { equipmentId: eq.equipmentId }),
          ...(eq.equipmentName && { equipmentName: eq.equipmentName }),
          steam: eq.steam ? parseFloat(eq.steam) : undefined,
          kcal: eq.kcal ? parseFloat(eq.kcal) : undefined,
          hrsPerDay: parseFloat(eq.hrsPerDay),
          dpm: parseInt(eq.dpm, 10),
        }));

      const payload = {
        companyName: companyName.trim(),
        city: city.trim() || undefined,
        state: state || undefined,
        address: address.trim() || undefined,
        source: source || undefined,
        remarks: remarks.trim() || undefined,
        ownerId: ownerId || undefined,
        industryTypeId: industryTypeId || undefined,
        equipment: equipmentPayload,
        currentFuelType: currentFuelType.trim() || undefined,
        currentFuelQty: currentFuelQty ? parseFloat(currentFuelQty) : undefined,
        currentFuelUnit: currentFuelUnit.trim() || undefined,
        currentFuelPrice: currentFuelPrice ? parseFloat(currentFuelPrice) : undefined,
        currentFuelBill: currentFuelBill ? parseFloat(currentFuelBill) : undefined,
        tariffSteam: tariffSteam ? parseFloat(tariffSteam) : undefined,
        tariffKcal: tariffKcal ? parseFloat(tariffKcal) : undefined,
        suppliesGas,
        suppliesBio,
        bioType: suppliesBio ? (bioType.trim() || undefined) : undefined,
        tenureMonths: tenureMonths ? parseInt(tenureMonths, 10) : undefined,
        contacts: contacts
          .filter(c => c.name.trim())
          .map(c => ({ ...c, name: c.name.trim(), designation: c.designation.trim() || undefined, phone: c.phone.trim() || undefined, email: c.email.trim() || undefined })),
      };

      const created = await apiRequest<{ id: string }>('/leads/teaas', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify(payload),
      });
      router.push(`/leads/teaas/${created.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create TEaaS lead.');
      setBusy(false);
    }
  }

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href="/leads/teaas">TEaaS Leads</Link></div>
          <h1>New TEaaS Lead</h1>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="content-card">
          <div className="section-heading">Company</div>
          <div className="lead-form-fields">
            <div className="field-group">
              <label>Company Name *</label>
              <input required value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="Company name" />
            </div>
            <div className="field-group">
              <label>Industry</label>
              <select value={industryTypeId} onChange={e => setIndustryTypeId(e.target.value)}>
                <option value="">Select industry…</option>
                {industryTypes.map(it => <option key={it.id} value={it.id}>{it.name}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>City / Area</label>
              <input value={city} onChange={e => setCity(e.target.value)} placeholder="City or locality" />
            </div>
            <div className="field-group">
              <label>State</label>
              <select value={state} onChange={e => setState(e.target.value)}>
                <option value="">Select state…</option>
                {STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>Source</label>
              <select value={source} onChange={e => setSource(e.target.value)}>
                <option value="">Select…</option>
                {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>Owner</label>
              <Permission module="TEAAS_LEADS" action="assign"><select value={ownerId} onChange={e => setOwnerId(e.target.value)}>
                {owners.map(o => <option key={o.id} value={o.id}>{o.displayName}</option>)}
              </select></Permission>
            </div>
            <div className="field-group field-group--full">
              <label>Address</label>
              <textarea rows={2} value={address} onChange={e => setAddress(e.target.value)} placeholder="Full address" />
            </div>
          </div>
        </div>

        <div className="content-card">
          <div className="section-heading">Heat-generating Equipment</div>
          <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginBottom: '1rem' }}>
            Add each heat-generating equipment at the plant.
          </p>
          {equipment.map((eq, i) => (
            <div key={i} className="contact-row">
              <div className="lead-form-fields">
                <div className="field-group">
                  <label>Equipment type *</label>
                  <select value={eq.equipmentName || eq.type} onChange={e => updateEquipmentType(i, e.target.value)}>
                    {[...new Set([...EQ_TYPES, ...equipmentOptions.map(option => option.name)])].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                {eq.type === 'Boiler' ? (
                  <div className="field-group">
                    <label>Steam output (kg/hr)</label>
                    <input type="number" min={0} step="1" value={eq.steam} onChange={e => updateEq(i, 'steam', e.target.value)} placeholder="0" />
                  </div>
                ) : (
                  <div className="field-group">
                    <label>Heat output (kcal/hr)</label>
                    <input type="number" min={0} step="100" value={eq.kcal} onChange={e => updateEq(i, 'kcal', e.target.value)} placeholder="0" />
                  </div>
                )}
                <div className="field-group">
                  <label>Operating hrs/day</label>
                  <input type="number" min={0} max={24} step="0.5" value={eq.hrsPerDay} onChange={e => updateEq(i, 'hrsPerDay', e.target.value)} placeholder="0" />
                </div>
                <div className="field-group">
                  <label>Days/month</label>
                  <input type="number" min={1} max={31} step="1" value={eq.dpm} onChange={e => updateEq(i, 'dpm', e.target.value)} placeholder="26" />
                </div>
                {equipment.length > 1 && (
                  <div className="field-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => removeEq(i)}>Remove</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-secondary" style={{ marginTop: '0.75rem' }} onClick={addEq}>
            + Add equipment
          </button>
        </div>

        <div className="content-card">
          <div className="section-heading">Current Fuel</div>
          <div className="lead-form-fields">
            <div className="field-group">
              <label>Fuel type</label>
              <input value={currentFuelType} onChange={e => setCurrentFuelType(e.target.value)} placeholder="HSD, Furnace oil, Coal…" />
            </div>
            <div className="field-group">
              <label>Quantity</label>
              <input type="number" min={0} step="0.01" value={currentFuelQty} onChange={e => setCurrentFuelQty(e.target.value)} placeholder="0" />
            </div>
            <div className="field-group">
              <label>Unit</label>
              <input value={currentFuelUnit} onChange={e => setCurrentFuelUnit(e.target.value)} placeholder="KL, MT, units…" />
            </div>
            <div className="field-group">
              <label>Price per unit ₹</label>
              <input type="number" min={0} step="0.01" value={currentFuelPrice} onChange={e => setCurrentFuelPrice(e.target.value)} placeholder="0" />
            </div>
            <div className="field-group">
              <label>Monthly fuel bill ₹ (total)</label>
              <input type="number" min={0} step="1" value={currentFuelBill} onChange={e => setCurrentFuelBill(e.target.value)} placeholder="0" />
            </div>
          </div>
        </div>

        <div className="content-card">
          <div className="section-heading">TEaaS Terms</div>
          <div className="lead-form-fields">
            <div className="field-group">
              <label>Tariff — Steam ₹/tonne</label>
              <input type="number" min={0} step="0.01" value={tariffSteam} onChange={e => setTariffSteam(e.target.value)} placeholder="0" />
            </div>
            <div className="field-group">
              <label>Tariff — Heat ₹/1000 kcal</label>
              <input type="number" min={0} step="0.01" value={tariffKcal} onChange={e => setTariffKcal(e.target.value)} placeholder="0" />
            </div>
            <div className="field-group">
              <label>Contract tenure</label>
              <select value={tenureMonths} onChange={e => setTenureMonths(e.target.value)}>
                <option value="">Select…</option>
                {TENURE_OPTIONS.map(y => <option key={y} value={y * 12}>{y} years ({y * 12} months)</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>Fuel supply</label>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <label style={{ fontWeight: 'normal' }}>
                  <input type="checkbox" checked={suppliesGas} onChange={e => setSuppliesGas(e.target.checked)} />
                  {' '}LPG / PNG
                </label>
                <label style={{ fontWeight: 'normal' }}>
                  <input type="checkbox" checked={suppliesBio} onChange={e => setSuppliesBio(e.target.checked)} />
                  {' '}Biomass
                </label>
              </div>
            </div>
            {suppliesBio && (
              <div className="field-group">
                <label>Biomass type</label>
                <select value={bioType} onChange={e => setBioType(e.target.value)}>
                  <option value="">Select…</option>
                  {BIO_TYPES.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="content-card">
          <div className="section-heading">Contacts</div>
          {contacts.map((c, i) => (
            <div key={i} className="contact-row">
              <div className="lead-form-fields">
                <div className="field-group">
                  <label>Name *</label>
                  <input value={c.name} onChange={e => updateContact(i, 'name', e.target.value)} placeholder="Contact name" />
                </div>
                <div className="field-group">
                  <label>Designation</label>
                  <input value={c.designation} onChange={e => updateContact(i, 'designation', e.target.value)} placeholder="Owner, Manager…" />
                </div>
                <div className="field-group">
                  <label>Phone</label>
                  <input type="tel" value={c.phone} onChange={e => updateContact(i, 'phone', e.target.value)} placeholder="+91…" />
                </div>
                <div className="field-group">
                  <label>Email</label>
                  <input type="email" value={c.email} onChange={e => updateContact(i, 'email', e.target.value)} placeholder="email@…" />
                </div>
                <div className="field-group field-group--checkbox">
                  <label><input type="checkbox" checked={c.isPrimary} onChange={e => updateContact(i, 'isPrimary', e.target.checked)} /> Primary contact</label>
                </div>
                {contacts.length > 1 && (
                  <button type="button" className="btn-remove-contact" onClick={() => removeContact(i)}>Remove</button>
                )}
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={addContact}>+ Add contact</button>
        </div>

        <div className="content-card">
          <div className="section-heading">Notes</div>
          <div className="lead-form-fields">
            <div className="field-group field-group--full">
              <label>Remarks</label>
              <textarea rows={3} value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Any additional notes…" />
            </div>
          </div>
        </div>

        <div className="form-actions">
          <Link href="/leads/teaas" className="btn btn-secondary">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={busy || !companyName.trim()}>
            {busy ? 'Creating…' : 'Create Lead'}
          </button>
        </div>
      </form>
    </div>
  );
}
