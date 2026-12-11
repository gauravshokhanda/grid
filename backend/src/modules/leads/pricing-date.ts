import { BadRequestException } from '@nestjs/common';

export function parseEffectiveDateRange(from: string, to?: string | null): { effectiveFrom: Date; effectiveTo: Date | null } {
  const parse = (value: string, label: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException(`${label} must use YYYY-MM-DD.`);
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException(`${label} must be a valid date.`);
    return date;
  };
  const effectiveFrom = parse(from, 'Effective from');
  const effectiveTo = to ? parse(to, 'Effective to') : null;
  if (effectiveTo && effectiveTo < effectiveFrom) throw new BadRequestException('Effective to cannot be earlier than effective from.');
  return { effectiveFrom, effectiveTo };
}

export function resolveEffectiveRecord<T extends { id?: string; effectiveFrom: Date; effectiveTo: Date | null; createdAt?: Date }>(records: T[], onDate: Date): T | null {
  const byStart = (a: T, b: T) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime()
    || ((b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
    || String(b.id ?? '').localeCompare(String(a.id ?? ''));
  const eligible = records.filter(row => row.effectiveFrom <= onDate).sort(byStart);
  return eligible.find(row => row.effectiveTo == null || row.effectiveTo >= onDate) ?? eligible[0] ?? null;
}

export function hasInclusiveRangeOverlap<T extends { id?: string; effectiveFrom: Date; effectiveTo: Date | null }>(records: T[], range: { effectiveFrom: Date; effectiveTo: Date | null }, exceptId?: string): T | null {
  return records.filter(row => row.id !== exceptId
    && row.effectiveFrom <= (range.effectiveTo ?? new Date('9999-12-31T00:00:00.000Z'))
    && range.effectiveFrom <= (row.effectiveTo ?? new Date('9999-12-31T00:00:00.000Z')))
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0] ?? null;
}
