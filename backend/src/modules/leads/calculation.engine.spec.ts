import Decimal from 'decimal.js';
import { calculateIndustrialEstimate, scoreIndustrialLead } from '../../../../shared/src/calculations';

describe('V101 industrial estimate calculation', () => {
  it('uses range midpoint, per-unit conversion, price basis and decimal-safe totals', () => {
    const result = calculateIndustrialEstimate({
      dailyMin: '100', dailyMax: '200', workingDaysPerMonth: 20, hoursPerDay: '10',
      currentFuelPrice: '100', benchmarkFuelPrice: '80', kgLpgPerUnit: '0.6', co2KgPerUnit: '3.1',
      lpgPricePerKg: '130', netOffPerKg: '12', transportPerUnit: '2.36', maintenancePercent: '1',
      preHeatPerUnit: '2', lpgCo2KgPerKg: '2.9816',
    });
    expect(result.dailyQuantity).toBe('150.0000');
    expect(result.monthlyQuantity).toBe('3000.0000');
    expect(result.hourlyQuantity).toBe('15.0000');
    expect(result.liquidAllInPerUnit).toBe('105.3836');
    expect(result.lpgCostPerDisplacedUnit).toBe('70.8000');
    expect(result.savingPerUnit).toBe('34.5836');
    expect(result.lpgKgPerMonth).toBe('1800.0000');
    expect(result.savingPerMonth).toBe('103750.8000');
    expect(result.savingPerYear).toBe('1245009.6000');
    expect(result.co2AvoidedKgPerMonth).toBe('3933.1200');
  });

  it('derives a conversion factor only from a per-consumption-unit NCV', () => {
    const result = calculateIndustrialEstimate({
      dailyMin: '10', workingDaysPerMonth: 30, ncvKcalPerUnit: '10000', combustionEfficiencyPercent: '85',
      benchmarkFuelPrice: '0', lpgPricePerKg: '0', netOffPerKg: '0', transportPerUnit: '0',
      maintenancePercent: '0', preHeatPerUnit: '0', lpgCo2KgPerKg: '2.9816',
    });
    expect(result.factorSource).toBe('DERIVED');
    expect(result.fuelFactorKgLpgPerUnit).toBe(new Decimal(10000).mul(0.85).div(11300 * 0.95).toFixed(8));
  });

  it('rejects invalid workdays and missing conversion data', () => {
    expect(() => calculateIndustrialEstimate({
      workingDaysPerMonth: 0, benchmarkFuelPrice: '0', lpgPricePerKg: '0', netOffPerKg: '0',
      transportPerUnit: '0', maintenancePercent: '0', preHeatPerUnit: '0', lpgCo2KgPerKg: '2.9816',
    })).toThrow('workingDaysPerMonth');
    expect(() => calculateIndustrialEstimate({
      workingDaysPerMonth: 26, benchmarkFuelPrice: '0', lpgPricePerKg: '0', netOffPerKg: '0',
      transportPerUnit: '0', maintenancePercent: '0', preHeatPerUnit: '0', lpgCo2KgPerKg: '2.9816',
    })).toThrow('Fuel conversion factor');
  });
});

describe('V101 industrial scoring rubric', () => {
  it('returns the maximum 100 points and High priority at the stated thresholds', () => {
    const result = scoreIndustrialLead({
      lpgKgPerMonth: 75_000, savingPerMonth: 500_000, fuelFit: 'TYRE_OIL',
      contactQuality: 'DECISION_MAKER', hasMobile: true, hasEmail: true, stage: 'WON',
    });
    expect(result.breakdown).toEqual({ volume: 30, saving: 20, fuelFit: 15, contact: 15, stage: 20 });
    expect(result.total).toBe(100);
    expect(result.priority).toBe('HIGH');
  });

  it('uses the exact Medium and Low boundary bands', () => {
    const base = { fuelFit: 'UNKNOWN' as const, contactQuality: 'DECISION_MAKER' as const, hasMobile: true, hasEmail: true, stage: 'WON' as const };
    expect(scoreIndustrialLead({ ...base, lpgKgPerMonth: 10_000, savingPerMonth: 150_000 }).priority).toBe('MEDIUM');
    expect(scoreIndustrialLead({ ...base, lpgKgPerMonth: 0, savingPerMonth: 0 }).priority).toBe('LOW');
  });
});
