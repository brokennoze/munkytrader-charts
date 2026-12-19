import type { DrawingKind } from '../types';
import { arrow, hline, ray, trendline, vline } from './lines';
import { fib, measure, rect, text } from './shapes';
import type { ToolDef } from './types';

export const TOOL_REGISTRY: Record<DrawingKind, ToolDef> = {
  trendline,
  ray,
  hline,
  vline,
  rect,
  fib,
  arrow,
  text,
  measure,
};

export function getTool(kind: DrawingKind): ToolDef {
  return TOOL_REGISTRY[kind];
}

export { FIB_LEVELS, fibLevelPrice } from './shapes';
export type { ToolCtx, ToolDef, PlacementMode } from './types';
