import { describe, expect, it } from 'vitest';
import { logicalToTime, timeToLogical } from './timeMapping';

const times = [100, 160, 220, 400]; // gap between 220 and 400

describe('timeMapping', () => {
  it('maps exact bars', () => {
    expect(timeToLogical(times, 160)).toBe(1);
    expect(logicalToTime(times, 2)).toBe(220);
  });
  it('interpolates inside gaps by index', () => {
    expect(timeToLogical(times, 310)).toBeCloseTo(2.5);
    expect(logicalToTime(times, 2.5)).toBeCloseTo(310);
  });
  it('extrapolates into the future with last interval', () => {
    const interval = 400 - 220;
    expect(timeToLogical(times, 400 + interval * 3)).toBeCloseTo(6);
    expect(logicalToTime(times, 6)).toBeCloseTo(400 + interval * 3);
  });
  it('extrapolates into the past', () => {
    expect(timeToLogical(times, 40)).toBeCloseTo(-1);
    expect(logicalToTime(times, -1)).toBeCloseTo(40);
  });
  it('round trips', () => {
    for (const t of [10, 100, 190, 399, 401, 900]) {
      expect(logicalToTime(times, timeToLogical(times, t))).toBeCloseTo(t);
    }
  });
  it('handles empty', () => {
    expect(timeToLogical([], 5)).toBe(0);
  });
});
