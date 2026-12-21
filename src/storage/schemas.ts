import { z } from 'zod';
import {
  AlertActionSchema,
  AlertRuleSchema,
  AlertSoundConfigSchema,
} from '../domain/alerts/types.ts';
import type { AlertAction, AlertRule, AlertSoundConfig } from '../domain/alerts/types.ts';
import { DrawingListSchema, DrawingSchema } from '../domain/drawings/types.ts';
import type { Drawing } from '../domain/drawings/types.ts';

export const STORAGE_VERSION = 2 as const;

export const TimeframeSchema = z.enum(['1m', '5m', '15m', '1h', '4h', '1d']);
export type Timeframe = z.infer<typeof TimeframeSchema>;

export const ChartTypeSchema = z.enum(['candlestick', 'line', 'area', 'bar']);
export type ChartType = z.infer<typeof ChartTypeSchema>;

export const PriceScaleModeSchema = z.enum(['normal', 'log', 'percent']);
export type PriceScaleMode = z.infer<typeof PriceScaleModeSchema>;

export const LineStyleSchema = z.enum(['solid', 'dashed', 'dotted']);
export type LineStyle = z.infer<typeof LineStyleSchema>;

export const GridPresetSchema = z.enum(['1x1', '1x2', '2x1', '2x2', '1x3', '2x3', '3x3']);
export type GridPreset = z.infer<typeof GridPresetSchema>;

export const CUSTOM_SCRIPT_TYPE = 'custom-script' as const;

export const IndicatorConfigSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  enabled: z.boolean(),
  inputs: z.record(z.string(), z.union([z.number().finite(), z.string(), z.boolean()])),
  color: z.string().min(1).optional(),
  lineWidth: z.number().positive().max(10).optional(),
  lineStyle: LineStyleSchema.optional(),
  opacity: z.number().min(0).max(1).optional(),
  scriptCode: z.string().max(200_000).optional(),
  scriptName: z.string().min(1).max(120).optional(),
});
export type IndicatorConfig = z.infer<typeof IndicatorConfigSchema>;

export const PaneAppearanceSchema = z.object({
  backgroundColor: z.string().min(1).optional(),
  textColor: z.string().min(1).optional(),
  upColor: z.string().min(1).optional(),
  downColor: z.string().min(1).optional(),
  showGrid: z.boolean().optional(),
});
export type PaneAppearance = z.infer<typeof PaneAppearanceSchema>;

export const PaneConfigSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  timeframe: TimeframeSchema,
  chartType: ChartTypeSchema,
  scaleMode: PriceScaleModeSchema,
  indicators: z.array(IndicatorConfigSchema),
  appearance: PaneAppearanceSchema.optional(),
});
export type PaneConfig = z.infer<typeof PaneConfigSchema>;

export const LayoutSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  grid: GridPresetSchema,
  panes: z.array(PaneConfigSchema).min(1).max(9),
  activePaneId: z.string().min(1),
  updatedAt: z.number().finite(),
  isPreset: z.boolean().optional(),
  favorite: z.boolean().optional(),
  favoriteColor: z.string().optional(),
  favoriteEmoji: z.string().max(8).optional(),
});
export type Layout = z.infer<typeof LayoutSchema>;

export const LayoutsDataSchema = z.object({
  activeLayoutId: z.string().min(1),
  layouts: z.array(LayoutSchema).min(1),
});
export type LayoutsData = z.infer<typeof LayoutsDataSchema>;

export { AlertActionSchema, AlertRuleSchema, AlertSoundConfigSchema };
export type { AlertAction, AlertRule, AlertSoundConfig };
export const AlertListSchema = z.array(AlertRuleSchema);

export const SavedScriptSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  code: z.string().max(200_000),
  enabled: z.boolean(),
  apiVersion: z.number().int().min(1),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
});
export type SavedScript = z.infer<typeof SavedScriptSchema>;
export const SavedScriptListSchema = z.array(SavedScriptSchema);

export const WatchlistSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  symbols: z.array(z.string().min(1)),
  favorite: z.boolean().optional(),
  favoriteColor: z.string().optional(),
  favoriteEmoji: z.string().max(8).optional(),
  updatedAt: z.number().finite(),
});
export type Watchlist = z.infer<typeof WatchlistSchema>;

export const WatchlistsDataSchema = z.object({
  activeWatchlistId: z.string().min(1),
  lists: z.array(WatchlistSchema).min(1),
});
export type WatchlistsData = z.infer<typeof WatchlistsDataSchema>;

export const ChartSettingsSchema = z.object({
  theme: z.enum(['dark', 'light']),
  showGrid: z.boolean(),
  showVolume: z.boolean(),
  showCrosshair: z.boolean(),
  upColor: z.string().min(1),
  downColor: z.string().min(1),
  backgroundColor: z.string().min(1),
  textColor: z.string().min(1),
  magnetMode: z.enum(['off', 'weak', 'strong']),
  stayInDrawingMode: z.boolean(),
});
export type ChartSettings = z.infer<typeof ChartSettingsSchema>;

export const UserPreferencesSchema = z.object({
  defaultSymbol: z.string().min(1),
  defaultTimeframe: TimeframeSchema,
  favoriteIndicators: z.array(z.string()),
  scriptDrawerHeight: z.number().finite().min(120).max(800),
  soundVolume: z.number().min(0).max(1),
  notificationsEnabled: z.boolean(),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export function versionedEnvelope<T extends z.ZodType>(dataSchema: T) {
  return z.object({
    version: z.number().int().min(1),
    updatedAt: z.number().finite(),
    data: dataSchema,
  });
}

export interface VersionedBlob<T> {
  version: number;
  updatedAt: number;
  data: T;
}

export const ExportBundleSchema = z.object({
  exportedAt: z.number().finite(),
  version: z.number().int().min(1),
  layouts: LayoutsDataSchema,
  drawings: z.record(z.string(), DrawingListSchema),
  alerts: AlertListSchema,
  scripts: SavedScriptListSchema,
  watchlists: WatchlistsDataSchema,
  chartSettings: ChartSettingsSchema,
  userPreferences: UserPreferencesSchema,
});
export type ExportBundle = z.infer<typeof ExportBundleSchema>;

export { DrawingSchema, DrawingListSchema };
export type { Drawing };

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  theme: 'dark',
  showGrid: true,
  showVolume: true,
  showCrosshair: true,
  upColor: '#26a69a',
  downColor: '#ef5350',
  backgroundColor: '#131722',
  textColor: '#d1d4dc',
  magnetMode: 'off',
  stayInDrawingMode: false,
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  defaultSymbol: 'BTC-USD',
  defaultTimeframe: '1h',
  favoriteIndicators: [],
  scriptDrawerHeight: 200,
  soundVolume: 0.7,
  notificationsEnabled: false,
};

export function createDefaultLayoutsData(now = Date.now()): LayoutsData {
  const defaultPane: PaneConfig = {
    id: 'pane-1',
    symbol: 'BTC-USD',
    timeframe: '1h',
    chartType: 'candlestick',
    scaleMode: 'normal',
    indicators: [],
  };
  return {
    activeLayoutId: 'default',
    layouts: [
      {
        id: 'default',
        name: 'Default',
        grid: '1x1',
        panes: [defaultPane],
        activePaneId: 'pane-1',
        updatedAt: now,
      },
    ],
  };
}

export const CRYPTO_SEED_WATCHLIST_ID = 'crypto-top-30';

export function createCryptoSeedWatchlist(now = Date.now()): Watchlist {
  return {
    id: CRYPTO_SEED_WATCHLIST_ID,
    name: 'Crypto',
    favorite: true,
    favoriteColor: '#f59e0b',
    favoriteEmoji: '🪙',
    symbols: [
      '###Blue Chips',
      'BTC-USD',
      'ETH-USD',
      'SOL-USD',
      'XRP-USD',
      'BNB-USD',
      'ADA-USD',
      '###Layer 1',
      'AVAX-USD',
      'DOT-USD',
      'ATOM-USD',
      'NEAR-USD',
      'APT-USD',
      'SUI-USD',
      'ALGO-USD',
      'ICP-USD',
      'HBAR-USD',
      '###DeFi & Oracles',
      'LINK-USD',
      'UNI-USD',
      'AAVE-USD',
      'MKR-USD',
      'CRV-USD',
      'SNX-USD',
      '###Layer 2 & Payments',
      'ARB-USD',
      'OP-USD',
      'MATIC-USD',
      'LTC-USD',
      'BCH-USD',
      'XLM-USD',
      '###Memes & Others',
      'DOGE-USD',
      'SHIB-USD',
      'PEPE-USD',
    ],
    updatedAt: now,
  };
}

export function createDefaultWatchlistsData(now = Date.now()): WatchlistsData {
  return {
    activeWatchlistId: CRYPTO_SEED_WATCHLIST_ID,
    lists: [
      {
        id: 'default',
        name: 'Watchlist',
        symbols: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
        updatedAt: now,
      },
      createCryptoSeedWatchlist(now),
    ],
  };
}

export function wrapVersioned<T>(data: T, now = Date.now()): VersionedBlob<T> {
  return {
    version: STORAGE_VERSION,
    updatedAt: now,
    data,
  };
}
