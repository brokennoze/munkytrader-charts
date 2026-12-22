import type { Shape } from '../geometry';
import { defineTool, project } from './types';

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const;

/** Level 0 sits at the second anchor, level 1 at the first. */
export function fibLevelPrice(p1: number, p2: number, level: number): number {
  return p2 + (p1 - p2) * level;
}

export const rect = defineTool({
  kind: 'rect',
  label: 'Rectangle',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    return [{ t: 'rect', a: project(a, ctx), b: project(b, ctx), fill: true }];
  },
});

export const ellipse = defineTool({
  kind: 'ellipse',
  label: 'Ellipse',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    return [{ t: 'ellipse', a: project(a, ctx), b: project(b, ctx), fill: true }];
  },
});

export const fib = defineTool({
  kind: 'fib',
  label: 'Fib Retracement',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    const x0 = project(a, ctx).x;
    const x1 = project(b, ctx).x;
    const shapes: Shape[] = [];
    for (const level of FIB_LEVELS) {
      const price = fibLevelPrice(a.price, b.price, level);
      const y = ctx.proj.priceToY(price);
      shapes.push({ t: 'seg', a: { x: x0, y }, b: { x: x1, y } });
      shapes.push({ t: 'label', at: { x: Math.min(x0, x1), y }, text: `${level} (${price.toFixed(2)})` });
    }
    return shapes;
  },
});

export const text = defineTool({
  kind: 'text',
  label: 'Text',
  anchorsRequired: 1,
  placementMode: 'single-click',
  geometry: (d, ctx) => {
    const a = d.anchors[0];
    if (!a) return [];
    const content = d.text ?? 'Text';
    return [{ t: 'text', at: project(a, ctx), text: content, w: content.length * 7, h: 16 }];
  },
});

export const callout = defineTool({
  kind: 'callout',
  label: 'Price Callout',
  anchorsRequired: 1,
  placementMode: 'single-click',
  geometry: (d, ctx) => {
    const a = d.anchors[0];
    if (!a) return [];
    const content = d.text?.trim() || a.price.toFixed(2);
    return [{ t: 'text', at: project(a, ctx), text: content, w: Math.max(48, content.length * 7.5 + 10), h: 20 }];
  },
});

export const measure = defineTool({
  kind: 'measure',
  label: 'Measure',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    const pa = project(a, ctx);
    const pb = project(b, ctx);
    const delta = b.price - a.price;
    const pct = a.price !== 0 ? (delta / a.price) * 100 : 0;
    const secs = b.time - a.time;
    return [
      { t: 'rect', a: pa, b: pb, fill: true },
      { t: 'seg', a: pa, b: pb },
      {
        t: 'label',
        at: pb,
        text: `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} (${pct.toFixed(2)}%) ${Math.round(secs / 60)}m`,
      },
    ];
  },
});

export const pricerange = defineTool({
  kind: 'pricerange',
  label: 'Price Range',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    const pa = project(a, ctx);
    const pb = project(b, ctx);
    const midX = (pa.x + pb.x) / 2;
    const delta = b.price - a.price;
    const pct = a.price !== 0 ? (delta / a.price) * 100 : 0;
    return [
      { t: 'rect', a: pa, b: pb, fill: true },
      { t: 'seg', a: { x: midX, y: pa.y }, b: { x: midX, y: pb.y } },
      {
        t: 'label',
        at: { x: midX, y: pb.y },
        text: `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`,
      },
    ];
  },
});
