/**
 * Local copy of the shared calculation engine for backend use.
 * Mirrors shared/src/calculations.ts — update together when logic changes.
 */
import Decimal from 'decimal.js';

Decimal.set({ precision: 32, rounding: Decimal.ROUND_HALF_UP });

type DecimalInput = Decimal.Value;

export type IndustrialFuelFit = 'TYRE_OIL' | 'FO' | 'LDO' | 'HSD_SKO' | 'COAL_BIOMASS' | 'UNKNOWN' | 'ALREADY_GAS';
export type ContactQuality = 'DECISION_MAKER' | 'MANAGER_ENGINEER' | 'UNKNOWN';
export type ScoredStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY' | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'WON' | 'ON_HOLD' | 'LOST';

export interface IndustrialEstimateInput {
  dailyMin?: DecimalInput | null;
  dailyMax?: DecimalInput | null;
  monthlyQuantity?: DecimalInput | null;
  hoursPerDay?: DecimalInput | null;
  workingDaysPerMonth: number;
  currentFuelPrice?: DecimalInput | null;
  benchmarkFuelPrice: DecimalInput;
  kgLpgPerUnit?: DecimalInput | null;
  ncvKcalPerUnit?: DecimalInput | null;
  combustionEfficiencyPercent?: DecimalInput | null;
  co2KgPerUnit?: DecimalInput | null;
  lpgPricePerKg: DecimalInput;
  netOffPerKg: DecimalInput;
  transportPerUnit: DecimalInput;
  maintenancePercent: DecimalInput;
  preHeatPerUnit: DecimalInput;
  lpgCo2KgPerKg: DecimalInput;
}

export interface IndustrialEstimate {
  fuelFactorKgLpgPerUnit: string;
  factorSource: 'MASTER' | 'DERIVED';
  dailyQuantity: string | null;
  monthlyQuantity: string | null;
  hourlyQuantity: string | null;
  lpgKgPerHour: string | null;
  lpgKgPerDay: string | null;
  lpgKgPerMonth: string | null;
  liquidAllInPerUnit: string;
  lpgCostPerDisplacedUnit: string;
  savingPerUnit: string;
  savingPerHour: string | null;
  savingPerDay: string | null;
  savingPerMonth: string | null;
  savingPerYear: string | null;
  savingPercent: string | null;
  co2AvoidedKgPerMonth: string | null;
}

export interface LeadScoreInput {
  lpgKgPerMonth?: DecimalInput | null;
  savingPerMonth?: DecimalInput | null;
  fuelFit: IndustrialFuelFit;
  contactQuality: ContactQuality;
  hasMobile: boolean;
  hasEmail: boolean;
  stage: ScoredStage;
}

export interface ScoreResult {
  total: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  breakdown: { volume: number; saving: number; fuelFit: number; contact: number; stage: number };
}

const decimal = (value: DecimalInput) => new Decimal(value);
const nullablePositive = (value?: DecimalInput | null) => value == null ? null : decimal(value);
const output = (value: Decimal | null) => value?.toDecimalPlaces(4).toFixed(4) ?? null;

export function calculateIndustrialEstimate(input: IndustrialEstimateInput): IndustrialEstimate {
  if (!Number.isInteger(input.workingDaysPerMonth) || input.workingDaysPerMonth <= 0 || input.workingDaysPerMonth > 31) {
    throw new RangeError('workingDaysPerMonth must be an integer from 1 to 31.');
  }
  const explicitFactor = nullablePositive(input.kgLpgPerUnit);
  let factor = explicitFactor;
  let factorSource: IndustrialEstimate['factorSource'] = 'MASTER';
  if (!factor) {
    const ncv = nullablePositive(input.ncvKcalPerUnit);
    const efficiency = nullablePositive(input.combustionEfficiencyPercent);
    if (!ncv || !efficiency) throw new RangeError('Fuel conversion factor is not available for this fuel.');
    factor = ncv.mul(efficiency.div(100)).div(new Decimal(11_300).mul(0.95));
    factorSource = 'DERIVED';
  }
  if (!factor.isFinite() || factor.lte(0)) throw new RangeError('Fuel conversion factor must be positive.');

  const min = nullablePositive(input.dailyMin);
  const max = nullablePositive(input.dailyMax);
  let daily: Decimal | null = null;
  if (min && max) daily = min.plus(max).div(2);
  else if (min) daily = min;
  else if (max) daily = max;
  let monthly = nullablePositive(input.monthlyQuantity);
  if (!daily && monthly) daily = monthly.div(input.workingDaysPerMonth);
  if (!monthly && daily) monthly = daily.mul(input.workingDaysPerMonth);
  const hours = nullablePositive(input.hoursPerDay);
  if (hours && hours.gt(24)) throw new RangeError('hoursPerDay cannot exceed 24.');
  const hourly = daily && hours && hours.gt(0) ? daily.div(hours) : null;

  const currentFuelPrice = nullablePositive(input.currentFuelPrice) ?? decimal(input.benchmarkFuelPrice);
  if (currentFuelPrice.lt(0)) throw new RangeError('Fuel price cannot be negative.');
  const transport = decimal(input.transportPerUnit);
  const maintenance = decimal(input.maintenancePercent).div(100);
  const preHeat = decimal(input.preHeatPerUnit);
  const liquidAllIn = currentFuelPrice.plus(transport).mul(new Decimal(1).plus(maintenance)).plus(preHeat);
  const lpgCost = decimal(input.lpgPricePerKg).minus(input.netOffPerKg).mul(factor);
  const savingPerUnit = liquidAllIn.minus(lpgCost);
  const lpgHourly = hourly?.mul(factor) ?? null;
  const lpgDaily = daily?.mul(factor) ?? null;
  const lpgMonthly = monthly?.mul(factor) ?? null;
  const savingHourly = hourly?.mul(savingPerUnit) ?? null;
  const savingDaily = daily?.mul(savingPerUnit) ?? null;
  const savingMonthly = monthly?.mul(savingPerUnit) ?? null;
  const savingYearly = savingMonthly?.mul(12) ?? null;
  const currentMonthlyCost = monthly?.mul(liquidAllIn) ?? null;
  const savingPercent = savingMonthly && currentMonthlyCost && currentMonthlyCost.gt(0)
    ? savingMonthly.div(currentMonthlyCost).mul(100) : null;
  const co2Factor = nullablePositive(input.co2KgPerUnit);
  const co2Avoided = monthly && lpgMonthly && co2Factor
    ? monthly.mul(co2Factor).minus(lpgMonthly.mul(input.lpgCo2KgPerKg)) : null;

  return {
    fuelFactorKgLpgPerUnit: factor.toDecimalPlaces(8).toFixed(8),
    factorSource,
    dailyQuantity: output(daily),
    monthlyQuantity: output(monthly),
    hourlyQuantity: output(hourly),
    lpgKgPerHour: output(lpgHourly),
    lpgKgPerDay: output(lpgDaily),
    lpgKgPerMonth: output(lpgMonthly),
    liquidAllInPerUnit: output(liquidAllIn)!,
    lpgCostPerDisplacedUnit: output(lpgCost)!,
    savingPerUnit: output(savingPerUnit)!,
    savingPerHour: output(savingHourly),
    savingPerDay: output(savingDaily),
    savingPerMonth: output(savingMonthly),
    savingPerYear: output(savingYearly),
    savingPercent: output(savingPercent),
    co2AvoidedKgPerMonth: output(co2Avoided),
  };
}

// ─── Retail calculation types ─────────────────────────────────────────────────

export interface RetailCalcLine {
  cylinderType: string;
  quantityPerMonth: string;
  ourPrice?: string | null;       // our price incl. GST; 0/null → use admin list price
  discountWeOffer?: string | null; // discount we offer to customer (od)
}

export interface RetailPriceEntry {
  priceInclGst: string; // admin list price incl. GST
  margin: string;       // admin margin per cylinder
}

export interface RetailLineResult {
  cylinderType: string;
  quantityPerMonth: string;
  ourPrice: string;
  marginPerCyl: string;
  marginPerMonth: string;
  dealValuePerMonth: string;
}

export interface RetailEstimate {
  totalCylinders: string;
  dealValuePerMonth: string;
  dealValuePerYear: string;
  marginPerMonth: string;
  marginPerYear: string;
  score: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  lines: RetailLineResult[];
}

/**
 * Calculates retail lead deal value and margin from cylinder lines.
 * Mirrors the rcalc() function in the V101 reference HTML.
 *
 * margin_per_cyl = admin_margin[type] − discountWeOffer
 * our_price      = line.ourPrice (if > 0) else admin_list_price[type]
 * marginPerMonth = Σ qty × margin_per_cyl
 * dealPerMonth   = Σ qty × our_price
 * score          = straight-line 0–100 on marginPerMonth (lo=10 000, hi=5 00 000)
 */
export function calculateRetailLead(
  lines: RetailCalcLine[],
  priceList: Record<string, RetailPriceEntry>,
): RetailEstimate {
  let totalCyl = new Decimal(0);
  let dealMo = new Decimal(0);
  let mMo = new Decimal(0);
  const lineResults: RetailLineResult[] = [];

  for (const line of lines) {
    const qty = new Decimal(line.quantityPerMonth || '0');
    if (qty.lte(0)) continue;

    const entry = priceList[line.cylinderType];
    const listPrice = entry ? new Decimal(entry.priceInclGst) : new Decimal(0);
    const listMargin = entry ? new Decimal(entry.margin) : new Decimal(0);

    const explicitOur = line.ourPrice ? new Decimal(line.ourPrice) : new Decimal(0);
    const our = explicitOur.gt(0) ? explicitOur : listPrice;

    const od = line.discountWeOffer ? new Decimal(line.discountWeOffer) : new Decimal(0);
    const marginPerCyl = listMargin.minus(od);

    const lineMo = qty.mul(marginPerCyl);
    const lineDealMo = qty.mul(our);

    totalCyl = totalCyl.plus(qty);
    dealMo = dealMo.plus(lineDealMo);
    mMo = mMo.plus(lineMo);

    lineResults.push({
      cylinderType: line.cylinderType,
      quantityPerMonth: qty.toDecimalPlaces(3).toFixed(3),
      ourPrice: our.toDecimalPlaces(4).toFixed(4),
      marginPerCyl: marginPerCyl.toDecimalPlaces(4).toFixed(4),
      marginPerMonth: lineMo.toDecimalPlaces(4).toFixed(4),
      dealValuePerMonth: lineDealMo.toDecimalPlaces(4).toFixed(4),
    });
  }

  const dealYr = dealMo.mul(12);
  const mYr = mMo.mul(12);

  const LO = new Decimal(10_000);
  const HI = new Decimal(500_000);
  let score: number;
  if (mMo.lte(LO)) score = 0;
  else if (mMo.gte(HI)) score = 100;
  else score = Math.round(mMo.minus(LO).div(HI.minus(LO)).mul(100).toNumber());

  const priority: 'HIGH' | 'MEDIUM' | 'LOW' = score >= 70 ? 'HIGH' : score >= 45 ? 'MEDIUM' : 'LOW';

  return {
    totalCylinders: totalCyl.toDecimalPlaces(3).toFixed(3),
    dealValuePerMonth: dealMo.toDecimalPlaces(4).toFixed(4),
    dealValuePerYear: dealYr.toDecimalPlaces(4).toFixed(4),
    marginPerMonth: mMo.toDecimalPlaces(4).toFixed(4),
    marginPerYear: mYr.toDecimalPlaces(4).toFixed(4),
    score,
    priority,
    lines: lineResults,
  };
}

// ─── TEaaS calculation types ───────────────────────────────────────────────────

/** One heat-generating equipment line inside a TEaaS lead */
export interface TeaasEquipmentLine {
  type: 'Boiler' | 'Thermic fluid heater' | 'Hot water generator' | 'Hot air generator' | 'Others';
  /** Boiler: rated steam output (kg/hr) */
  steam?: number | null;
  /** Non-boiler: heat output (kcal/hr) */
  kcal?: number | null;
  /** Operating hours per day */
  hrsPerDay: number;
  /** Operating days per month */
  dpm: number;
}

export interface TeaasCalcInput {
  equipment: TeaasEquipmentLine[];
  /** Current monthly fuel cost (₹) */
  currentFuelCost?: number | null;
  /** TEaaS tariff for steam (₹/tonne) */
  tariffSteam?: number | null;
  /** TEaaS tariff for heat (₹/1000 kcal) */
  tariffKcal?: number | null;
  stage: ScoredStage;
  /** Current fuel name for fuelFit scoring */
  currentFuelName?: string | null;
  contactQuality: ContactQuality;
  hasMobile: boolean;
  hasEmail: boolean;
}

const KCAL_PER_KG_STEAM = 600;

function eqKcal(line: TeaasEquipmentLine): number {
  if (line.type === 'Boiler') {
    return (line.steam ?? 0) * KCAL_PER_KG_STEAM;
  }
  return line.kcal ?? 0;
}

export interface TeaasEstimate {
  /** Total heat load (Gcal/month) */
  gcalPerMonth: string;
  /** Boiler steam output (tonnes/month) — null if no boiler */
  steamTonnesPerMonth: string | null;
  /** Non-boiler kcal/month */
  kcalNonSteamPerMonth: string | null;
  /** TEaaS bill at given tariff (₹/month) */
  billPerMonth: string | null;
  /** Customer's current monthly fuel cost (₹) */
  currentCostPerMonth: string | null;
  /** Monthly saving = current cost − TEaaS bill (₹) */
  savingPerMonth: string | null;
  score: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  scoreBreakdown: { heatLoad: number; saving: number; fuelFit: number; contact: number; stage: number };
}

function deriveFuelFitFromName(name: string | null | undefined): IndustrialFuelFit {
  if (!name) return 'UNKNOWN';
  const n = name.toLowerCase();
  if (n.includes('tyre') || n.includes('tire')) return 'TYRE_OIL';
  if (n.includes('furnace oil') || n === 'fo' || n.includes('lshs')) return 'FO';
  if (n.includes('ldo') || n.includes('light diesel oil')) return 'LDO';
  if (n.includes('hsd') || n.includes('high speed diesel') || n.includes('sko') || n.includes('kerosene') || (n.includes('diesel') && !n.includes('light'))) return 'HSD_SKO';
  if (n.includes('coal') || n.includes('biomass') || n.includes('wood') || n.includes('briquette') || n.includes('bagasse') || n.includes('rice husk') || n.includes('pellet')) return 'COAL_BIOMASS';
  if (n.includes('png') || n.includes('lpg') || n.includes('natural gas') || n.includes('gas')) return 'ALREADY_GAS';
  return 'UNKNOWN';
}

/**
 * TEaaS calculation engine. Mirrors tcalc() from V101 reference HTML.
 *
 * Heat load: Σ eqKcal(e) × hrs × dpm / 1e6  (Gcal/month)
 * Boiler:    steamTMo = steam(kg/hr) × hrs × dpm / 1000  (tonnes/month)
 * Non-boiler: kcalNonSteam = kcal/hr × hrs × dpm
 * TEaaS bill  = steamTMo × tariffSteam + (kcalNonSteam/1000) × tariffKcal
 * Saving      = currentCost − bill
 */
export function calculateTeaasLead(input: TeaasCalcInput): TeaasEstimate {
  let gcalMo = 0;
  let steamTMo = 0;
  let kcalNonSteamMo = 0;

  for (const eq of input.equipment) {
    const hrs = eq.hrsPerDay || 0;
    const dpm = eq.dpm || 0;
    const kcalRate = eqKcal(eq);
    gcalMo += (kcalRate * hrs * dpm) / 1_000_000;
    if (eq.type === 'Boiler') {
      steamTMo += ((eq.steam ?? 0) * hrs * dpm) / 1000;
    } else {
      kcalNonSteamMo += (eq.kcal ?? 0) * hrs * dpm;
    }
  }

  const tSteam = input.tariffSteam ?? null;
  const tKcal = input.tariffKcal ?? null;
  let bill: number | null = null;
  if (tSteam != null || tKcal != null) {
    bill = (steamTMo * (tSteam ?? 0)) + ((kcalNonSteamMo / 1000) * (tKcal ?? 0));
  }

  const cost = input.currentFuelCost ?? null;
  const saving = bill != null && cost != null ? cost - bill : null;

  // Scoring (mirrors V101 tcalc scoring: heat load in kcal/month)
  const kcalMo = gcalMo * 1_000_000;
  const heatLoadPts = kcalMo >= 3_000_000 ? 30 : kcalMo >= 1_500_000 ? 25 : kcalMo >= 750_000 ? 18 : kcalMo >= 300_000 ? 10 : kcalMo > 0 ? 4 : 0;
  const savingPts = saving == null || saving <= 0 ? 0 : saving >= 500_000 ? 20 : saving >= 300_000 ? 16 : saving >= 150_000 ? 12 : saving >= 50_000 ? 7 : 3;
  const fuelFit = deriveFuelFitFromName(input.currentFuelName);
  const fuelFitPts: Record<IndustrialFuelFit, number> = { TYRE_OIL: 15, FO: 13, LDO: 12, HSD_SKO: 10, COAL_BIOMASS: 5, UNKNOWN: 3, ALREADY_GAS: 0 };
  const contactBasePts = input.contactQuality === 'DECISION_MAKER' ? 8 : input.contactQuality === 'MANAGER_ENGINEER' ? 5 : 2;
  const contactPts = Math.min(15, contactBasePts + (input.hasMobile ? 4 : 0) + (input.hasEmail ? 3 : 0));
  const stagePts: Record<ScoredStage, number> = { NEW: 2, CONTACTED: 5, QUALIFIED: 8, SITE_SURVEY: 12, PROPOSAL_SENT: 15, NEGOTIATION: 18, WON: 20, ON_HOLD: 3, LOST: 0 };
  const scoreBreakdown = { heatLoad: heatLoadPts, saving: savingPts, fuelFit: fuelFitPts[fuelFit], contact: contactPts, stage: stagePts[input.stage] };
  const score = Object.values(scoreBreakdown).reduce((s, v) => s + v, 0);
  const priority: 'HIGH' | 'MEDIUM' | 'LOW' = score >= 70 ? 'HIGH' : score >= 45 ? 'MEDIUM' : 'LOW';

  const fmt4 = (n: number | null) => n == null ? null : n.toFixed(4);

  return {
    gcalPerMonth: gcalMo.toFixed(6),
    steamTonnesPerMonth: steamTMo > 0 ? steamTMo.toFixed(4) : null,
    kcalNonSteamPerMonth: kcalNonSteamMo > 0 ? kcalNonSteamMo.toFixed(4) : null,
    billPerMonth: fmt4(bill),
    currentCostPerMonth: fmt4(cost),
    savingPerMonth: fmt4(saving),
    score,
    priority,
    scoreBreakdown,
  };
}

// ─── Industrial scoring ───────────────────────────────────────────────────────

export function scoreIndustrialLead(input: LeadScoreInput): ScoreResult {
  const volume = nullablePositive(input.lpgKgPerMonth);
  const saving = input.savingPerMonth == null ? null : decimal(input.savingPerMonth);
  const volumePoints = !volume ? 0 : volume.gte(75_000) ? 30 : volume.gte(50_000) ? 25 : volume.gte(25_000) ? 18 : volume.gte(10_000) ? 10 : 4;
  const savingPoints = !saving || saving.lte(0) ? 0 : saving.gte(500_000) ? 20 : saving.gte(300_000) ? 16 : saving.gte(150_000) ? 12 : saving.gte(50_000) ? 7 : 3;
  const fuelPoints: Record<IndustrialFuelFit, number> = { TYRE_OIL: 15, FO: 13, LDO: 12, HSD_SKO: 10, COAL_BIOMASS: 5, UNKNOWN: 3, ALREADY_GAS: 0 };
  const contactPoints = (input.contactQuality === 'DECISION_MAKER' ? 8 : input.contactQuality === 'MANAGER_ENGINEER' ? 5 : 2) + (input.hasMobile ? 4 : 0) + (input.hasEmail ? 3 : 0);
  const stagePoints: Record<ScoredStage, number> = { NEW: 2, CONTACTED: 5, QUALIFIED: 8, SITE_SURVEY: 12, PROPOSAL_SENT: 15, NEGOTIATION: 18, WON: 20, ON_HOLD: 3, LOST: 0 };
  const breakdown = { volume: volumePoints, saving: savingPoints, fuelFit: fuelPoints[input.fuelFit], contact: contactPoints, stage: stagePoints[input.stage] };
  const total = Object.values(breakdown).reduce((sum, points) => sum + points, 0);
  const priority = total >= 70 ? 'HIGH' : total >= 45 ? 'MEDIUM' : 'LOW';
  return { total, priority, breakdown };
}
