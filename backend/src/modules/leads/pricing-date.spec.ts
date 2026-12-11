import { BadRequestException } from '@nestjs/common';
import { parseEffectiveDateRange } from './pricing-date';

describe('parseEffectiveDateRange', () => {
  it('accepts a single day and an open-ended period', () => {
    const result = parseEffectiveDateRange('2026-12-01');
    expect(result.effectiveFrom.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(result.effectiveTo).toBeNull();
  });

  it('accepts inclusive same-day boundaries', () => {
    const result = parseEffectiveDateRange('2026-12-01', '2026-12-01');
    expect(result.effectiveTo?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it.each([['2026-02-30', undefined], ['12/01/2026', undefined], ['2026-12-02', '2026-12-01']])('rejects invalid range %s %s', (from, to) => {
    expect(() => parseEffectiveDateRange(from, to)).toThrow(BadRequestException);
  });
});
