import { create } from 'zustand';
import type { DrawingKind } from '../domain/drawings/types.ts';
import {
  DEFAULT_CHART_SETTINGS,
  DEFAULT_USER_PREFERENCES,
} from '../storage/schemas.ts';
import type { ChartSettings, UserPreferences } from '../storage/schemas.ts';
import { getActiveRepository } from './repositoryContext.ts';

export type ActiveTool = 'cursor' | DrawingKind;

export interface UiState {
  activeTool: ActiveTool;
  loginModalOpen: boolean;
  accountModalOpen: boolean;
  watchlistOpen: boolean;
  chartSettings: ChartSettings;
  preferences: UserPreferences;
  hydrated: boolean;

  setActiveTool: (tool: ActiveTool) => void;
  setLoginModalOpen: (open: boolean) => void;
  setAccountModalOpen: (open: boolean) => void;
  setWatchlistOpen: (open: boolean) => void;
  updateChartSettings: (patch: Partial<ChartSettings>) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  hydrateUi: () => Promise<void>;
  resetUi: () => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  activeTool: 'cursor',
  loginModalOpen: false,
  accountModalOpen: false,
  watchlistOpen: true,
  chartSettings: { ...DEFAULT_CHART_SETTINGS },
  preferences: { ...DEFAULT_USER_PREFERENCES },
  hydrated: false,

  setActiveTool: (tool) => set({ activeTool: tool }),
  setLoginModalOpen: (open) => set({ loginModalOpen: open }),
  setAccountModalOpen: (open) => set({ accountModalOpen: open }),
  setWatchlistOpen: (open) => set({ watchlistOpen: open }),

  updateChartSettings: async (patch) => {
    const next: ChartSettings = { ...get().chartSettings, ...patch };
    set({ chartSettings: next });
    await getActiveRepository().saveSettings(next);
  },

  updatePreferences: async (patch) => {
    const next: UserPreferences = { ...get().preferences, ...patch };
    set({ preferences: next });
    await getActiveRepository().savePreferences(next);
  },

  hydrateUi: async () => {
    const repo = getActiveRepository();
    const [chartSettings, preferences] = await Promise.all([
      repo.getSettings(),
      repo.getPreferences(),
    ]);
    set({ chartSettings, preferences, hydrated: true });
  },

  resetUi: () =>
    set({
      activeTool: 'cursor',
      loginModalOpen: false,
      accountModalOpen: false,
      watchlistOpen: true,
      chartSettings: { ...DEFAULT_CHART_SETTINGS },
      preferences: { ...DEFAULT_USER_PREFERENCES },
      hydrated: false,
    }),
}));
