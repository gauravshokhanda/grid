import { detectUnplannedStops, haversineMeters, hasGpsSequenceConflict, istWorkDate, minutesOfDayInIst, parseClock } from './geo';

describe('field activity geography and India business clock', () => {
  it('calculates the known equatorial one-degree distance', () => {
    expect(haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBeCloseTo(111_195, -1);
  });

  it('uses Asia/Kolkata midnight for the stored attendance date', () => {
    expect(istWorkDate(new Date('2026-12-10T18:29:59.999Z')).toISOString()).toBe('2026-12-10T00:00:00.000Z');
    expect(istWorkDate(new Date('2026-12-10T18:30:00.000Z')).toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });

  it('parses valid reporting times and treats invalid or missing values as unset', () => {
    expect(parseClock('09:30')).toBe(570);
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('9:30')).toBeNull();
    expect(parseClock(null)).toBeNull();
    expect(minutesOfDayInIst(new Date('2026-12-10T04:00:00.000Z'))).toBe(570);
  });

  it('flags a 10-minute stationary period only when no customer is within 200 m', () => {
    const points = [0,5,10].map(minute => ({ capturedAt: new Date(`2026-12-11T04:${String(minute).padStart(2,'0')}:00.000Z`), latitude: 17, longitude: 78, sequenceNo: minute }));
    const stops = detectUnplannedStops(points, [], 50, 10);
    expect(stops).toHaveLength(1);
    expect(stops[0].durationSeconds).toBe(600);
    expect(detectUnplannedStops(points, [{ latitude: 17, longitude: 78 }], 50, 10)).toHaveLength(0);
  });

  it('does not bridge a missing GPS period longer than 15 minutes', () => {
    const points = [0,16,20].map(minute => ({ capturedAt: new Date(Date.UTC(2026,11,11,4,minute)), latitude: 17, longitude: 78, sequenceNo: minute }));
    expect(detectUnplannedStops(points, [], 50, 10)).toHaveLength(0);
  });

  it('rejects a different GPS event reusing an existing session sequence number', () => {
    const incoming = [{ sequenceNo: 3, clientEventId: 'gps-event-new-003' }];
    expect(hasGpsSequenceConflict(incoming, [{ sequenceNo: 3, syncKey: 'gps-event-old-003' }])).toBe(true);
    expect(hasGpsSequenceConflict(incoming, [{ sequenceNo: 3, syncKey: 'gps-event-new-003' }])).toBe(false);
  });

  it('rejects duplicate sequence numbers with different event IDs in one batch', () => {
    expect(hasGpsSequenceConflict([{ sequenceNo: 2, clientEventId: 'gps-event-a-002' }, { sequenceNo: 2, clientEventId: 'gps-event-b-002' }], [])).toBe(true);
  });
});
