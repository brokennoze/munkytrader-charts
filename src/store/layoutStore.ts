import { create } from 'zustand';
import { createDefaultLayoutsData } from '../storage/schemas.ts';
import type { GridPreset, Layout, LayoutsData, PaneConfig } from '../storage/schemas.ts';
import { getActiveRepository } from './repositoryContext.ts';

export interface LayoutState {
  activeLayoutId: string;
  layouts: Layout[];
  hydrated: boolean;

  hydrateLayouts: () => Promise<void>;
  switchLayout: (layoutId: string) => Promise<void>;
  overwriteLayout: (layoutId: string) => Promise<void>;
  createLayout: (name: string, base?: Partial<Omit<Layout, 'id' | 'name' | 'updatedAt'>>) => Promise<Layout>;
  renameLayout: (layoutId: string, name: string) => Promise<void>;
  toggleLayoutFavorite: (layoutId: string) => Promise<void>;
  setLayoutFavoriteColor: (layoutId: string, color: string) => Promise<void>;
  setLayoutFavoriteEmoji: (layoutId: string, emoji: string | undefined) => Promise<void>;
  deleteLayout: (layoutId: string) => Promise<void>;
  setGrid: (grid: GridPreset) => Promise<void>;
  setActivePane: (paneId: string) => Promise<void>;
  updatePane: (paneId: string, patch: Partial<Omit<PaneConfig, 'id'>>) => Promise<void>;
  applyIndicatorsToAllPanes: (sourcePaneId: string) => Promise<void>;
  applyTimeframeToAllPanes: (sourcePaneId: string) => Promise<void>;
  applySymbolToAllPanes: (sourcePaneId: string) => Promise<void>;
  applyAppearanceToPanes: (sourcePaneId: string, scope: 'all' | 'left' | 'right') => Promise<void>;
  addPane: (pane?: Partial<Omit<PaneConfig, 'id'>>) => Promise<PaneConfig | null>;
  removePane: (paneId: string) => Promise<void>;
  resetLayouts: () => void;
}

function getInitialData(): LayoutsData {
  return createDefaultLayoutsData();
}

function persist(state: { activeLayoutId: string; layouts: Layout[] }): Promise<void> {
  return getActiveRepository().saveLayouts({
    activeLayoutId: state.activeLayoutId,
    layouts: state.layouts,
  });
}

function updateActiveLayout(
  layouts: Layout[],
  activeLayoutId: string,
  updater: (layout: Layout) => Layout
): Layout[] {
  return layouts.map((layout) => (layout.id === activeLayoutId ? updater(layout) : layout));
}

export const useLayoutStore = create<LayoutState>((set, get) => {
  const initial = getInitialData();

  return {
    activeLayoutId: initial.activeLayoutId,
    layouts: initial.layouts,
    hydrated: false,

    hydrateLayouts: async () => {
      const data = await getActiveRepository().getLayouts();
      set({
        activeLayoutId: data.activeLayoutId,
        layouts: data.layouts,
        hydrated: true,
      });
    },

    switchLayout: async (layoutId) => {
      const exists = get().layouts.some((l) => l.id === layoutId);
      if (!exists) return;
      set({ activeLayoutId: layoutId });
      await persist(get());
    },

    overwriteLayout: async (layoutId) => {
      const current = get().layouts.find((l) => l.id === get().activeLayoutId);
      if (!current) return;
      const now = Date.now();
      const snapshotPanes = current.panes.map((p) => ({
        ...p,
        indicators: p.indicators.map((ind) => ({ ...ind, inputs: { ...ind.inputs } })),
      }));
      const layouts = get().layouts.map((l) =>
        l.id === layoutId
          ? {
              ...l,
              grid: current.grid,
              panes: snapshotPanes,
              activePaneId: current.activePaneId,
              updatedAt: now,
            }
          : l,
      );
      set({ layouts });
      await persist(get());
    },

    createLayout: async (name, base) => {
      const now = Date.now();
      const id = `layout-${now}-${Math.random().toString(36).slice(2, 7)}`;
      const fallbackPane: PaneConfig = {
        id: 'pane-1',
        symbol: 'BTC-USD',
        timeframe: '1h',
        chartType: 'candlestick',
        scaleMode: 'normal',
        indicators: [],
      };
      const panes = base?.panes && base.panes.length > 0 ? base.panes : [fallbackPane];
      const firstPane = panes[0] ?? fallbackPane;
      const created: Layout = {
        id,
        name: name.trim() || 'Untitled Layout',
        grid: base?.grid ?? '1x1',
        panes,
        activePaneId: base?.activePaneId ?? firstPane.id,
        updatedAt: now,
      };
      const layouts = [...get().layouts, created];
      set({ layouts, activeLayoutId: created.id });
      await persist(get());
      return created;
    },

    renameLayout: async (layoutId, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const layouts = get().layouts.map((l) =>
        l.id === layoutId ? { ...l, name: trimmed, updatedAt: Date.now() } : l
      );
      set({ layouts });
      await persist(get());
    },

    toggleLayoutFavorite: async (layoutId) => {
      const layouts = get().layouts.map((l) =>
        l.id === layoutId ? { ...l, favorite: !l.favorite, updatedAt: Date.now() } : l
      );
      set({ layouts });
      await persist(get());
    },

    setLayoutFavoriteColor: async (layoutId, color) => {
      const layouts = get().layouts.map((l) =>
        l.id === layoutId ? { ...l, favoriteColor: color, updatedAt: Date.now() } : l
      );
      set({ layouts });
      await persist(get());
    },

    setLayoutFavoriteEmoji: async (layoutId, emoji) => {
      const layouts = get().layouts.map((l) =>
        l.id === layoutId ? { ...l, favoriteEmoji: emoji || undefined, updatedAt: Date.now() } : l
      );
      set({ layouts });
      await persist(get());
    },

    deleteLayout: async (layoutId) => {
      const current = get().layouts;
      if (current.length <= 1) return;
      const layouts = current.filter((l) => l.id !== layoutId);
      const nextActive =
        get().activeLayoutId === layoutId ? (layouts[0]?.id ?? get().activeLayoutId) : get().activeLayoutId;
      set({ layouts, activeLayoutId: nextActive });
      await persist(get());
    },

    setGrid: async (grid) => {
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        grid,
        updatedAt: Date.now(),
      }));
      set({ layouts });
      await persist(get());
    },

    setActivePane: async (paneId) => {
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => {
        if (!l.panes.some((p) => p.id === paneId)) return l;
        return { ...l, activePaneId: paneId, updatedAt: Date.now() };
      });
      set({ layouts });
      await persist(get());
    },

    updatePane: async (paneId, patch) => {
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        panes: l.panes.map((p) => (p.id === paneId ? { ...p, ...patch } : p)),
        updatedAt: Date.now(),
      }));
      set({ layouts });
      await persist(get());
    },

    applyIndicatorsToAllPanes: async (sourcePaneId) => {
      const active = get().layouts.find((l) => l.id === get().activeLayoutId);
      const source = active?.panes.find((p) => p.id === sourcePaneId);
      if (!active || !source) return;
      const now = Date.now();
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        panes: l.panes.map((p) => {
          if (p.id === sourcePaneId) return p;
          return {
            ...p,
            indicators: source.indicators.map((ind, idx) => ({
              ...ind,
              inputs: { ...ind.inputs },
              id: `ind-${now}-${p.id}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            })),
          };
        }),
        updatedAt: now,
      }));
      set({ layouts });
      await persist(get());
    },

    applyTimeframeToAllPanes: async (sourcePaneId) => {
      const active = get().layouts.find((l) => l.id === get().activeLayoutId);
      const source = active?.panes.find((p) => p.id === sourcePaneId);
      if (!active || !source) return;
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        panes: l.panes.map((p) => (p.id === sourcePaneId ? p : { ...p, timeframe: source.timeframe })),
        updatedAt: Date.now(),
      }));
      set({ layouts });
      await persist(get());
    },

    applySymbolToAllPanes: async (sourcePaneId) => {
      const active = get().layouts.find((l) => l.id === get().activeLayoutId);
      const source = active?.panes.find((p) => p.id === sourcePaneId);
      if (!active || !source) return;
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        panes: l.panes.map((p) => (p.id === sourcePaneId ? p : { ...p, symbol: source.symbol })),
        updatedAt: Date.now(),
      }));
      set({ layouts });
      await persist(get());
    },

    applyAppearanceToPanes: async (sourcePaneId, scope) => {
      const active = get().layouts.find((l) => l.id === get().activeLayoutId);
      if (!active) return;
      const sourceIndex = active.panes.findIndex((p) => p.id === sourcePaneId);
      if (sourceIndex < 0) return;
      const source = active.panes[sourceIndex];
      const appearance = source.appearance ? { ...source.appearance } : undefined;
      const targetIndex =
        scope === 'left' ? sourceIndex - 1 : scope === 'right' ? sourceIndex + 1 : -1;
      if (scope !== 'all' && (targetIndex < 0 || targetIndex >= active.panes.length)) return;

      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        panes: l.panes.map((p, idx) => {
          if (scope === 'all') return idx === sourceIndex ? p : { ...p, appearance: appearance ? { ...appearance } : undefined };
          return idx === targetIndex ? { ...p, appearance: appearance ? { ...appearance } : undefined } : p;
        }),
        updatedAt: Date.now(),
      }));
      set({ layouts });
      await persist(get());
    },

    addPane: async (pane) => {
      const active = get().layouts.find((l) => l.id === get().activeLayoutId);
      if (!active || active.panes.length >= 9) return null;
      const nextPane: PaneConfig = {
        id: `pane-${Date.now()}-${active.panes.length + 1}`,
        symbol: pane?.symbol ?? 'BTC-USD',
        timeframe: pane?.timeframe ?? '1h',
        chartType: pane?.chartType ?? 'candlestick',
        scaleMode: pane?.scaleMode ?? 'normal',
        indicators: pane?.indicators ?? [],
      };
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => ({
        ...l,
        panes: [...l.panes, nextPane],
        activePaneId: nextPane.id,
        updatedAt: Date.now(),
      }));
      set({ layouts });
      await persist(get());
      return nextPane;
    },

    removePane: async (paneId) => {
      const layouts = updateActiveLayout(get().layouts, get().activeLayoutId, (l) => {
        if (l.panes.length <= 1) return l;
        const remaining = l.panes.filter((p) => p.id !== paneId);
        const activePaneId =
          l.activePaneId === paneId ? (remaining[0]?.id ?? l.activePaneId) : l.activePaneId;
        return { ...l, panes: remaining, activePaneId, updatedAt: Date.now() };
      });
      set({ layouts });
      await persist(get());
    },

    resetLayouts: () => {
      const fresh = getInitialData();
      set({
        activeLayoutId: fresh.activeLayoutId,
        layouts: fresh.layouts,
        hydrated: false,
      });
    },
  };
});

export function selectActiveLayout(state: LayoutState): Layout | undefined {
  return state.layouts.find((l) => l.id === state.activeLayoutId) ?? state.layouts[0];
}
