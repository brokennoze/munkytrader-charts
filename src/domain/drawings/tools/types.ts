import type { Bounds, Point, Projector, Shape } from '../geometry';
import { hitShape } from '../geometry';
import type { Anchor, Drawing, DrawingKind } from '../types';

export interface ToolCtx {
  proj: Projector;
  bounds: Bounds;
}

export type PlacementMode = 'single-click' | 'click-click';

export interface ToolDef {
  kind: DrawingKind;
  label: string;
  anchorsRequired: number;
  placementMode: PlacementMode;
  /** Pixel-space geometry used for BOTH rendering and hit-testing. */
  geometry(
    d: Pick<Drawing, 'anchors' | 'text' | 'extendLeft' | 'extendRight'>,
    ctx: ToolCtx,
  ): Shape[];
  hitTest(
    d: Pick<Drawing, 'anchors' | 'text' | 'extendLeft' | 'extendRight'>,
    p: Point,
    tol: number,
    ctx: ToolCtx,
  ): boolean;
  /** Draggable handle positions (one per anchor by default). */
  handles(d: Pick<Drawing, 'anchors'>, ctx: ToolCtx): Point[];
}

export function project(a: Anchor, ctx: ToolCtx): Point {
  return { x: ctx.proj.timeToX(a.time), y: ctx.proj.priceToY(a.price) };
}

export function defineTool(
  def: Omit<ToolDef, 'hitTest' | 'handles'> & Partial<Pick<ToolDef, 'hitTest' | 'handles'>>,
): ToolDef {
  return {
    handles: (d, ctx) => d.anchors.map((a) => project(a, ctx)),
    hitTest: (d, p, tol, ctx) => def.geometry(d, ctx).some((s) => hitShape(s, p, tol)),
    ...def,
  };
}
