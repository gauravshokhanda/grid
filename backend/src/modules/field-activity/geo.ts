const EARTH_RADIUS_METERS = 6_371_000;

export function haversineMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (degrees: number) => degrees * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const term = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, term)));
}

export function istWorkDate(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return new Date(`${part('year')}-${part('month')}-${part('day')}T00:00:00.000Z`);
}

export function minutesOfDayInIst(now: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
  return value('hour') * 60 + value('minute');
}

export function parseClock(value?: string | null) {
  if (!value || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(value)) return null;
  const [, hour, minute] = value.match(/^(\d{2}):(\d{2})$/)!;
  return Number(hour) * 60 + Number(minute);
}

export type RoutePoint = { capturedAt: Date; latitude: number; longitude: number; sequenceNo?: number };
export type CustomerPin = { latitude: number; longitude: number };

export function hasGpsSequenceConflict(incoming: Array<{ sequenceNo: number; clientEventId: string }>, stored: Array<{ sequenceNo: number; syncKey: string }>) {
  const incomingBySequence = new Map<number, string>();
  for (const point of incoming) {
    const priorEvent = incomingBySequence.get(point.sequenceNo);
    if (priorEvent && priorEvent !== point.clientEventId) return true;
    incomingBySequence.set(point.sequenceNo, point.clientEventId);
  }
  return stored.some((point) => incomingBySequence.has(point.sequenceNo) && incomingBySequence.get(point.sequenceNo) !== point.syncKey);
}

export function detectUnplannedStops(points: RoutePoint[], customerPins: CustomerPin[], stationaryRadiusMeters: number, minStopMinutes = 10) {
  if (!Number.isFinite(stationaryRadiusMeters) || stationaryRadiusMeters <= 0) return [];
  const ordered = [...points].sort((a,b) => a.capturedAt.getTime() - b.capturedAt.getTime() || (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
  const output: Array<{ startedAt: Date; endedAt: Date; latitude: number; longitude: number; durationSeconds: number }> = [];
  let cluster: RoutePoint[] = [];
  const finish = () => {
    if (cluster.length < 2) return;
    const first = cluster[0], last = cluster[cluster.length - 1];
    const durationMs = last.capturedAt.getTime() - first.capturedAt.getTime();
    const nearCustomer = customerPins.some(pin => haversineMeters(first, pin) <= 200);
    if (durationMs >= minStopMinutes * 60_000 && !nearCustomer) output.push({ startedAt: first.capturedAt, endedAt: last.capturedAt, latitude: first.latitude, longitude: first.longitude, durationSeconds: Math.floor(durationMs / 1000) });
  };
  for (const point of ordered) {
    const first = cluster[0];
    if (!first) { cluster = [point]; continue; }
    const gapMs = point.capturedAt.getTime() - cluster[cluster.length - 1].capturedAt.getTime();
    const withinRadius = haversineMeters(first, point) <= stationaryRadiusMeters;
    if (gapMs > 15 * 60_000 || !withinRadius) { finish(); cluster = [point]; }
    else cluster.push(point);
  }
  finish();
  return output;
}
