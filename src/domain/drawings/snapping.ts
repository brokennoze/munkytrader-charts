import type { Projector } from './geometry';
import type { Anchor, Drawing } from './types';

export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export type MagnetMode = 'off' | 'weak' | 'strong';

/** Index of the bar whose time is closest to `time` (bars sorted ascending). */
export function nearestBarIndex(bars: readonly Bar[], time: number): number {
  if (bars.length === 0) return -1;
  let lo = 0;
  let hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const m = bars[mid];
    if (m && m.time < time) lo = mid + 1;
    else hi = mid;
  }
  const cur = bars[lo];
  const prev = bars[lo - 1];
  if (cur && prev && Math.abs(prev.time - time) <= Math.abs(cur.time - time)) return lo - 1;
  return lo;
}

/**
 * Snap an anchor to the OHLC of the nearest bar.
 * weak: only when within `thresholdPx` vertically; strong: always.
 * Times beyond the data range (future) are never snapped.
 */
export function snapToOHLC(
  anchor: Anchor,
  bars: readonly Bar[],
  proj: Projector,
  mode: MagnetMode,
  thresholdPx = 12,
): Anchor {
  if (mode === 'off' || bars.length === 0) return anchor;
  const first = bars[0];
  const last = bars[bars.length - 1];
  if (!first || !last || anchor.time > last.time || anchor.time < first.time) return anchor;
  const bar = bars[nearestBarIndex(bars, anchor.time)];
  if (!bar) return anchor;
  const y = proj.priceToY(anchor.price);
  let best = bar.close;
  let bestD = Infinity;
  for (const p of [bar.open, bar.high, bar.low, bar.close]) {
    const d = Math.abs(proj.priceToY(p) - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (mode === 'weak' && bestD > thresholdPx) return anchor;
  return { time: bar.time, price: best };
}

/** Snap to the closest anchor of another drawing (pixel distance). */
export function snapToAnchors(
  anchor: Anchor,
  drawings: readonly Drawing[],
  proj: Projector,
  excludeId: string | null,
  thresholdPx = 10,
): Anchor {
  const x = proj.timeToX(anchor.time);
  const y = proj.priceToY(anchor.price);
  let best: Anchor = anchor;
  let bestD = thresholdPx;
  for (const d of drawings) {
    if (d.id === excludeId || !d.visible) continue;
    for (const a of d.anchors) {
      const dd = Math.hypot(proj.timeToX(a.time) - x, proj.priceToY(a.price) - y);
      if (dd <= bestD) {
        bestD = dd;
        best = a;
      }
    }
  }
  return best;
}
