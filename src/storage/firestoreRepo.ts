import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import type { DocumentReference, Firestore } from 'firebase/firestore';
import type { z } from 'zod';
import type { StorageRepository } from './repository.ts';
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

interface PendingWrite {
  timer: ReturnType<typeof setTimeout>;
  ref: DocumentReference;
  payload: Record<string, unknown>;
  resolvers: Array<{ resolve: () => void; reject: (err: unknown) => void }>;
}

const META_DOCS = ['layouts', 'watchlists', 'scripts', 'alerts', 'chartSettings', 'userPreferences'] as const;
type MetaDocKey = (typeof META_DOCS)[number];

function encodeSymbolId(symbol: string): string {
  return encodeURIComponent(symbol.trim());
}

function decodeSymbolId(docId: string): string {
  try {
    return decodeURIComponent(docId);
  } catch {
    return docId;
  }
}

/**
 * Firestore-backed repository scoped under `users/{uid}/...`.
 * Uses debounced optimistic writes and validates every document with Zod on read.
 */
export class FirestoreRepository implements StorageRepository {
  private readonly db: Firestore;
  private readonly uid: string;
  private readonly debounceMs: number;
  private readonly optimisticCache = new Map<string, unknown>();
  private readonly pendingWrites = new Map<string, PendingWrite>();

  constructor(db: Firestore, uid: string, debounceMs = 500) {
    this.db = db;
    this.uid = uid;
    this.debounceMs = debounceMs;
  }

  private metaRef(key: MetaDocKey): DocumentReference {
    return doc(this.db, 'users', this.uid, 'meta', key);
  }

  private drawingRef(symbol: string): DocumentReference {
    return doc(this.db, 'users', this.uid, 'drawings', encodeSymbolId(symbol));
  }

  private async readDoc<T>(
    cacheKey: string,
    ref: DocumentReference,
    schema: z.ZodType<T>,
    fallback: () => T
  ): Promise<T> {
    if (this.optimisticCache.has(cacheKey)) {
      const cached = schema.safeParse(this.optimisticCache.get(cacheKey));
      if (cached.success) return cached.data;
    }

    const snap = await getDoc(ref);
    if (!snap.exists()) return fallback();

    const envelope = versionedEnvelope(schema).safeParse(snap.data());
    if (envelope.success) {
      this.optimisticCache.set(cacheKey, envelope.data.data);
      return envelope.data.data;
    }

    return fallback();
  }

  private scheduleWrite<T>(
    cacheKey: string,
    ref: DocumentReference,
    schema: z.ZodType<T>,
    data: T
  ): Promise<void> {
    const validated = schema.parse(data);
    this.optimisticCache.set(cacheKey, validated);
    const payload: Record<string, unknown> = { ...wrapVersioned(validated) };

    if (this.debounceMs <= 0) {
      return setDoc(ref, payload);
    }

    return new Promise<void>((resolve, reject) => {
      const existing = this.pendingWrites.get(cacheKey);
      if (existing) {
        clearTimeout(existing.timer);
        existing.payload = payload;
        existing.resolvers.push({ resolve, reject });
        existing.timer = setTimeout(() => {
          void this.commitPending(cacheKey);
        }, this.debounceMs);
        return;
      }

      const entry: PendingWrite = {
        ref,
        payload,
        resolvers: [{ resolve, reject }],
        timer: setTimeout(() => {
          void this.commitPending(cacheKey);
        }, this.debounceMs),
      };
      this.pendingWrites.set(cacheKey, entry);
    });
  }

  private async commitPending(cacheKey: string): Promise<void> {
    const entry = this.pendingWrites.get(cacheKey);
    if (!entry) return;
    this.pendingWrites.delete(cacheKey);
    try {
      await setDoc(entry.ref, entry.payload);
      for (const r of entry.resolvers) r.resolve();
    } catch (err) {
      for (const r of entry.resolvers) r.reject(err);
    }
  }

  async flush(): Promise<void> {
    const keys = Array.from(this.pendingWrites.keys());
    for (const key of keys) {
      const entry = this.pendingWrites.get(key);
      if (entry) clearTimeout(entry.timer);
    }
    await Promise.all(keys.map((key) => this.commitPending(key)));
  }

  dispose(): void {
    for (const entry of this.pendingWrites.values()) {
      clearTimeout(entry.timer);
      for (const r of entry.resolvers) r.resolve();
    }
    this.pendingWrites.clear();
    this.optimisticCache.clear();
  }

  async getDrawings(symbol: string): Promise<Drawing[]> {
    return this.readDoc(`drawings:${symbol}`, this.drawingRef(symbol), DrawingListSchema, () => []);
  }

  async saveDrawings(symbol: string, drawings: Drawing[]): Promise<void> {
    await this.scheduleWrite(`drawings:${symbol}`, this.drawingRef(symbol), DrawingListSchema, drawings);
  }

  async listDrawingSymbols(): Promise<string[]> {
    const snap = await getDocs(collection(this.db, 'users', this.uid, 'drawings'));
    const symbols = new Set<string>(snap.docs.map((d) => decodeSymbolId(d.id)));
    for (const key of this.optimisticCache.keys()) {
      if (key.startsWith('drawings:')) {
        symbols.add(key.slice('drawings:'.length));
      }
    }
    return Array.from(symbols).sort();
  }

  async getLayouts(): Promise<LayoutsData> {
    return this.readDoc('meta:layouts', this.metaRef('layouts'), LayoutsDataSchema, () =>
      createDefaultLayoutsData()
    );
  }

  async saveLayouts(layouts: LayoutsData): Promise<void> {
    await this.scheduleWrite('meta:layouts', this.metaRef('layouts'), LayoutsDataSchema, layouts);
  }

  async getWatchlists(): Promise<WatchlistsData> {
    return this.readDoc('meta:watchlists', this.metaRef('watchlists'), WatchlistsDataSchema, () =>
      createDefaultWatchlistsData()
    );
  }

  async saveWatchlists(watchlists: WatchlistsData): Promise<void> {
    await this.scheduleWrite('meta:watchlists', this.metaRef('watchlists'), WatchlistsDataSchema, watchlists);
  }

  async getScripts(): Promise<SavedScript[]> {
    return this.readDoc('meta:scripts', this.metaRef('scripts'), SavedScriptListSchema, () => []);
  }

  async saveScripts(scripts: SavedScript[]): Promise<void> {
    await this.scheduleWrite('meta:scripts', this.metaRef('scripts'), SavedScriptListSchema, scripts);
  }

  async getAlerts(): Promise<AlertRule[]> {
    return this.readDoc('meta:alerts', this.metaRef('alerts'), AlertListSchema, () => []);
  }

  async saveAlerts(alerts: AlertRule[]): Promise<void> {
    await this.scheduleWrite('meta:alerts', this.metaRef('alerts'), AlertListSchema, alerts);
  }

  async getSettings(): Promise<ChartSettings> {
    return this.readDoc('meta:chartSettings', this.metaRef('chartSettings'), ChartSettingsSchema, () => ({
      ...DEFAULT_CHART_SETTINGS,
    }));
  }

  async saveSettings(settings: ChartSettings): Promise<void> {
    await this.scheduleWrite(
      'meta:chartSettings',
      this.metaRef('chartSettings'),
      ChartSettingsSchema,
      settings
    );
  }

  async getPreferences(): Promise<UserPreferences> {
    return this.readDoc(
      'meta:userPreferences',
      this.metaRef('userPreferences'),
      UserPreferencesSchema,
      () => ({ ...DEFAULT_USER_PREFERENCES })
    );
  }

  async savePreferences(preferences: UserPreferences): Promise<void> {
    await this.scheduleWrite(
      'meta:userPreferences',
      this.metaRef('userPreferences'),
      UserPreferencesSchema,
      preferences
    );
  }

  async exportAll(): Promise<ExportBundle> {
    await this.flush();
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
    this.dispose();
    const drawingsSnap = await getDocs(collection(this.db, 'users', this.uid, 'drawings'));
    const deletions: Array<Promise<void>> = drawingsSnap.docs.map((d) => deleteDoc(d.ref));
    for (const key of META_DOCS) {
      deletions.push(deleteDoc(this.metaRef(key)));
    }
    deletions.push(deleteDoc(doc(this.db, 'users', this.uid)));
    await Promise.all(deletions);
  }
}
