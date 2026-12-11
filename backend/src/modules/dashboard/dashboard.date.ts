import { BadRequestException } from '@nestjs/common';
import { DashboardQueryDto } from './dashboard.dto';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ALLOWED_RANGES = ['today', 'yesterday', 'lastweek', '3', '6', '12', 'custom'] as const;

export type DashboardWindow = { from: Date; to: Date; label: string };

function istCalendarDate(date: Date): Date {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

function istDateStart(date: Date): Date {
  return new Date(date.getTime() - IST_OFFSET_MS);
}

function dateFromIso(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new BadRequestException('Custom Dashboard dates must use YYYY-MM-DD.');
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.toISOString().slice(0, 10) !== value) throw new BadRequestException('Custom Dashboard date is invalid.');
  return date;
}

function formatDate(date: Date, includeYear = true): string {
  const local = new Date(date.getTime() + IST_OFFSET_MS);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', ...(includeYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).format(local);
}

export function dashboardWindow(dto: DashboardQueryDto, now = new Date()): DashboardWindow {
  const range = dto.range ?? '6';
  if (!(ALLOWED_RANGES as readonly string[]).includes(range)) {
    throw new BadRequestException('Unsupported Dashboard date range.');
  }

  let start: Date;
  let endExclusive: Date;
  let label: string;
  const today = istCalendarDate(now);

  if (range === 'custom') {
    if (!dto.from || !dto.to) throw new BadRequestException('Choose both custom Dashboard dates.');
    start = dateFromIso(dto.from);
    const lastDay = dateFromIso(dto.to);
    if (start > lastDay) throw new BadRequestException('From date must be on or before To date.');
    if (lastDay > today) throw new BadRequestException('Dashboard dates cannot be in the future.');
    endExclusive = new Date(lastDay.getTime() + DAY_MS);
    label = start.getTime() === lastDay.getTime()
      ? formatDate(start)
      : `${formatDate(start, start.getUTCFullYear() !== lastDay.getUTCFullYear())} – ${formatDate(lastDay)}`;
  } else if (range === 'today') {
    start = today;
    endExclusive = new Date(today.getTime() + DAY_MS);
    label = `Today · ${formatDate(today)}`;
  } else if (range === 'yesterday') {
    start = new Date(today.getTime() - DAY_MS);
    endExclusive = today;
    label = `Yesterday · ${formatDate(start)}`;
  } else if (range === 'lastweek') {
    const daysSinceMonday = (new Date(today).getUTCDay() + 6) % 7;
    const thisMonday = new Date(today.getTime() - daysSinceMonday * DAY_MS);
    endExclusive = thisMonday;
    start = new Date(thisMonday.getTime() - 7 * DAY_MS);
    label = `Last week · ${formatDate(start, false)} – ${formatDate(new Date(endExclusive.getTime() - DAY_MS))}`;
  } else {
    const months = Number(range);
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const year = ist.getUTCFullYear();
    const month = ist.getUTCMonth();
    endExclusive = new Date(Date.UTC(year, month, 1));
    start = new Date(Date.UTC(year, month - months, 1));
    label = `Last ${months} full months`;
  }

  const from = istDateStart(start);
  const to = istDateStart(endExclusive);
  return { from, to, label };
}

export function previousDashboardWindow(window: DashboardWindow, range: string): DashboardWindow {
  if (['3', '6', '12'].includes(range)) {
    const months = Number(range);
    const startIst = new Date(window.from.getTime() + IST_OFFSET_MS);
    const prevEndIst = new Date(Date.UTC(startIst.getUTCFullYear(), startIst.getUTCMonth(), 1));
    const prevStartIst = new Date(Date.UTC(prevEndIst.getUTCFullYear(), prevEndIst.getUTCMonth() - months, 1));
    const prevFrom = istDateStart(prevStartIst);
    const prevTo = istDateStart(prevEndIst);
    return { from: prevFrom, to: prevTo, label: `Previous ${months} full months` };
  }
  const duration = window.to.getTime() - window.from.getTime();
  const from = new Date(window.from.getTime() - duration);
  return { from, to: window.from, label: `Previous period · ${duration / DAY_MS} days` };
}

export type TrendBucket = { label: string; from: Date; to: Date };

function localDateLabel(date: Date, withYear = false): string {
  const local = new Date(date.getTime() + IST_OFFSET_MS);
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', ...(withYear ? { year: '2-digit' } : {}), timeZone: 'UTC',
  }).format(local);
}

export function dashboardTrendBuckets(window: DashboardWindow): TrendBucket[] {
  const firstIst = istCalendarDate(window.from);
  const endIst = istCalendarDate(new Date(window.to.getTime() - 1));
  const dayCount = Math.round((endIst.getTime() - firstIst.getTime()) / DAY_MS) + 1;
  const buckets: TrendBucket[] = [];

  if (dayCount === 1) {
    for (let hour = 0; hour < 24; hour += 2) {
      const start = new Date(firstIst.getTime() + hour * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
      buckets.push({ label: `${String(hour).padStart(2, '0')}:00`, from: istDateStart(start), to: istDateStart(end) });
    }
    return buckets;
  }

  if (dayCount <= 31) {
    for (let day = firstIst; day < endIst || day.getTime() === endIst.getTime(); day = new Date(day.getTime() + DAY_MS)) {
      const next = new Date(day.getTime() + DAY_MS);
      buckets.push({ label: localDateLabel(day), from: istDateStart(day), to: istDateStart(next) });
    }
    return buckets;
  }

  const firstMonth = new Date(Date.UTC(firstIst.getUTCFullYear(), firstIst.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(endIst.getUTCFullYear(), endIst.getUTCMonth(), 1));
  for (let month = firstMonth; month <= endMonth; month = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1))) {
    const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    const from = istDateStart(month) < window.from ? window.from : istDateStart(month);
    const to = istDateStart(next) > window.to ? window.to : istDateStart(next);
    buckets.push({ label: new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(month), from, to });
  }
  return buckets;
}

export function istDayWindow(now = new Date()): { from: Date; to: Date } {
  const start = istCalendarDate(now);
  return { from: istDateStart(start), to: istDateStart(new Date(start.getTime() + DAY_MS)) };
}

export function dashboardRangeOptions() {
  return ALLOWED_RANGES;
}
