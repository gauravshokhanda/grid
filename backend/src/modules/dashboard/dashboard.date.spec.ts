import { BadRequestException } from '@nestjs/common';
import { dashboardTrendBuckets, dashboardWindow, previousDashboardWindow } from './dashboard.date';

describe('Dashboard date windows', () => {
  const now = new Date('2026-12-11T01:00:00.000Z');

  it('uses Asia/Kolkata day boundaries for Today', () => {
    const range = dashboardWindow({ range: 'today' }, now);
    expect(range.from.toISOString()).toBe('2026-12-10T18:30:00.000Z');
    expect(range.to.toISOString()).toBe('2026-12-11T18:30:00.000Z');
    const previous = previousDashboardWindow(range, 'today');
    expect(previous.from.toISOString()).toBe('2026-12-09T18:30:00.000Z');
    expect(previous.to).toEqual(range.from);
  });

  it('uses the last complete week and a matching previous week', () => {
    const range = dashboardWindow({ range: 'lastweek' }, now);
    expect(range.from.toISOString()).toBe('2026-11-29T18:30:00.000Z');
    expect(range.to.toISOString()).toBe('2026-12-06T18:30:00.000Z');
    const previous = previousDashboardWindow(range, 'lastweek');
    expect(previous.from.toISOString()).toBe('2026-11-22T18:30:00.000Z');
    expect(previous.to).toEqual(range.from);
  });

  it('uses the last N complete months, excluding the current month', () => {
    const range = dashboardWindow({ range: '3' }, now);
    expect(range.from.toISOString()).toBe('2026-08-31T18:30:00.000Z');
    expect(range.to.toISOString()).toBe('2026-11-30T18:30:00.000Z');
    const previous = previousDashboardWindow(range, '3');
    expect(previous.from.toISOString()).toBe('2026-05-31T18:30:00.000Z');
    expect(previous.to).toEqual(range.from);
  });

  it('uses inclusive custom dates with exclusive next-day database bounds', () => {
    const range = dashboardWindow({ range: 'custom', from: '2026-12-10', to: '2026-12-11' }, now);
    expect(range.from.toISOString()).toBe('2026-12-09T18:30:00.000Z');
    expect(range.to.toISOString()).toBe('2026-12-11T18:30:00.000Z');
  });

  it('rejects missing, reversed, and future custom dates', () => {
    expect(() => dashboardWindow({ range: 'custom', from: '2026-12-10' }, now)).toThrow(BadRequestException);
    expect(() => dashboardWindow({ range: 'custom', from: '2026-12-11', to: '2026-12-10' }, now)).toThrow(BadRequestException);
    expect(() => dashboardWindow({ range: 'custom', from: '2026-12-10', to: '2026-12-12' }, now)).toThrow(BadRequestException);
  });

  it('creates 12 complete two-hour buckets for a single business date', () => {
    const range = dashboardWindow({ range: 'today' }, now);
    const buckets = dashboardTrendBuckets(range);
    expect(buckets).toHaveLength(12);
    expect(buckets[0].label).toBe('00:00');
    expect(buckets[11].to).toEqual(range.to);
  });
});
