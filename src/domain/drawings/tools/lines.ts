import { extendRay, type Shape } from '../geometry';
import { defineTool, project } from './types';

export const trendline = defineTool({
  kind: 'trendline',
  label: 'Trend Line',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    const pa = project(a, ctx);
    const pb = project(b, ctx);
    const start = d.extendLeft ? extendRay(pb, pa, ctx.bounds) : pa;
    const end = d.extendRight ? extendRay(pa, pb, ctx.bounds) : pb;
    return [{ t: 'seg', a: start, b: end }];
  },
});

export const ray = defineTool({
  kind: 'ray',
  label: 'Ray',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    const pa = project(a, ctx);
    const pb = project(b, ctx);
    const extLeft = d.extendLeft ?? false;
    const extRight = d.extendRight ?? true;
    const start = extLeft ? extendRay(pb, pa, ctx.bounds) : pa;
    const end = extRight ? extendRay(pa, pb, ctx.bounds) : pb;
    return [{ t: 'seg', a: start, b: end }];
  },
});

export const hline = defineTool({
  kind: 'hline',
  label: 'Horizontal Line',
  anchorsRequired: 1,
  placementMode: 'single-click',
  geometry: (d, ctx) => {
    const a = d.anchors[0];
    if (!a) return [];
    const y = project(a, ctx).y;
    return [{ t: 'seg', a: { x: 0, y }, b: { x: ctx.bounds.width, y } }];
  },
});

export const vline = defineTool({
  kind: 'vline',
  label: 'Vertical Line',
  anchorsRequired: 1,
  placementMode: 'single-click',
  geometry: (d, ctx) => {
    const a = d.anchors[0];
    if (!a) return [];
    const x = project(a, ctx).x;
    return [{ t: 'seg', a: { x, y: 0 }, b: { x, y: ctx.bounds.height } }];
  },
});

export const arrow = defineTool({
  kind: 'arrow',
  label: 'Arrow',
  anchorsRequired: 2,
  placementMode: 'click-click',
  geometry: (d, ctx) => {
    const [a, b] = d.anchors;
    if (!a || !b) return [];
    const pa = project(a, ctx);
    const pb = project(b, ctx);
    const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
    const len = 12;
    const wing = (delta: number) => ({
      x: pb.x - len * Math.cos(ang + delta),
      y: pb.y - len * Math.sin(ang + delta),
    });
    const shapes: Shape[] = [
      { t: 'seg', a: pa, b: pb },
      { t: 'seg', a: pb, b: wing(0.45) },
      { t: 'seg', a: pb, b: wing(-0.45) },
    ];
    return shapes;
  },
});
