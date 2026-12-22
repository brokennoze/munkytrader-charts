import type { DrawingKind } from '../types';
import { arrow, hline, ray, trendline, vline } from './lines';
import { callout, ellipse, fib, measure, pricerange, rect, text } from './shapes';
import type { ToolDef } from './types';

export const TOOL_REGISTRY: Record<DrawingKind, ToolDef> = {
  trendline,
  ray,
  hline,
  vline,
  rect,
  ellipse,
  fib,
  arrow,
  text,
  callout,
  measure,
  pricerange,
};

export function getTool(kind: DrawingKind): ToolDef {
  return TOOL_REGISTRY[kind];
}

export { FIB_LEVELS, fibLevelPrice } from './shapes';
export type { ToolCtx, ToolDef, PlacementMode } from './types';
