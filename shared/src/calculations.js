"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateIndustrialEstimate = calculateIndustrialEstimate;
exports.scoreIndustrialLead = scoreIndustrialLead;
const decimal_js_1 = require("decimal.js");
decimal_js_1.default.set({ precision: 32, rounding: decimal_js_1.default.ROUND_HALF_UP });
const decimal = (value) => new decimal_js_1.default(value);
const nullablePositive = (value) => value == null ? null : decimal(value);
const output = (value) => value?.toDecimalPlaces(4).toFixed(4) ?? null;
function calculateIndustrialEstimate(input) {
    if (!Number.isInteger(input.workingDaysPerMonth) || input.workingDaysPerMonth <= 0 || input.workingDaysPerMonth > 31) {
        throw new RangeError('workingDaysPerMonth must be an integer from 1 to 31.');
    }
    const explicitFactor = nullablePositive(input.kgLpgPerUnit);
    let factor = explicitFactor;
    let factorSource = 'MASTER';
    if (!factor) {
        const ncv = nullablePositive(input.ncvKcalPerUnit);
        const efficiency = nullablePositive(input.combustionEfficiencyPercent);
        if (!ncv || !efficiency)
            throw new RangeError('Fuel conversion factor is not available for this fuel.');
        factor = ncv.mul(efficiency.div(100)).div(new decimal_js_1.default(11_300).mul(0.95));
        factorSource = 'DERIVED';
    }
    if (!factor.isFinite() || factor.lte(0))
        throw new RangeError('Fuel conversion factor must be positive.');
    const min = nullablePositive(input.dailyMin);
    const max = nullablePositive(input.dailyMax);
    let daily = null;
    if (min && max)
        daily = min.plus(max).div(2);
    else if (min)
        daily = min;
    else if (max)
        daily = max;
    let monthly = nullablePositive(input.monthlyQuantity);
    if (!daily && monthly)
        daily = monthly.div(input.workingDaysPerMonth);
    if (!monthly && daily)
        monthly = daily.mul(input.workingDaysPerMonth);
    const hours = nullablePositive(input.hoursPerDay);
    if (hours && hours.gt(24))
        throw new RangeError('hoursPerDay cannot exceed 24.');
    const hourly = daily && hours && hours.gt(0) ? daily.div(hours) : null;
    const currentFuelPrice = nullablePositive(input.currentFuelPrice) ?? decimal(input.benchmarkFuelPrice);
    if (currentFuelPrice.lt(0))
        throw new RangeError('Fuel price cannot be negative.');
    const transport = decimal(input.transportPerUnit);
    const maintenance = decimal(input.maintenancePercent).div(100);
    const preHeat = decimal(input.preHeatPerUnit);
    const liquidAllIn = currentFuelPrice.plus(transport).mul(new decimal_js_1.default(1).plus(maintenance)).plus(preHeat);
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
        ? savingMonthly.div(currentMonthlyCost).mul(100)
        : null;
    const co2Factor = nullablePositive(input.co2KgPerUnit);
    const co2Avoided = monthly && lpgMonthly && co2Factor
        ? monthly.mul(co2Factor).minus(lpgMonthly.mul(input.lpgCo2KgPerKg))
        : null;
    return {
        fuelFactorKgLpgPerUnit: factor.toDecimalPlaces(8).toFixed(8),
        factorSource,
        dailyQuantity: output(daily),
        monthlyQuantity: output(monthly),
        hourlyQuantity: output(hourly),
        lpgKgPerHour: output(lpgHourly),
        lpgKgPerDay: output(lpgDaily),
        lpgKgPerMonth: output(lpgMonthly),
        liquidAllInPerUnit: output(liquidAllIn),
        lpgCostPerDisplacedUnit: output(lpgCost),
        savingPerUnit: output(savingPerUnit),
        savingPerHour: output(savingHourly),
        savingPerDay: output(savingDaily),
        savingPerMonth: output(savingMonthly),
        savingPerYear: output(savingYearly),
        savingPercent: output(savingPercent),
        co2AvoidedKgPerMonth: output(co2Avoided),
    };
}
function scoreIndustrialLead(input) {
    const volume = nullablePositive(input.lpgKgPerMonth);
    const saving = input.savingPerMonth == null ? null : decimal(input.savingPerMonth);
    const volumePoints = !volume ? 0 : volume.gte(75_000) ? 30 : volume.gte(50_000) ? 25 : volume.gte(25_000) ? 18 : volume.gte(10_000) ? 10 : 4;
    const savingPoints = !saving || saving.lte(0) ? 0 : saving.gte(500_000) ? 20 : saving.gte(300_000) ? 16 : saving.gte(150_000) ? 12 : saving.gte(50_000) ? 7 : 3;
    const fuelPoints = { TYRE_OIL: 15, FO: 13, LDO: 12, HSD_SKO: 10, COAL_BIOMASS: 5, UNKNOWN: 3, ALREADY_GAS: 0 };
    const contactPoints = (input.contactQuality === 'DECISION_MAKER' ? 8 : input.contactQuality === 'MANAGER_ENGINEER' ? 5 : 2) + (input.hasMobile ? 4 : 0) + (input.hasEmail ? 3 : 0);
    const stagePoints = { NEW: 2, CONTACTED: 5, QUALIFIED: 8, SITE_SURVEY: 12, PROPOSAL_SENT: 15, NEGOTIATION: 18, WON: 20, ON_HOLD: 3, LOST: 0 };
    const breakdown = { volume: volumePoints, saving: savingPoints, fuelFit: fuelPoints[input.fuelFit], contact: contactPoints, stage: stagePoints[input.stage] };
    const total = Object.values(breakdown).reduce((sum, points) => sum + points, 0);
    return { total, priority: total >= 70 ? 'HIGH' : total >= 45 ? 'MEDIUM' : 'LOW', breakdown };
}
//# sourceMappingURL=calculations.js.map