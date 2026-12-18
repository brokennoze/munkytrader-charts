import { DEFAULT_SOUND_CONFIG } from '../domain/alerts/types.ts';
import { DEFAULT_STYLE, DRAWING_KINDS, DrawingSchema } from '../domain/drawings/types.ts';
import type { Drawing, DrawingKind } from '../domain/drawings/types.ts';
import type { StorageLike } from './repository.ts';
import {
  DEFAULT_CHART_SETTINGS,
  TimeframeSchema,
  wrapVersioned,
} from './schemas.ts';
import type {
  AlertRule,
  ChartSettings,
  ChartType,
  GridPreset,
  Layout,
  LayoutsData,
  PaneConfig,
  SavedScript,
  Timeframe,
} from './schemas.ts';

export const V2_PREFIX = 'munkycharts_v2:';
export const V2_KEYS = {
  layouts: `${V2_PREFIX}layouts`,
  alerts: `${V2_PREFIX}alerts`,
  scripts: `${V2_PREFIX}scripts`,
  watchlists: `${V2_PREFIX}watchlists`,
  chartSettings: `${V2_PREFIX}chartSettings`,
  userPreferences: `${V2_PREFIX}userPreferences`,
  migrationDone: `${V2_PREFIX}migration_v1_done`,
} as const;

export function drawingsStorageKey(symbol: string): string {
  return `${V2_PREFIX}drawings:${symbol}`;
}

export const LEGACY_V1_KEYS = {
  drawings: 'chartview_drawings_v1',
  alerts: 'chartview_alerts_v1',
  scripts: 'chartview_scripts_v1',
  layouts: 'chartview_layouts_v1',
  chartSettings: 'chartview_chart_settings_v1',
} as const;

export interface MigrationResult {
  alreadyMigrated: boolean;
  migratedDrawingsSymbols: string[];
  migratedAlerts: number;
  migratedScripts: number;
  migratedLayouts: number;
  migratedChartSettings: boolean;
}

export function safeJsonParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeLegacyTimeframe(tf: unknown): Timeframe {
  if (typeof tf !== 'string') return '1h';
  const lower = tf.toLowerCase();
  const parsed = TimeframeSchema.safeParse(lower);
  return parsed.success ? parsed.data : '1h';
}

function isDrawingKind(value: unknown): value is DrawingKind {
  return typeof value === 'string' && (DRAWING_KINDS as readonly string[]).includes(value);
}

function gridForPaneCount(count: number): GridPreset {
  if (count <= 1) return '1x1';
  if (count === 2) return '1x2';
  if (count === 3) return '1x3';
  if (count === 4) return '2x2';
  if (count <= 6) return '2x3';
  return '3x3';
}

export function migrateLegacyDrawings(raw: unknown, now = Date.now()): Record<string, Drawing[]> {
  if (!isRecord(raw)) return {};
  const result: Record<string, Drawing[]> = {};

  for (const [symbol, list] of Object.entries(raw)) {
    if (!symbol || !Array.isArray(list)) continue;
    const migrated: Drawing[] = [];
    list.forEach((item, index) => {
      if (!isRecord(item)) return;
      const kind = item.kind ?? item.type;
      if (!isDrawingKind(kind)) return;

      const rawPoints = Array.isArray(item.anchors) ? item.anchors : item.points;
      if (!Array.isArray(rawPoints) || rawPoints.length === 0) return;

      const anchors = rawPoints
        .filter((p): p is { time: number; price: number } =>
          isRecord(p) && typeof p.time === 'number' && typeof p.price === 'number'
        )
        .map((p) => ({ time: p.time, price: p.price }));

      const dash =
        item.lineStyle === 'dashed' || item.lineStyle === 'dotted' ? item.lineStyle : 'solid';
      const visible =
        typeof item.hidden === 'boolean'
          ? !item.hidden
          : typeof item.visible === 'boolean'
            ? item.visible
            : true;

      const candidate = {
        id: typeof item.id === 'string' && item.id.length > 0 ? item.id : `mig-${symbol}-${index}`,
        kind,
        anchors,
        style: {
          color: typeof item.color === 'string' && item.color.length > 0 ? item.color : DEFAULT_STYLE.color,
          width: typeof item.lineWidth === 'number' && item.lineWidth > 0 ? item.lineWidth : DEFAULT_STYLE.width,
          dash,
          opacity: typeof item.opacity === 'number' ? Math.min(1, Math.max(0, item.opacity)) : 1,
        },
        text: typeof item.label === 'string' ? item.label : typeof item.text === 'string' ? item.text : undefined,
        locked: Boolean(item.locked),
        visible,
        zIndex: typeof item.zIndex === 'number' ? Math.trunc(item.zIndex) : index,
        symbol,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
      };

      const parsed = DrawingSchema.safeParse(candidate);
      if (parsed.success) migrated.push(parsed.data);
    });

    if (migrated.length > 0) result[symbol] = migrated;
  }

  return result;
}

export function migrateLegacyAlerts(raw: unknown, now = Date.now()): AlertRule[] {
  if (!Array.isArray(raw)) return [];
  const out: AlertRule[] = [];
  raw.forEach((item, index) => {
    if (!isRecord(item)) return;
    if (typeof item.symbol !== 'string' || !item.symbol) return;
    if (typeof item.price !== 'number' || !Number.isFinite(item.price)) return;
    const conditionKind = item.condition === 'below' ? 'price_below' : 'price_above';
    const triggered = Boolean(item.triggered);
    out.push({
      id: typeof item.id === 'string' && item.id ? item.id : `mig-alert-${index}`,
      symbol: item.symbol,
      condition: { kind: conditionKind, price: item.price },
      frequency: 'once',
      cooldownSec: 60,
      active: !triggered,
      armed: false,
      actions: [{ type: 'notify', channels: ['in_app'], sound: { ...DEFAULT_SOUND_CONFIG } }],
      lastTriggeredAt: triggered ? now : null,
      triggerCount: triggered ? 1 : 0,
      createdAt: now,
    });
  });
  return out;
}

export function migrateLegacyScripts(raw: unknown, now = Date.now()): SavedScript[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedScript[] = [];
  raw.forEach((item, index) => {
    if (!isRecord(item)) return;
    if (typeof item.name !== 'string' || !item.name.trim()) return;
    const code = typeof item.code === 'string' ? item.code : '';
    out.push({
      id: typeof item.id === 'string' && item.id ? item.id : `mig-script-${index}`,
      name: item.name.trim().slice(0, 120),
      code,
      enabled: Boolean(item.enabled),
      apiVersion: 1,
      createdAt: now,
      updatedAt: now,
    });
  });
  return out;
}

export function migrateLegacyLayouts(raw: unknown, now = Date.now()): LayoutsData | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const layouts: Layout[] = [];
  raw.forEach((item, index) => {
    if (!isRecord(item) || !Array.isArray(item.panes) || item.panes.length === 0) return;
    const chartType: ChartType =
      item.chartType === 'line' || item.chartType === 'area' || item.chartType === 'bar'
        ? item.chartType
        : 'candlestick';

    const panes: PaneConfig[] = [];
    item.panes.slice(0, 9).forEach((pane, pIdx) => {
      if (!isRecord(pane)) return;
      const symbol = typeof pane.symbol === 'string' && pane.symbol ? pane.symbol : 'BTC-USD';
      panes.push({
        id: typeof pane.id === 'string' && pane.id ? pane.id : `pane-${pIdx + 1}`,
        symbol,
        timeframe: normalizeLegacyTimeframe(pane.timeframe),
        chartType,
        scaleMode: 'normal',
        indicators: [],
      });
    });

    if (panes.length === 0) return;
    const firstPane = panes[0];
    if (!firstPane) return;
    layouts.push({
      id: typeof item.id === 'string' && item.id ? item.id : `mig-layout-${index}`,
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 80) : `Layout ${index + 1}`,
      grid: gridForPaneCount(panes.length),
      panes,
      activePaneId: firstPane.id,
      updatedAt: now,
      isPreset: typeof item.isPreset === 'boolean' ? item.isPreset : undefined,
    });
  });

  if (layouts.length === 0) return null;
  const firstLayout = layouts[0];
  if (!firstLayout) return null;
  return { activeLayoutId: firstLayout.id, layouts };
}

export function migrateLegacyChartSettings(raw: unknown): ChartSettings | null {
  if (!isRecord(raw)) return null;
  return {
    theme: raw.theme === 'light' ? 'light' : DEFAULT_CHART_SETTINGS.theme,
    showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : DEFAULT_CHART_SETTINGS.showGrid,
    showVolume: typeof raw.showVolume === 'boolean' ? raw.showVolume : DEFAULT_CHART_SETTINGS.showVolume,
    showCrosshair: typeof raw.showCrosshair === 'boolean' ? raw.showCrosshair : DEFAULT_CHART_SETTINGS.showCrosshair,
    upColor: typeof raw.upColor === 'string' && raw.upColor ? raw.upColor : DEFAULT_CHART_SETTINGS.upColor,
    downColor: typeof raw.downColor === 'string' && raw.downColor ? raw.downColor : DEFAULT_CHART_SETTINGS.downColor,
    backgroundColor:
      typeof raw.backgroundColor === 'string' && raw.backgroundColor
        ? raw.backgroundColor
        : DEFAULT_CHART_SETTINGS.backgroundColor,
    textColor: typeof raw.textColor === 'string' && raw.textColor ? raw.textColor : DEFAULT_CHART_SETTINGS.textColor,
    magnetMode:
      raw.magnetMode === 'weak' || raw.magnetMode === 'strong' ? raw.magnetMode : DEFAULT_CHART_SETTINGS.magnetMode,
    stayInDrawingMode:
      typeof raw.stayInDrawingMode === 'boolean'
        ? raw.stayInDrawingMode
        : DEFAULT_CHART_SETTINGS.stayInDrawingMode,
  };
}

function safeSetItem(storage: StorageLike, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore quota/security errors during best-effort migration.
  }
}

/**
 * One-time, idempotent migration from legacy `chartview_*_v1` keys to `munkycharts_v2:*`.
 * Never throws on corrupt JSON and never overwrites existing v2 keys.
 */
export function runV1Migration(storage: StorageLike, now = Date.now()): MigrationResult {
  const empty: MigrationResult = {
    alreadyMigrated: false,
    migratedDrawingsSymbols: [],
    migratedAlerts: 0,
    migratedScripts: 0,
    migratedLayouts: 0,
    migratedChartSettings: false,
  };

  try {
    if (storage.getItem(V2_KEYS.migrationDone) === '1') {
      return { ...empty, alreadyMigrated: true };
    }
  } catch {
    return empty;
  }

  const drawingsMap = migrateLegacyDrawings(safeJsonParse(storage.getItem(LEGACY_V1_KEYS.drawings)), now);
  for (const [symbol, drawings] of Object.entries(drawingsMap)) {
    const key = drawingsStorageKey(symbol);
    if (!storage.getItem(key)) {
      safeSetItem(storage, key, JSON.stringify(wrapVersioned(drawings, now)));
      empty.migratedDrawingsSymbols.push(symbol);
    }
  }

  const alerts = migrateLegacyAlerts(safeJsonParse(storage.getItem(LEGACY_V1_KEYS.alerts)), now);
  if (alerts.length > 0 && !storage.getItem(V2_KEYS.alerts)) {
    safeSetItem(storage, V2_KEYS.alerts, JSON.stringify(wrapVersioned(alerts, now)));
    empty.migratedAlerts = alerts.length;
  }

  const scripts = migrateLegacyScripts(safeJsonParse(storage.getItem(LEGACY_V1_KEYS.scripts)), now);
  if (scripts.length > 0 && !storage.getItem(V2_KEYS.scripts)) {
    safeSetItem(storage, V2_KEYS.scripts, JSON.stringify(wrapVersioned(scripts, now)));
    empty.migratedScripts = scripts.length;
  }

  const layouts = migrateLegacyLayouts(safeJsonParse(storage.getItem(LEGACY_V1_KEYS.layouts)), now);
  if (layouts && !storage.getItem(V2_KEYS.layouts)) {
    safeSetItem(storage, V2_KEYS.layouts, JSON.stringify(wrapVersioned(layouts, now)));
    empty.migratedLayouts = layouts.layouts.length;
  }

  const settings = migrateLegacyChartSettings(safeJsonParse(storage.getItem(LEGACY_V1_KEYS.chartSettings)));
  if (settings && !storage.getItem(V2_KEYS.chartSettings)) {
    safeSetItem(storage, V2_KEYS.chartSettings, JSON.stringify(wrapVersioned(settings, now)));
    empty.migratedChartSettings = true;
  }

  safeSetItem(storage, V2_KEYS.migrationDone, '1');
  return empty;
}
