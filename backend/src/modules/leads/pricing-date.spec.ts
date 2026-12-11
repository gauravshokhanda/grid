import { BadRequestException } from '@nestjs/common';
import { hasInclusiveRangeOverlap, parseEffectiveDateRange, resolveEffectiveRecord } from './pricing-date';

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

describe('effective dated price resolution', () => {
  const rows = [
    { id: 'base', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null },
    { id: 'overlap', effectiveFrom: new Date('2026-01-15T00:00:00Z'), effectiveTo: new Date('2026-01-20T00:00:00Z') },
  ];
  it('selects latest-start overlapping record and honors inclusive end date', () => {
    expect(resolveEffectiveRecord(rows, new Date('2026-01-15T00:00:00Z'))?.id).toBe('overlap');
    expect(resolveEffectiveRecord(rows, new Date('2026-01-20T00:00:00Z'))?.id).toBe('overlap');
    expect(resolveEffectiveRecord(rows, new Date('2026-01-21T00:00:00Z'))?.id).toBe('base');
  });
  it('falls back to most recent earlier record in a gap and returns null before all records', () => {
    const ended = [
      { id: 'old', effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: new Date('2026-01-05T00:00:00Z') },
      { id: 'future', effectiveFrom: new Date('2026-01-20T00:00:00Z'), effectiveTo: null },
    ];
    expect(resolveEffectiveRecord(ended, new Date('2026-01-12T00:00:00Z'))?.id).toBe('old');
    expect(resolveEffectiveRecord(ended, new Date('2025-12-31T00:00:00Z'))).toBeNull();
  });
  it('detects inclusive overlap for UI validation without rejecting V101 allowed overlaps', () => {
    const proposed = parseEffectiveDateRange('2026-01-20', '2026-01-25');
    expect(hasInclusiveRangeOverlap(rows, proposed)?.id).toBe('overlap');
  });
});
