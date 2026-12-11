import { LeadsService, scrubRetailMarginFields } from './leads.service';

describe('Retail margin response privacy', () => {
  it('removes margin values recursively from calculation snapshots and line breakdowns', () => {
    const payload = {
      score: 72,
      retailMarginAmount: '100.00',
      priceBasisSnapshot: { dealValuePerMonth: '500.00', marginPerYear: '1200.00' },
      lines: [{ cylinderType: '19 kg', marginPerCyl: '10.00', marginPerMonth: '100.00', dealValuePerMonth: '500.00' }],
    };
    scrubRetailMarginFields(payload);
    expect(payload).toEqual({ score: 72, priceBasisSnapshot: { dealValuePerMonth: '500.00' }, lines: [{ cylinderType: '19 kg', dealValuePerMonth: '500.00' }] });
  });

  it.each(['MANAGER', 'MEMBER'])('does not expose Retail margin through detail or activity for %s', async roleKey => {
    const detail = {
      id: 'retail-1', leadType: 'RETAIL', ownerId: 'member-1', retail: { marginAmount: '100.00', cylinders: [] },
      calculations: [{ retailMarginAmount: '100.00', priceBasisSnapshot: { dealValuePerMonth: '500', marginPerYear: '1200' }, scoreBreakdown: { lines: [{ marginPerCyl: '10', dealValuePerMonth: '500' }] } }],
      activities: [{ id: 'a1', summary: 'Score: 70 (HIGH), Margin: ₹100/mo' }],
    };
    const findFirst = jest.fn().mockResolvedValueOnce({ id: 'retail-1' }).mockResolvedValueOnce(detail);
    const service = new LeadsService({ lead: { findFirst }, user: { findMany: jest.fn().mockResolvedValue([]) } } as never);
    const actor = { id: 'member-1', email: null, phone: null, displayName: 'Synthetic user', role: { key: roleKey, name: roleKey }, permissions: [], sessionId: 's1' };
    const returned = await service.findOneRetail(actor as never, 'retail-1');
    expect(JSON.stringify(returned)).not.toMatch(/retailMarginAmount|marginAmount|marginPerMonth|marginPerYear|marginPerCyl|Margin: ₹100/);
  });
});
