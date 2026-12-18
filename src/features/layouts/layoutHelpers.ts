import {
  INDICATOR_IDS,
  createIndicatorInstance,
  type IndicatorId,
  type IndicatorInstance,
} from '../../domain/indicators';
import type { GridPreset, IndicatorConfig } from '../../storage/schemas';

const VALID_INDICATOR_IDS = new Set<string>(INDICATOR_IDS);

export function toIndicatorInstances(configs: readonly IndicatorConfig[]): IndicatorInstance[] {
  const out: IndicatorInstance[] = [];
  for (const cfg of configs) {
    if (!VALID_INDICATOR_IDS.has(cfg.type)) continue;
    try {
      out.push(
        createIndicatorInstance(cfg.type as IndicatorId, {
          id: cfg.id,
          visible: cfg.enabled,
          inputs: cfg.inputs,
          style: {
            ...(cfg.color ? { color: cfg.color } : {}),
            ...(cfg.lineWidth ? { lineWidth: Math.min(6, Math.max(1, Math.round(cfg.lineWidth))) } : {}),
          },
        }),
      );
    } catch {
      // Skip malformed indicator config
    }
  }
  return out;
}

export function gridPaneCount(grid: GridPreset): number {
  switch (grid) {
    case '1x1':
      return 1;
    case '1x2':
    case '2x1':
      return 2;
    case '2x2':
      return 4;
    case '1x3':
      return 3;
    case '2x3':
      return 6;
    case '3x3':
      return 9;
  }
}

export function gridTemplate(grid: GridPreset): { columns: string; rows: string } {
  switch (grid) {
    case '1x1':
      return { columns: '1fr', rows: '1fr' };
    case '1x2':
      return { columns: '1fr 1fr', rows: '1fr' };
    case '2x1':
      return { columns: '1fr', rows: '1fr 1fr' };
    case '2x2':
      return { columns: '1fr 1fr', rows: '1fr 1fr' };
    case '1x3':
      return { columns: '1fr 1fr 1fr', rows: '1fr' };
    case '2x3':
      return { columns: '1fr 1fr 1fr', rows: '1fr 1fr' };
    case '3x3':
      return { columns: '1fr 1fr 1fr', rows: '1fr 1fr 1fr' };
  }
}
