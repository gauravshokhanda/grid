import { BadRequestException } from '@nestjs/common';
import { ContactQuality, IndustrialFuelFit, ScoredStage, scoreIndustrialLead } from './calculations-bridge';
import { DEFAULT_INDUSTRIAL_RUBRIC, DEFAULT_TEAAS_RUBRIC, scoreWithRubric, validateScoreRubric } from './scoring-rubric';

const fullIndustrial = { lpgKgPerMonth: '75000', savingPerMonth: '500000', fuelFit: 'TYRE_OIL' as IndustrialFuelFit, contactQuality: 'DECISION_MAKER' as ContactQuality, hasMobile: true, hasEmail: true, stage: 'NEGOTIATION' as ScoredStage };

describe('configurable Industrial and TEaaS scoring rubric', () => {
  it('matches the confirmed Industrial category points and priority', () => {
    const score = scoreIndustrialLead(fullIndustrial, DEFAULT_INDUSTRIAL_RUBRIC);
    expect(score).toEqual({ total: 98, priority: 'HIGH', breakdown: { volume: 30, saving: 20, fuelFit: 15, contact: 15, stage: 18 } });
  });

  it('matches each confirmed Industrial threshold boundary', () => {
    const volumeCases: Array<[string, number]> = [['74999.999',25],['50000',25],['25000',18],['10000',10],['9999.999',4],['0',0]];
    for (const [value, expected] of volumeCases) {
      expect(scoreIndustrialLead({ ...fullIndustrial, lpgKgPerMonth: value, savingPerMonth: null, fuelFit: 'ALREADY_GAS', contactQuality: 'UNKNOWN', hasMobile: false, hasEmail: false, stage: 'LOST' }, DEFAULT_INDUSTRIAL_RUBRIC).breakdown.volume).toBe(expected);
    }
    const savingCases: Array<[string, number]> = [['500000',20],['300000',16],['150000',12],['50000',7],['0.01',3],['0',0],['-1',0]];
    for (const [value, expected] of savingCases) {
      expect(scoreIndustrialLead({ ...fullIndustrial, lpgKgPerMonth: null, savingPerMonth: value }, DEFAULT_INDUSTRIAL_RUBRIC).breakdown.saving).toBe(expected);
    }
  });

  it('uses the saved configuration input instead of the default threshold', () => {
    const changed = structuredClone(DEFAULT_INDUSTRIAL_RUBRIC);
    changed.size.bands[0] = { min: '80000', points: 30 };
    expect(scoreIndustrialLead(fullIndustrial, changed).breakdown.volume).toBe(25);
    expect(scoreIndustrialLead(fullIndustrial, DEFAULT_INDUSTRIAL_RUBRIC).breakdown.volume).toBe(30);
  });

  it('applies confirmed TEaaS heat load bands with shared saving, fuel, contact and stage rules', () => {
    const score = scoreWithRubric({ sizeValue: '3000000', savingValue: '500000', fuelFit: 'FO', contactQuality: 'MANAGER_ENGINEER', hasMobile: true, hasEmail: false, stage: 'QUALIFIED' }, DEFAULT_TEAAS_RUBRIC);
    expect(score).toEqual({ total: 80, priority: 'HIGH', breakdown: { heatLoad: 30, saving: 20, fuelFit: 13, contact: 9, stage: 8 } });
  });

  it('matches every TEaaS heat-load boundary', () => {
    const cases: Array<[string, number]> = [['3000000',30],['2999999.999',25],['1500000',25],['1499999.999',18],['750000',18],['749999.999',10],['300000',10],['299999.999',4],['0',0]];
    for (const [value, expected] of cases) {
      expect(scoreWithRubric({ sizeValue:value, savingValue:null, fuelFit:'ALREADY_GAS', contactQuality:'UNKNOWN', hasMobile:false, hasEmail:false, stage:'LOST' }, DEFAULT_TEAAS_RUBRIC).breakdown.heatLoad).toBe(expected);
    }
  });

  it.each([[44,'LOW'],[45,'MEDIUM'],[69,'MEDIUM'],[70,'HIGH']] as const)('classifies score boundary %i correctly', (target, expected) => {
    const rubric = structuredClone(DEFAULT_INDUSTRIAL_RUBRIC);
    rubric.size.bands[0].points = 30;
    rubric.saving.bands[0].points = target <= 45 ? target - 30 : 20;
    rubric.fuelFit.points.TYRE_OIL = target > 45 ? 15 : 0;
    rubric.contact.basePoints.DECISION_MAKER = target === 70 ? 5 : target === 69 ? 4 : 0;
    rubric.contact.mobileBonus = 0; rubric.contact.emailBonus = 0;
    rubric.stage.points.NEGOTIATION = 0;
    if (target === 69) rubric.contact.basePoints.DECISION_MAKER = 4;
    const result = scoreWithRubric({ sizeValue:'75000', savingValue:'500000', fuelFit:'TYRE_OIL', contactQuality:'DECISION_MAKER', hasMobile:false, hasEmail:false, stage:'NEGOTIATION' }, rubric);
    expect(result.total).toBe(target);
    expect(result.priority).toBe(expected);
  });

  it.each([[44,'LOW'],[45,'MEDIUM'],[69,'MEDIUM'],[70,'HIGH']] as const)('classifies TEaaS score boundary %i correctly', (target, expected) => {
    const rubric = structuredClone(DEFAULT_TEAAS_RUBRIC);
    rubric.size.bands[0].points = 30;
    rubric.saving.bands[0].points = target <= 45 ? target - 30 : 20;
    rubric.fuelFit.points.FO = target > 45 ? 15 : 0;
    rubric.contact.basePoints.DECISION_MAKER = target === 70 ? 5 : target === 69 ? 4 : 0;
    rubric.contact.mobileBonus = 0; rubric.contact.emailBonus = 0;
    rubric.stage.points.NEGOTIATION = 0;
    const result = scoreWithRubric({ sizeValue:'3000000', savingValue:'500000', fuelFit:'FO', contactQuality:'DECISION_MAKER', hasMobile:false, hasEmail:false, stage:'NEGOTIATION' }, rubric);
    expect(result.total).toBe(target);
    expect(result.priority).toBe(expected);
  });

  it('rejects invalid weights, unsorted thresholds and points above a category cap', () => {
    const wrongWeights = structuredClone(DEFAULT_INDUSTRIAL_RUBRIC); wrongWeights.size.weight = 29;
    expect(() => validateScoreRubric(wrongWeights, 'INDUSTRIAL')).toThrow(BadRequestException);
    const unsorted = structuredClone(DEFAULT_INDUSTRIAL_RUBRIC); unsorted.size.bands.reverse();
    expect(() => validateScoreRubric(unsorted, 'INDUSTRIAL')).toThrow(BadRequestException);
    const overCap = structuredClone(DEFAULT_INDUSTRIAL_RUBRIC); overCap.fuelFit.points.FO = 16;
    expect(() => validateScoreRubric(overCap, 'INDUSTRIAL')).toThrow(BadRequestException);
  });
});
