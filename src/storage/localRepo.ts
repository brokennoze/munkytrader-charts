import type { z } from 'zod';
import {
  V2_KEYS,
  V2_PREFIX,
  drawingsStorageKey,
  runV1Migration,
  safeJsonParse,
} from './migrations.ts';
import type { StorageLike, StorageRepository } from './repository.ts';
import {
  AlertListSchema,
  ChartSettingsSchema,
  DEFAULT_CHART_SETTINGS,
  DEFAULT_USER_PREFERENCES,
  DrawingListSchema,
  LayoutsDataSchema,
  STORAGE_VERSION,
  SavedScriptListSchema,
  UserPreferencesSchema,
  WatchlistsDataSchema,
  createDefaultLayoutsData,
  createDefaultWatchlistsData,
  versionedEnvelope,
  wrapVersioned,
} from './schemas.ts';
import type {
  AlertRule,
  ChartSettings,
  Drawing,
  ExportBundle,
  LayoutsData,
  SavedScript,
  UserPreferences,
  WatchlistsData,
} from './schemas.ts';

class MemoryStorage implements StorageLike {
  private readonly store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  key(index: number): string | null {
    const keys = Array.from(this.store.keys());
    return keys[index] ?? null;
  }
}

export function createMemoryStorage(): StorageLike {
  return new MemoryStorage();
}

function resolveDefaultStorage(): StorageLike {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Fall back to in-memory storage when localStorage is unavailable or blocked.
  }
  return new MemoryStorage();
}

export class LocalStorageRepository implements StorageRepository {
  private readonly storage: StorageLike;
  private migrated = false;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? resolveDefaultStorage();
  }

  private ensureMigrated(): void {
    if (this.migrated) return;
    this.migrated = true;
    runV1Migration(this.storage);
  }

  private readValidated<T>(key: string, schema: z.ZodType<T>, fallback: () => T): T {
    this.ensureMigrated();
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(key);
    } catch {
      return fallback();
    }
    const parsedJson = safeJsonParse(raw);
    if (parsedJson === null) return fallback();

    const envelope = versionedEnvelope(schema).safeParse(parsedJson);
    if (envelope.success) return envelope.data.data;

    // Graceful fallback if someone wrote raw unversioned data matching the schema.
    const bare = schema.safeParse(parsedJson);
    if (bare.success) return bare.data;

    return fallback();
  }

  private writeValidated<T>(key: string, schema: z.ZodType<T>, data: T): void {
    this.ensureMigrated();
    const validated = schema.parse(data);
    try {
      this.storage.setItem(key, JSON.stringify(wrapVersioned(validated)));
    } catch {
      // Ignore storage quota errors in guest mode.
    }
  }

  async getDrawings(symbol: string): Promise<Drawing[]> {
    return this.readValidated(drawingsStorageKey(symbol), DrawingListSchema, () => []);
  }

  async saveDrawings(symbol: string, drawings: Drawing[]): Promise<void> {
    this.writeValidated(drawingsStorageKey(symbol), DrawingListSchema, drawings);
  }

  async listDrawingSymbols(): Promise<string[]> {
    this.ensureMigrated();
    const prefix = `${V2_PREFIX}drawings:`;
    const symbols: string[] = [];
    for (let i = 0; i < this.storage.length; i += 1) {
      const k = this.storage.key(i);
      if (k && k.startsWith(prefix)) {
        symbols.push(k.slice(prefix.length));
      }
    }
    return symbols.sort();
  }

  async getLayouts(): Promise<LayoutsData> {
    return this.readValidated(V2_KEYS.layouts, LayoutsDataSchema, () => createDefaultLayoutsData());
  }

  async saveLayouts(layouts: LayoutsData): Promise<void> {
    this.writeValidated(V2_KEYS.layouts, LayoutsDataSchema, layouts);
  }

  async getWatchlists(): Promise<WatchlistsData> {
    return this.readValidated(V2_KEYS.watchlists, WatchlistsDataSchema, () => createDefaultWatchlistsData());
  }

  async saveWatchlists(watchlists: WatchlistsData): Promise<void> {
    this.writeValidated(V2_KEYS.watchlists, WatchlistsDataSchema, watchlists);
  }

  async getScripts(): Promise<SavedScript[]> {
    return this.readValidated(V2_KEYS.scripts, SavedScriptListSchema, () => []);
  }

  async saveScripts(scripts: SavedScript[]): Promise<void> {
    this.writeValidated(V2_KEYS.scripts, SavedScriptListSchema, scripts);
  }

  async getAlerts(): Promise<AlertRule[]> {
    return this.readValidated(V2_KEYS.alerts, AlertListSchema, () => []);
  }

  async saveAlerts(alerts: AlertRule[]): Promise<void> {
    this.writeValidated(V2_KEYS.alerts, AlertListSchema, alerts);
  }

  async getSettings(): Promise<ChartSettings> {
    return this.readValidated(V2_KEYS.chartSettings, ChartSettingsSchema, () => ({ ...DEFAULT_CHART_SETTINGS }));
  }

  async saveSettings(settings: ChartSettings): Promise<void> {
    this.writeValidated(V2_KEYS.chartSettings, ChartSettingsSchema, settings);
  }

  async getPreferences(): Promise<UserPreferences> {
    return this.readValidated(V2_KEYS.userPreferences, UserPreferencesSchema, () => ({
      ...DEFAULT_USER_PREFERENCES,
    }));
  }

  async savePreferences(preferences: UserPreferences): Promise<void> {
    this.writeValidated(V2_KEYS.userPreferences, UserPreferencesSchema, preferences);
  }

  async exportAll(): Promise<ExportBundle> {
    const [layouts, watchlists, scripts, alerts, chartSettings, userPreferences, symbols] = await Promise.all([
      this.getLayouts(),
      this.getWatchlists(),
      this.getScripts(),
      this.getAlerts(),
      this.getSettings(),
      this.getPreferences(),
      this.listDrawingSymbols(),
    ]);

    const drawings: Record<string, Drawing[]> = {};
    for (const sym of symbols) {
      drawings[sym] = await this.getDrawings(sym);
    }

    return {
      exportedAt: Date.now(),
      version: STORAGE_VERSION,
      layouts,
      drawings,
      alerts,
      scripts,
      watchlists,
      chartSettings,
      userPreferences,
    };
  }

  async deleteAll(): Promise<void> {
    const keysToRemove: string[] = [];
    for (let i = 0; i < this.storage.length; i += 1) {
      const k = this.storage.key(i);
      if (k && k.startsWith(V2_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      this.storage.removeItem(k);
    }
    this.migrated = false;
  }
}
