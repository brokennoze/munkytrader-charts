import { describe, expect, it } from 'vitest';
import { DEFAULT_SOUND_CONFIG } from '../domain/alerts/types.ts';
import { LocalStorageRepository, createMemoryStorage } from './localRepo.ts';
import {
  LEGACY_V1_KEYS,
  V2_KEYS,
  drawingsStorageKey,
  runV1Migration,
} from './migrations.ts';
import {
  AlertListSchema,
  ChartSettingsSchema,
  DEFAULT_CHART_SETTINGS,
  DEFAULT_USER_PREFERENCES,
  DrawingSchema,
  LayoutsDataSchema,
  STORAGE_VERSION,
  SavedScriptListSchema,
  WatchlistsDataSchema,
  createDefaultLayoutsData,
  createDefaultWatchlistsData,
  versionedEnvelope,
  wrapVersioned,
} from './schemas.ts';
import type { AlertRule, Drawing, SavedScript } from './schemas.ts';

function sampleDrawing(overrides: Partial<Drawing> = {}): Drawing {
  return {
    id: 'd-1',
    kind: 'trendline',
    anchors: [
      { time: 1700000000, price: 42000 },
      { time: 1700003600, price: 43000 },
    ],
    style: { color: '#2962ff', width: 2, dash: 'solid', opacity: 1 },
    locked: false,
    visible: true,
    zIndex: 0,
    symbol: 'BTC-USD',
    createdAt: 1700000000,
    ...overrides,
  };
}

describe('storage schemas', () => {
  it('validates versioned envelopes and rejects malformed payloads', () => {
    const envSchema = versionedEnvelope(ChartSettingsSchema);
    const valid = wrapVersioned(DEFAULT_CHART_SETTINGS, 1700000000);
    expect(envSchema.safeParse(valid).success).toBe(true);

    expect(envSchema.safeParse({ version: 0, updatedAt: 1, data: DEFAULT_CHART_SETTINGS }).success).toBe(false);
    expect(envSchema.safeParse({ version: 2, updatedAt: Number.NaN, data: DEFAULT_CHART_SETTINGS }).success).toBe(
      false
    );
    expect(envSchema.safeParse({ version: 2, updatedAt: 1, data: { theme: 'neon' } }).success).toBe(false);
  });

  it('validates layouts, watchlists, alerts, scripts, and drawings', () => {
    expect(LayoutsDataSchema.safeParse(createDefaultLayoutsData(1000)).success).toBe(true);
    expect(WatchlistsDataSchema.safeParse(createDefaultWatchlistsData(1000)).success).toBe(true);
    expect(DrawingSchema.safeParse(sampleDrawing()).success).toBe(true);

    const alert: AlertRule = {
      id: 'a-1',
      symbol: 'BTC-USD',
      condition: { kind: 'price_above', price: 50000 },
      frequency: 'once',
      cooldownSec: 60,
      active: true,
      armed: false,
      actions: [{ type: 'notify', channels: ['in_app'], sound: { ...DEFAULT_SOUND_CONFIG } }],
      lastTriggeredAt: null,
      triggerCount: 0,
      createdAt: 1000,
    };
    expect(AlertListSchema.safeParse([alert]).success).toBe(true);

    const script: SavedScript = {
      id: 's-1',
      name: 'SMA Cross',
      code: 'plot(ta.sma(ctx.bars, 20))',
      enabled: true,
      apiVersion: 1,
      createdAt: 1000,
      updatedAt: 1000,
    };
    expect(SavedScriptListSchema.safeParse([script]).success).toBe(true);
  });
});

describe('v1 -> v2 migration', () => {
  it('migrates legacy v1 keys safely and is idempotent', () => {
    const mem = createMemoryStorage();
    mem.setItem(
      LEGACY_V1_KEYS.drawings,
      JSON.stringify({
        BTCUSD: [
          {
            id: 'old-1',
            type: 'trendline',
            points: [
              { time: 1700000000, price: 100 },
              { time: 1700003600, price: 110 },
            ],
            color: '#ff0000',
            lineWidth: 3,
            lineStyle: 'dashed',
            hidden: true,
            locked: true,
            label: 'Resistance',
          },
          {
            // Removed paper-trading tool should be dropped safely
            id: 'old-2',
            type: 'longpos',
            points: [{ time: 1700000000, price: 100 }],
            color: '#00ff00',
          },
        ],
      })
    );
    mem.setItem(
      LEGACY_V1_KEYS.alerts,
      JSON.stringify([{ id: 'al-1', symbol: 'BTCUSD', condition: 'below', price: 95, triggered: false }])
    );
    mem.setItem(
      LEGACY_V1_KEYS.scripts,
      JSON.stringify([{ id: 'sc-1', name: 'My Script', code: 'return 1;', enabled: true }])
    );
    mem.setItem(
      LEGACY_V1_KEYS.layouts,
      JSON.stringify([
        {
          id: 'lay-1',
          name: 'Scalp',
          chartType: 'line',
          panes: [{ id: 'p1', symbol: 'ETHUSD', timeframe: '1H' }],
        },
      ])
    );
    mem.setItem(
      LEGACY_V1_KEYS.chartSettings,
      JSON.stringify({ theme: 'light', showGrid: false, magnetMode: 'strong' })
    );

    const first = runV1Migration(mem, 12345);
    expect(first.alreadyMigrated).toBe(false);
    expect(first.migratedDrawingsSymbols).toEqual(['BTCUSD']);
    expect(first.migratedAlerts).toBe(1);
    expect(first.migratedScripts).toBe(1);
    expect(first.migratedLayouts).toBe(1);
    expect(first.migratedChartSettings).toBe(true);

    // Second run is a no-op
    const second = runV1Migration(mem, 99999);
    expect(second.alreadyMigrated).toBe(true);

    // Verify migrated contents via LocalStorageRepository
    const repo = new LocalStorageRepository(mem);
    return Promise.all([
      repo.getDrawings('BTCUSD').then((drawings) => {
        expect(drawings).toHaveLength(1);
        expect(drawings[0]?.visible).toBe(false);
        expect(drawings[0]?.locked).toBe(true);
        expect(drawings[0]?.style.dash).toBe('dashed');
        expect(drawings[0]?.text).toBe('Resistance');
      }),
      repo.getLayouts().then((layouts) => {
        expect(layouts.activeLayoutId).toBe('lay-1');
        expect(layouts.layouts[0]?.panes[0]?.timeframe).toBe('1h');
        expect(layouts.layouts[0]?.panes[0]?.chartType).toBe('line');
      }),
      repo.getSettings().then((settings) => {
        expect(settings.theme).toBe('light');
        expect(settings.showGrid).toBe(false);
        expect(settings.magnetMode).toBe('strong');
      }),
    ]);
  });

  it('survives corrupt JSON in legacy and v2 keys without crashing', async () => {
    const mem = createMemoryStorage();
    mem.setItem(LEGACY_V1_KEYS.drawings, '{not-valid-json');
    mem.setItem(LEGACY_V1_KEYS.alerts, '<<<corrupt>>>');
    mem.setItem(LEGACY_V1_KEYS.layouts, 'undefined');
    mem.setItem(V2_KEYS.chartSettings, '{bad');
    mem.setItem(drawingsStorageKey('BTC-USD'), JSON.stringify({ version: 2, updatedAt: 1, data: 'wrong' }));

    const result = runV1Migration(mem);
    expect(result.migratedDrawingsSymbols).toEqual([]);

    const repo = new LocalStorageRepository(mem);
    expect(await repo.getDrawings('BTC-USD')).toEqual([]);
    expect(await repo.getSettings()).toEqual(DEFAULT_CHART_SETTINGS);
    expect(await repo.getPreferences()).toEqual(DEFAULT_USER_PREFERENCES);
  });
});

describe('LocalStorageRepository roundtrips', () => {
  it('persists, reads, exports, and deletes all collections', async () => {
    const mem = createMemoryStorage();
    const repo = new LocalStorageRepository(mem);

    const d = sampleDrawing({ id: 'd-rt', symbol: 'ETH-USD' });
    await repo.saveDrawings('ETH-USD', [d]);
    expect(await repo.getDrawings('ETH-USD')).toEqual([d]);
    expect(await repo.listDrawingSymbols()).toEqual(['ETH-USD']);

    const layouts = createDefaultLayoutsData(500);
    layouts.layouts[0]!.name = 'Custom Desk';
    await repo.saveLayouts(layouts);
    expect((await repo.getLayouts()).layouts[0]?.name).toBe('Custom Desk');

    const watchlists = createDefaultWatchlistsData(500);
    watchlists.lists[0]!.symbols.push('AAPL');
    await repo.saveWatchlists(watchlists);
    expect((await repo.getWatchlists()).lists[0]?.symbols).toContain('AAPL');

    const settings = { ...DEFAULT_CHART_SETTINGS, showVolume: false };
    await repo.saveSettings(settings);
    expect((await repo.getSettings()).showVolume).toBe(false);

    const savedAlert: AlertRule = {
      id: 'a-rt',
      symbol: 'BTC-USD',
      condition: { kind: 'price_above', price: 90000 },
      frequency: 'once',
      cooldownSec: 60,
      active: true,
      armed: false,
      actions: [{ type: 'notify', channels: ['in_app'], sound: { ...DEFAULT_SOUND_CONFIG } }],
      lastTriggeredAt: null,
      triggerCount: 0,
      createdAt: 500,
    };
    await repo.saveAlerts([savedAlert]);
    expect(await repo.getAlerts()).toEqual([savedAlert]);

    const exported = await repo.exportAll();
    expect(exported.version).toBe(STORAGE_VERSION);
    expect(exported.drawings['ETH-USD']).toEqual([d]);
    expect(exported.layouts.layouts[0]?.name).toBe('Custom Desk');

    await repo.deleteAll();
    expect(await repo.listDrawingSymbols()).toEqual([]);
    expect((await repo.getLayouts()).layouts[0]?.name).toBe('Default');
  });
});
