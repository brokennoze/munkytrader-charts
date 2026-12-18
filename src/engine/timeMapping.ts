/**
 * Pure mapping between unix time and fractional bar index ("logical" index),
 * extrapolating beyond the first/last bar so drawings can live in the future.
 * Bars are indexed, so market gaps (weekends) collapse like in the chart.
 */
export function barInterval(times: readonly number[]): number {
  const n = times.length;
  if (n < 2) return 60;
  const last = times[n - 1] ?? 0;
  const prev = times[n - 2] ?? 0;
  return last - prev > 0 ? last - prev : 60;
}

export function timeToLogical(times: readonly number[], time: number): number {
  const n = times.length;
  if (n === 0) return 0;
  const first = times[0] ?? 0;
  const last = times[n - 1] ?? 0;
  if (time >= last) return n - 1 + (time - last) / barInterval(times);
  if (time <= first) {
    const step = n > 1 ? (times[1] ?? first) - first || 60 : 60;
    return (time - first) / step;
  }
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((times[mid] ?? 0) <= time) lo = mid;
    else hi = mid;
  }
  const t0 = times[lo] ?? 0;
  const t1 = times[hi] ?? t0 + 1;
  return lo + (time - t0) / (t1 - t0);
}

export function logicalToTime(times: readonly number[], logical: number): number {
  const n = times.length;
  if (n === 0) return 0;
  const first = times[0] ?? 0;
  const last = times[n - 1] ?? 0;
  if (logical >= n - 1) return last + (logical - (n - 1)) * barInterval(times);
  if (logical <= 0) {
    const step = n > 1 ? (times[1] ?? first) - first || 60 : 60;
    return first + logical * step;
  }
  const i = Math.floor(logical);
  const t0 = times[i] ?? first;
  const t1 = times[i + 1] ?? t0 + 60;
  return t0 + (logical - i) * (t1 - t0);
}
