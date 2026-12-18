import type { Point } from './geometry';
import { dist } from './geometry';
import { getTool, type ToolCtx } from './tools';
import type { Drawing } from './types';

export type Hit =
  | { id: string; part: 'body' }
  | { id: string; part: 'handle'; index: number };

export interface HitOptions {
  tol?: number;
  handleTol?: number;
}

/**
 * Handles of the selected drawing win over any body; otherwise the topmost
 * (highest zIndex, then latest) visible drawing under the pointer wins.
 */
export function hitTestAll(
  drawings: readonly Drawing[],
  selectedId: string | null,
  p: Point,
  ctx: ToolCtx,
  opts: HitOptions = {},
): Hit | null {
  const tol = opts.tol ?? 8;
  const handleTol = opts.handleTol ?? 10;

  const sel = selectedId ? drawings.find((d) => d.id === selectedId) : undefined;
  if (sel && sel.visible && !sel.locked) {
    const handles = getTool(sel.kind).handles(sel, ctx);
    let best = -1;
    let bestDist = Infinity;
    handles.forEach((h, i) => {
      const dd = dist(h, p);
      if (dd <= handleTol && dd < bestDist) {
        best = i;
        bestDist = dd;
      }
    });
    if (best >= 0) return { id: sel.id, part: 'handle', index: best };
  }

  let top: Drawing | null = null;
  drawings.forEach((d) => {
    if (!d.visible) return;
    if (!getTool(d.kind).hitTest(d, p, tol, ctx)) return;
    if (!top || d.zIndex >= top.zIndex) top = d;
  });
  const found = top as Drawing | null;
  return found ? { id: found.id, part: 'body' } : null;
}
