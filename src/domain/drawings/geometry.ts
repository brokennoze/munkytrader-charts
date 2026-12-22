export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  width: number;
  height: number;
}

/** Maps chart coordinates to pixels. Implementations extrapolate beyond data. */
export interface Projector {
  timeToX(time: number): number;
  priceToY(price: number): number;
}

export type Shape =
  | { t: 'seg'; a: Point; b: Point }
  | { t: 'rect'; a: Point; b: Point; fill: boolean }
  | { t: 'ellipse'; a: Point; b: Point; fill: boolean }
  | { t: 'text'; at: Point; text: string; w: number; h: number }
  | { t: 'label'; at: Point; text: string };

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** Extend the ray a->b until it leaves the bounds (with margin). Returns far end. */
export function extendRay(a: Point, b: Point, bounds: Bounds): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return b;
  const m = 50;
  let tMax = Infinity;
  if (dx > 0) tMax = Math.min(tMax, (bounds.width + m - a.x) / dx);
  if (dx < 0) tMax = Math.min(tMax, (-m - a.x) / dx);
  if (dy > 0) tMax = Math.min(tMax, (bounds.height + m - a.y) / dy);
  if (dy < 0) tMax = Math.min(tMax, (-m - a.y) / dy);
  if (!Number.isFinite(tMax) || tMax < 1) tMax = 1;
  return { x: a.x + dx * tMax, y: a.y + dy * tMax };
}

export function normRect(a: Point, b: Point): { x0: number; y0: number; x1: number; y1: number } {
  return {
    x0: Math.min(a.x, b.x),
    y0: Math.min(a.y, b.y),
    x1: Math.max(a.x, b.x),
    y1: Math.max(a.y, b.y),
  };
}

export function pointInRect(p: Point, a: Point, b: Point, pad = 0): boolean {
  const r = normRect(a, b);
  return p.x >= r.x0 - pad && p.x <= r.x1 + pad && p.y >= r.y0 - pad && p.y <= r.y1 + pad;
}

export function distToRectBorder(p: Point, a: Point, b: Point): number {
  const r = normRect(a, b);
  const tl = { x: r.x0, y: r.y0 };
  const tr = { x: r.x1, y: r.y0 };
  const br = { x: r.x1, y: r.y1 };
  const bl = { x: r.x0, y: r.y1 };
  return Math.min(
    distToSegment(p, tl, tr),
    distToSegment(p, tr, br),
    distToSegment(p, br, bl),
    distToSegment(p, bl, tl),
  );
}

export function hitShape(shape: Shape, p: Point, tol: number): boolean {
  switch (shape.t) {
    case 'seg':
      return distToSegment(p, shape.a, shape.b) <= tol;
    case 'rect':
      return shape.fill
        ? pointInRect(p, shape.a, shape.b, tol)
        : distToRectBorder(p, shape.a, shape.b) <= tol;
    case 'ellipse': {
      const r = normRect(shape.a, shape.b);
      const rx = Math.max(1, (r.x1 - r.x0) / 2);
      const ry = Math.max(1, (r.y1 - r.y0) / 2);
      const cx = (r.x0 + r.x1) / 2;
      const cy = (r.y0 + r.y1) / 2;
      const nx = (p.x - cx) / (rx + tol);
      const ny = (p.y - cy) / (ry + tol);
      const d2 = nx * nx + ny * ny;
      if (shape.fill) return d2 <= 1;
      const ix = (p.x - cx) / Math.max(1, rx - tol);
      const iy = (p.y - cy) / Math.max(1, ry - tol);
      return d2 <= 1 && ix * ix + iy * iy >= 1;
    }
    case 'text':
      return pointInRect(
        p,
        { x: shape.at.x, y: shape.at.y - shape.h },
        { x: shape.at.x + shape.w, y: shape.at.y },
        tol,
      );
    case 'label':
      return false;
  }
}

/** Distance from a point to the closest non-label shape (for topmost/closest picks). */
export function distToShapes(shapes: Shape[], p: Point): number {
  let best = Infinity;
  for (const s of shapes) {
    if (s.t === 'seg') best = Math.min(best, distToSegment(p, s.a, s.b));
    else if (s.t === 'rect') best = Math.min(best, pointInRect(p, s.a, s.b) && s.fill ? 0 : distToRectBorder(p, s.a, s.b));
    else if (s.t === 'ellipse') best = Math.min(best, hitShape(s, p, 0) ? 0 : distToRectBorder(p, s.a, s.b));
    else if (s.t === 'text') best = Math.min(best, hitShape(s, p, 0) ? 0 : Infinity);
  }
  return best;
}
