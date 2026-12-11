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
