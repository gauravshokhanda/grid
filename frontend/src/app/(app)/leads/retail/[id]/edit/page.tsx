'use client';
import { canAction } from '@/lib/permissions';
import { Permission } from '@/components/permission';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAppSession } from '@/components/app-shell';
import { apiRequest } from '@/lib/api';

type Owner = { id: string; displayName: string };
type Contact = { name: string; designation: string; phone: string; email: string; isPrimary: boolean };
type CylLine = { cylinderType: string; brand: string; quantityPerMonth: string; priceIncludingGst: string; discount: string; ourPrice: string; discountWeOffer: string };

const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Delhi','Jammu & Kashmir','Ladakh','Puducherry','Chandigarh','Dadra & Nagar Haveli','Lakshadweep','Andaman & Nicobar'];
const SOURCES = ['Cold call', 'Walk-in', 'Referral', 'Website', 'Trade fair', 'Existing customer', 'Other'];
const BUSINESS_TYPES = ['Hotel', 'Restaurant', 'Dhaba', 'Tiffin centre', 'Bakery', 'Sweet shop', 'Hostel', 'Hospital', 'Industrial canteen', 'Caterer', 'Other'];
const CYLINDER_TYPES = ['17 kg', '19 kg', '21 kg', '33 kg', '35 kg', '47.5 kg'];
const BRANDS = ['HP', 'Indane', 'Bharat', 'Super Gas', 'Total', 'Go Gas', 'Pure', 'Others'];

function emptyContact(): Contact { return { name: '', designation: '', phone: '', email: '', isPrimary: false }; }
function emptyCylLine(): CylLine { return { cylinderType: '19 kg', brand: '', quantityPerMonth: '', priceIncludingGst: '', discount: '', ourPrice: '', discountWeOffer: '' }; }

export default function EditRetailLeadPage() {
  const { id } = useParams<{ id: string }>();
  const session = useAppSession();
  const router = useRouter();
  const [owners, setOwners] = useState<Owner[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([emptyContact()]);
  const [cylLines, setCylLines] = useState<CylLine[]>([emptyCylLine()]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [source, setSource] = useState('');
  const [remarks, setRemarks] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [vendorName, setVendorName] = useState('');

  const loadAll = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const [lead, usersRes] = await Promise.all([
        apiRequest<{
          companyName: string; city: string | null; state: string | null; address: string | null;
          source: string | null; remarks: string | null; ownerId: string | null;
          contacts: Array<{ name: string; designation: string | null; phone: string | null; email: string | null; isPrimary: boolean }>;
          retail: {
            businessType: string | null; vendorName: string | null;
            cylinders: Array<{ cylinderType: string; brand: string | null; quantityPerMonth: string; priceIncludingGst: string; discount: string; ourPrice: string | null; discountWeOffer: string | null }>;
          } | null;
        }>(`/leads/retail/${id}`, {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        }),
        canAction(session.user, 'RETAIL_LEADS', 'assign') ? apiRequest<{ data: Owner[] }>('/auth/assignment-options?module=RETAIL_LEADS', {
          headers: { Authorization: `Bearer ${session.accessToken}` },
        }) : Promise.resolve({ data: [] }),
      ]);

      setOwners(usersRes.data ?? []);
      setCompanyName(lead.companyName);
      setCity(lead.city ?? '');
      setState(lead.state ?? '');
      setAddress(lead.address ?? '');
      setSource(lead.source ?? '');
      setRemarks(lead.remarks ?? '');
      setOwnerId(lead.ownerId ?? session.user.id);
      setBusinessType(lead.retail?.businessType ?? '');
      setVendorName(lead.retail?.vendorName ?? '');
      setCylLines(lead.retail?.cylinders?.length
        ? lead.retail.cylinders.map(c => ({
            cylinderType: c.cylinderType,
            brand: c.brand ?? '',
            quantityPerMonth: c.quantityPerMonth,
            priceIncludingGst: c.priceIncludingGst,
            discount: c.discount,
            ourPrice: c.ourPrice ?? '',
            discountWeOffer: c.discountWeOffer ?? '',
          }))
        : [emptyCylLine()],
      );
      setContacts(lead.contacts.length
        ? lead.contacts.map(c => ({ name: c.name, designation: c.designation ?? '', phone: c.phone ?? '', email: c.email ?? '', isPrimary: c.isPrimary }))
        : [emptyContact()],
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load lead.');
    } finally {
      setLoading(false);
    }
  }, [session, id]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  function updateContact(index: number, field: keyof Contact, value: string | boolean) {
    setContacts(prev => prev.map((c, i) => i === index ? { ...c, [field]: value } : c));
  }
  function addContact() { setContacts(prev => [...prev, emptyContact()]); }
  function removeContact(index: number) { setContacts(prev => prev.filter((_, i) => i !== index)); }

  function updateCylLine(index: number, field: keyof CylLine, value: string) {
    setCylLines(prev => prev.map((l, i) => i === index ? { ...l, [field]: value } : l));
  }
  function addCylLine() { setCylLines(prev => [...prev, emptyCylLine()]); }
  function removeCylLine(index: number) { setCylLines(prev => prev.filter((_, i) => i !== index)); }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/leads/retail/${id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({
          companyName: companyName.trim(),
          city: city.trim() || null,
          state: state || null,
          address: address.trim() || null,
          source: source || null,
          remarks: remarks.trim() || null,
          ownerId: canAction(session.user, 'RETAIL_LEADS', 'assign') ? ownerId || null : undefined,
          businessType: businessType || null,
          vendorName: vendorName.trim() || null,
          cylinders: cylLines
            .filter(l => l.quantityPerMonth && parseFloat(l.quantityPerMonth) > 0)
            .map(l => ({
              cylinderType: l.cylinderType,
              brand: l.brand || undefined,
              quantityPerMonth: parseFloat(l.quantityPerMonth),
              priceIncludingGst: l.priceIncludingGst ? parseFloat(l.priceIncludingGst) : undefined,
              discount: l.discount ? parseFloat(l.discount) : undefined,
              ourPrice: l.ourPrice ? parseFloat(l.ourPrice) : undefined,
              discountWeOffer: l.discountWeOffer ? parseFloat(l.discountWeOffer) : undefined,
            })),
          contacts: contacts
            .filter(c => c.name.trim())
            .map(c => ({ ...c, name: c.name.trim(), designation: c.designation.trim() || undefined, phone: c.phone.trim() || undefined, email: c.email.trim() || undefined })),
        }),
      });
      router.push(`/leads/retail/${id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save changes.');
      setBusy(false);
    }
  }

  if (loading) return <div className="page-content"><div className="loading-state">Loading…</div></div>;

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="eyebrow"><Link href={`/leads/retail/${id}`}>Retail Lead</Link></div>
          <h1>Edit Lead</h1>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="content-card">
          <div className="section-heading">Customer</div>
          <div className="lead-form-fields">
            <div className="field-group">
              <label>Customer Name *</label>
              <input required value={companyName} onChange={e => setCompanyName(e.target.value)} />
            </div>
            <div className="field-group">
              <label>Business Type</label>
              <select value={businessType} onChange={e => setBusinessType(e.target.value)}>
                <option value="">Select…</option>
                {BUSINESS_TYPES.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>City / Area</label>
              <input value={city} onChange={e => setCity(e.target.value)} />
            </div>
            <div className="field-group">
              <label>State</label>
              <select value={state} onChange={e => setState(e.target.value)}>
                <option value="">Select state…</option>
                {STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label>Existing Vendor / Brand</label>
              <input value={vendorName} onChange={e => setVendorName(e.target.value)} />
            </div>
            <div className="field-group">
              <label>Source</label>
              <select value={source} onChange={e => setSource(e.target.value)}>
                <option value="">Select…</option>
                {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="field-group field-group--full">
              <label>Address</label>
              <textarea rows={2} value={address} onChange={e => setAddress(e.target.value)} />
            </div>
            <div className="field-group">
              <label>Owner</label>
              <Permission module="RETAIL_LEADS" action="assign"><select value={ownerId} onChange={e => setOwnerId(e.target.value)}>
                {owners.map(o => <option key={o.id} value={o.id}>{o.displayName}</option>)}
              </select></Permission>
            </div>
          </div>
        </div>

        <div className="content-card">
          <div className="section-heading">Cylinder Lines</div>
          <div className="cyl-lines-table-wrapper">
            <table className="cyl-lines-table">
              <thead>
                <tr>
                  <th>Cylinder type</th>
                  <th>Existing brand</th>
                  <th>Qty/month</th>
                  <th>Their price ₹</th>
                  <th>Their discount ₹</th>
                  <th>Our price ₹</th>
                  <th>Our discount ₹</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {cylLines.map((line, i) => (
                  <tr key={i}>
                    <td>
                      <select value={line.cylinderType} onChange={e => updateCylLine(i, 'cylinderType', e.target.value)}>
                        {CYLINDER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </td>
                    <td>
                      <select value={line.brand} onChange={e => updateCylLine(i, 'brand', e.target.value)}>
                        <option value="">Any</option>
                        {BRANDS.map(b => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </td>
                    <td><input type="number" min={0} step="1" value={line.quantityPerMonth} onChange={e => updateCylLine(i, 'quantityPerMonth', e.target.value)} style={{ width: '80px' }} /></td>
                    <td><input type="number" min={0} step="0.01" value={line.priceIncludingGst} onChange={e => updateCylLine(i, 'priceIncludingGst', e.target.value)} style={{ width: '100px' }} /></td>
                    <td><input type="number" min={0} step="0.01" value={line.discount} onChange={e => updateCylLine(i, 'discount', e.target.value)} style={{ width: '80px' }} /></td>
                    <td><input type="number" min={0} step="0.01" value={line.ourPrice} onChange={e => updateCylLine(i, 'ourPrice', e.target.value)} style={{ width: '100px' }} /></td>
                    <td><input type="number" min={0} step="0.01" value={line.discountWeOffer} onChange={e => updateCylLine(i, 'discountWeOffer', e.target.value)} style={{ width: '80px' }} /></td>
                    <td>
                      {cylLines.length > 1 && (
                        <button type="button" className="btn-icon-remove" onClick={() => removeCylLine(i)} title="Remove">×</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn btn-secondary" style={{ marginTop: '0.75rem' }} onClick={addCylLine}>
            + Add cylinder type
          </button>
        </div>

        <div className="content-card">
          <div className="section-heading">Contacts</div>
          {contacts.map((c, i) => (
            <div key={i} className="contact-row">
              <div className="lead-form-fields">
                <div className="field-group">
                  <label>Name *</label>
                  <input value={c.name} onChange={e => updateContact(i, 'name', e.target.value)} />
                </div>
                <div className="field-group">
                  <label>Designation</label>
                  <input value={c.designation} onChange={e => updateContact(i, 'designation', e.target.value)} />
                </div>
                <div className="field-group">
                  <label>Phone</label>
                  <input type="tel" value={c.phone} onChange={e => updateContact(i, 'phone', e.target.value)} />
                </div>
                <div className="field-group">
                  <label>Email</label>
                  <input type="email" value={c.email} onChange={e => updateContact(i, 'email', e.target.value)} />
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
              <textarea rows={3} value={remarks} onChange={e => setRemarks(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="form-actions">
          <Link href={`/leads/retail/${id}`} className="btn btn-secondary">Cancel</Link>
          <button type="submit" className="btn btn-primary" disabled={busy || !companyName.trim()}>
            {busy ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
