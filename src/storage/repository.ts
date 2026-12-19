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

/** Minimal subset of Web Storage used by LocalStorageRepository and migrations. */
export interface StorageLike {
  readonly length: number;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
}

/**
 * Persistence boundary for all user state.
 * Implemented by LocalStorageRepository (guest mode) and FirestoreRepository (signed-in).
 */
export interface StorageRepository {
  getDrawings(symbol: string): Promise<Drawing[]>;
  saveDrawings(symbol: string, drawings: Drawing[]): Promise<void>;
  listDrawingSymbols(): Promise<string[]>;

  getLayouts(): Promise<LayoutsData>;
  saveLayouts(layouts: LayoutsData): Promise<void>;

  getWatchlists(): Promise<WatchlistsData>;
  saveWatchlists(watchlists: WatchlistsData): Promise<void>;

  getScripts(): Promise<SavedScript[]>;
  saveScripts(scripts: SavedScript[]): Promise<void>;

  getAlerts(): Promise<AlertRule[]>;
  saveAlerts(alerts: AlertRule[]): Promise<void>;

  getSettings(): Promise<ChartSettings>;
  saveSettings(settings: ChartSettings): Promise<void>;

  getPreferences(): Promise<UserPreferences>;
  savePreferences(preferences: UserPreferences): Promise<void>;

  exportAll(): Promise<ExportBundle>;
  deleteAll(): Promise<void>;
}
