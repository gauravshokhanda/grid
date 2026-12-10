import Decimal from 'decimal.js';
export type DecimalInput = Decimal.Value;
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
export declare function calculateIndustrialEstimate(input: IndustrialEstimateInput): IndustrialEstimate;
export type IndustrialFuelFit = 'TYRE_OIL' | 'FO' | 'LDO' | 'HSD_SKO' | 'COAL_BIOMASS' | 'UNKNOWN' | 'ALREADY_GAS';
export type ContactQuality = 'DECISION_MAKER' | 'MANAGER_ENGINEER' | 'UNKNOWN';
export type ScoredStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'SITE_SURVEY' | 'PROPOSAL_SENT' | 'NEGOTIATION' | 'WON' | 'ON_HOLD' | 'LOST';
export interface LeadScoreInput {
    lpgKgPerMonth?: DecimalInput | null;
    savingPerMonth?: DecimalInput | null;
    fuelFit: IndustrialFuelFit;
    contactQuality: ContactQuality;
    hasMobile: boolean;
    hasEmail: boolean;
    stage: ScoredStage;
}
export declare function scoreIndustrialLead(input: LeadScoreInput): {
    readonly total: number;
    readonly priority: "HIGH" | "MEDIUM" | "LOW";
    readonly breakdown: {
        volume: number;
        saving: number;
        fuelFit: number;
        contact: number;
        stage: number;
    };
};
