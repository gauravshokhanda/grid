import { BadRequestException } from '@nestjs/common';
import Decimal from 'decimal.js';
import { ContactQuality, IndustrialFuelFit, ScoredStage } from './calculations-bridge';

export type ScoreBand = { min: string; points: number };
export type ScoreRubric = {
  sizeLabel: 'volume' | 'heatLoad';
  size: { weight: number; bands: ScoreBand[]; positivePoints: number; emptyPoints: number };
  saving: { weight: number; bands: ScoreBand[]; positivePoints: number; emptyPoints: number };
  fuelFit: { weight: number; points: Record<IndustrialFuelFit, number> };
  contact: { weight: number; basePoints: Record<ContactQuality, number>; mobileBonus: number; emailBonus: number };
  stage: { weight: number; points: Record<ScoredStage, number> };
  priority: { high: number; medium: number };
};

const industrialBase: ScoreRubric = {
  sizeLabel: 'volume',
  size: { weight: 30, bands: [{ min: '75000', points: 30 }, { min: '50000', points: 25 }, { min: '25000', points: 18 }, { min: '10000', points: 10 }], positivePoints: 4, emptyPoints: 0 },
  saving: { weight: 20, bands: [{ min: '500000', points: 20 }, { min: '300000', points: 16 }, { min: '150000', points: 12 }, { min: '50000', points: 7 }], positivePoints: 3, emptyPoints: 0 },
  fuelFit: { weight: 15, points: { TYRE_OIL: 15, FO: 13, LDO: 12, HSD_SKO: 10, COAL_BIOMASS: 5, UNKNOWN: 3, ALREADY_GAS: 0 } },
  contact: { weight: 15, basePoints: { DECISION_MAKER: 8, MANAGER_ENGINEER: 5, UNKNOWN: 2 }, mobileBonus: 4, emailBonus: 3 },
  stage: { weight: 20, points: { NEW: 2, CONTACTED: 5, QUALIFIED: 8, SITE_SURVEY: 12, PROPOSAL_SENT: 15, NEGOTIATION: 18, WON: 20, ON_HOLD: 3, LOST: 0 } },
  priority: { high: 70, medium: 45 },
};

export const DEFAULT_INDUSTRIAL_RUBRIC: ScoreRubric = structuredClone(industrialBase);
export const DEFAULT_TEAAS_RUBRIC: ScoreRubric = {
  ...structuredClone(industrialBase),
  sizeLabel: 'heatLoad',
  size: { weight: 30, bands: [{ min: '3000000', points: 30 }, { min: '1500000', points: 25 }, { min: '750000', points: 18 }, { min: '300000', points: 10 }], positivePoints: 4, emptyPoints: 0 },
};

function isPlainRecord(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function validPoint(v: unknown): v is number { return Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 100; }
function validateBands(value: unknown, field: string, maxPoints: number): value is ScoreBand[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) throw new BadRequestException(`${field} must contain 1–20 threshold bands.`);
  let prior: Decimal | null = null;
  for (const band of value) {
    if (!isPlainRecord(band) || typeof band.min !== 'string' || !/^(0|[1-9]\d*)(\.\d+)?$/.test(band.min) || !validPoint(band.points) || band.points > maxPoints) throw new BadRequestException(`${field} contains an invalid threshold or point value.`);
    const min = new Decimal(band.min);
    if (prior && min.gte(prior)) throw new BadRequestException(`${field} thresholds must be in strictly descending order.`);
    prior = min;
  }
  return true;
}

export function validateScoreRubric(value: unknown, leadType: 'INDUSTRIAL' | 'TEAAS'): ScoreRubric {
  if (!isPlainRecord(value)) throw new BadRequestException('A scoring rubric object is required.');
  const expectedLabel = leadType === 'INDUSTRIAL' ? 'volume' : 'heatLoad';
  const fields = ['size', 'saving', 'fuelFit', 'contact', 'stage', 'priority'];
  if (value.sizeLabel !== expectedLabel || fields.some(k => !isPlainRecord(value[k]))) throw new BadRequestException(`The ${leadType} rubric is missing required scoring categories.`);
  const size = value.size as Record<string, unknown>;
  const saving = value.saving as Record<string, unknown>;
  const fuelFit = value.fuelFit as Record<string, unknown>;
  const contact = value.contact as Record<string, unknown>;
  const stage = value.stage as Record<string, unknown>;
  const priority = value.priority as Record<string, unknown>;
  const weights = [size.weight, saving.weight, fuelFit.weight, contact.weight, stage.weight];
  if (weights.some(w => !validPoint(w)) || weights.reduce<number>((s, w) => s + Number(w), 0) !== 100) throw new BadRequestException('Category weightages must be whole numbers totaling 100.');
  validateBands(size.bands, `${expectedLabel} bands`, Number(size.weight));
  validateBands(saving.bands, 'Saving bands', Number(saving.weight));
  if (!validPoint(size.positivePoints) || !validPoint(size.emptyPoints) || Number(size.positivePoints) > Number(size.weight) || Number(size.emptyPoints) > Number(size.weight)) throw new BadRequestException('Size fallback points exceed their category weightage.');
  if (!validPoint(saving.positivePoints) || !validPoint(saving.emptyPoints) || Number(saving.positivePoints) > Number(saving.weight) || Number(saving.emptyPoints) > Number(saving.weight)) throw new BadRequestException('Saving fallback points exceed their category weightage.');
  const fuelKeys: IndustrialFuelFit[] = ['TYRE_OIL','FO','LDO','HSD_SKO','COAL_BIOMASS','UNKNOWN','ALREADY_GAS'];
  const contactKeys: ContactQuality[] = ['DECISION_MAKER','MANAGER_ENGINEER','UNKNOWN'];
  const stages: ScoredStage[] = ['NEW','CONTACTED','QUALIFIED','SITE_SURVEY','PROPOSAL_SENT','NEGOTIATION','WON','ON_HOLD','LOST'];
  const fuelPoints = fuelFit.points;
  const contactPoints = contact.basePoints;
  const stagePoints = stage.points;
  if (!isPlainRecord(fuelPoints) || fuelKeys.some(k => !validPoint(fuelPoints[k]) || Number(fuelPoints[k]) > Number(fuelFit.weight))) throw new BadRequestException('Fuel-fit points are invalid or exceed the category weightage.');
  if (!isPlainRecord(contactPoints) || contactKeys.some(k => !validPoint(contactPoints[k]) || Number(contactPoints[k]) > Number(contact.weight))) throw new BadRequestException('Contact points are invalid or exceed the category weightage.');
  if (!isPlainRecord(stagePoints) || stages.some(k => !validPoint(stagePoints[k]) || Number(stagePoints[k]) > Number(stage.weight))) throw new BadRequestException('Stage points are invalid or exceed the category weightage.');
  if (!validPoint(contact.mobileBonus) || !validPoint(contact.emailBonus) || !validPoint(priority.high) || !validPoint(priority.medium) || Number(priority.high) <= Number(priority.medium)) throw new BadRequestException('Contact bonuses or priority boundaries are invalid.');
  return value as unknown as ScoreRubric;
}

function bandPoints(value: string | number | null | undefined, bands: ScoreBand[], positive: number, empty: number): number {
  if (value == null) return empty;
  const amount = new Decimal(value);
  if (!amount.isFinite() || amount.lte(0)) return empty;
  return bands.find(b => amount.gte(b.min))?.points ?? positive;
}

export function scoreWithRubric(input: { sizeValue?: string | number | null; savingValue?: string | number | null; fuelFit: IndustrialFuelFit; contactQuality: ContactQuality; hasMobile: boolean; hasEmail: boolean; stage: ScoredStage }, rubric: ScoreRubric) {
  const sizePoints = bandPoints(input.sizeValue == null ? null : String(input.sizeValue), rubric.size.bands, rubric.size.positivePoints, rubric.size.emptyPoints);
  const savingPoints = bandPoints(input.savingValue == null ? null : String(input.savingValue), rubric.saving.bands, rubric.saving.positivePoints, rubric.saving.emptyPoints);
  const fuelPoints = rubric.fuelFit.points[input.fuelFit];
  const contactPoints = Math.min(rubric.contact.weight, rubric.contact.basePoints[input.contactQuality] + (input.hasMobile ? rubric.contact.mobileBonus : 0) + (input.hasEmail ? rubric.contact.emailBonus : 0));
  const stagePoints = rubric.stage.points[input.stage];
  const breakdown = rubric.sizeLabel === 'volume'
    ? { volume: sizePoints, saving: savingPoints, fuelFit: fuelPoints, contact: contactPoints, stage: stagePoints }
    : { heatLoad: sizePoints, saving: savingPoints, fuelFit: fuelPoints, contact: contactPoints, stage: stagePoints };
  const total = sizePoints + savingPoints + fuelPoints + contactPoints + stagePoints;
  const priority: 'HIGH' | 'MEDIUM' | 'LOW' = total >= rubric.priority.high ? 'HIGH' : total >= rubric.priority.medium ? 'MEDIUM' : 'LOW';
  return { total, priority, breakdown };
}
