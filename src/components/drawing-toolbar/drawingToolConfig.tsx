import React from 'react';
import {
  ArrowUpRight,
  Brush,
  Circle,
  Columns2,
  GitCommitHorizontal,
  Minus,
  MousePointer,
  MoveUpRight,
  Ruler,
  SeparatorVertical,
  Square,
  TrendingDown,
  TrendingUp,
  Type,
} from 'lucide-react';
import { DRAWING_TOOL_DEFINITIONS, type DrawingToolType } from '../../stubs/drawings';

export const TOOL_ICONS: Record<DrawingToolType, React.ReactNode> = {
  cursor: <MousePointer size={16} />,
  trendline: <TrendingUp size={16} />,
  ray: <MoveUpRight size={16} />,
  hline: <Minus size={16} />,
  vline: <SeparatorVertical size={16} />,
  channel: <Columns2 size={16} />,
  fib: <GitCommitHorizontal size={16} />,
  rect: <Square size={16} />,
  circle: <Circle size={16} />,
  arrow: <ArrowUpRight size={16} />,
  brush: <Brush size={16} />,
  text: <Type size={16} />,
  measure: <Ruler size={16} />,
  longpos: <TrendingUp size={16} color="#26a69a" />,
  shortpos: <TrendingDown size={16} color="#ef5350" />,
};

export const FAVORITES_STORAGE_KEY = 'chartview_favorite_tools_v1';
export const STYLE_PRESET_STORAGE_KEY = 'chartview_drawing_style_preset_v1';
export const COMPACT_RAIL_STORAGE_KEY = 'chartview_drawing_rail_compact_v1';

export const STYLE_PRESETS = [
  { id: 'bullish', label: 'Bullish', color: '#26a69a' },
  { id: 'bearish', label: 'Bearish', color: '#ef5350' },
  { id: 'gold', label: 'Gold', color: '#f59e0b' },
  { id: 'accent', label: 'Accent', color: '#2962ff' },
] as const;

export type StylePresetId = (typeof STYLE_PRESETS)[number]['id'];

export function loadCompactRail(): boolean {
  try {
    return localStorage.getItem(COMPACT_RAIL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function loadStylePreset(): StylePresetId {
  try {
    const raw = localStorage.getItem(STYLE_PRESET_STORAGE_KEY);
    if (raw && STYLE_PRESETS.some((p) => p.id === raw)) return raw as StylePresetId;
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return 'accent';
}

export function loadFavoriteTools(): DrawingToolType[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(DRAWING_TOOL_DEFINITIONS.map((t) => t.id));
    return parsed.filter(
      (id): id is DrawingToolType => typeof id === 'string' && validIds.has(id as DrawingToolType),
    );
  } catch {
    return [];
  }
}
