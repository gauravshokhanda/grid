import { calculateTeaasLead } from './calculations-bridge';

describe('TEaaS mapped equipment calculation classification', () => {
  it('keeps a mapped boiler on the steam calculation path and preserves its catalog label', () => {
    const result = calculateTeaasLead({
      equipment: [{ type: 'Boiler', equipmentId: 'equipment-1', equipmentName: 'High pressure steam boiler', steam: 100, hrsPerDay: 8, dpm: 20 }],
      tariffSteam: 2,
      stage: 'NEW',
      contactQuality: 'UNKNOWN',
      hasMobile: false,
      hasEmail: false,
    });

    expect(result.steamTonnesPerMonth).toBe('16.0000');
    expect(result.kcalNonSteamPerMonth).toBeNull();
    expect(result.billPerMonth).toBe('32.0000');
  });
});
