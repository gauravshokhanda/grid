import { durationMs } from './auth.utils';

describe('durationMs', () => {
  it.each([
    ['15s', 15_000],
    ['15m', 900_000],
    ['3h', 10_800_000],
    ['7d', 604_800_000],
  ])('parses %s', (value, expected) => {
    expect(durationMs(value, 1)).toBe(expected);
  });

  it('uses the safe configured fallback for missing or malformed durations', () => {
    expect(durationMs(undefined, 42)).toBe(42);
    expect(durationMs('forever', 42)).toBe(42);
  });
});
