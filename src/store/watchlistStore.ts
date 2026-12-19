import { create } from 'zustand';
import { createDefaultWatchlistsData } from '../storage/schemas.ts';
import type { Watchlist, WatchlistsData } from '../storage/schemas.ts';
import { getActiveRepository } from './repositoryContext.ts';

export interface WatchlistState {
  activeWatchlistId: string;
  lists: Watchlist[];
  hydrated: boolean;

  hydrateWatchlists: () => Promise<void>;
  setActiveWatchlist: (id: string) => Promise<void>;
  createWatchlist: (name: string, symbols?: string[]) => Promise<Watchlist>;
  deleteWatchlist: (id: string) => Promise<void>;
  addSymbol: (symbol: string) => Promise<void>;
  removeSymbol: (symbol: string) => Promise<void>;
  resetWatchlists: () => void;
}

function persist(state: { activeWatchlistId: string; lists: Watchlist[] }): Promise<void> {
  return getActiveRepository().saveWatchlists({
    activeWatchlistId: state.activeWatchlistId,
    lists: state.lists,
  });
}

export const useWatchlistStore = create<WatchlistState>((set, get) => {
  const initial: WatchlistsData = createDefaultWatchlistsData();

  return {
    activeWatchlistId: initial.activeWatchlistId,
    lists: initial.lists,
    hydrated: false,

    hydrateWatchlists: async () => {
      const data = await getActiveRepository().getWatchlists();
      set({
        activeWatchlistId: data.activeWatchlistId,
        lists: data.lists,
        hydrated: true,
      });
    },

    setActiveWatchlist: async (id) => {
      if (!get().lists.some((w) => w.id === id)) return;
      set({ activeWatchlistId: id });
      await persist(get());
    },

    createWatchlist: async (name, symbols = []) => {
      const now = Date.now();
      const created: Watchlist = {
        id: `wl-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || 'New Watchlist',
        symbols: Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))),
        updatedAt: now,
      };
      set({ lists: [...get().lists, created], activeWatchlistId: created.id });
      await persist(get());
      return created;
    },

    deleteWatchlist: async (id) => {
      const current = get().lists;
      if (current.length <= 1) return;
      const lists = current.filter((w) => w.id !== id);
      const nextActive =
        get().activeWatchlistId === id ? (lists[0]?.id ?? get().activeWatchlistId) : get().activeWatchlistId;
      set({ lists, activeWatchlistId: nextActive });
      await persist(get());
    },

    addSymbol: async (symbol) => {
      const normalized = symbol.trim().toUpperCase();
      if (!normalized) return;
      const activeId = get().activeWatchlistId;
      const lists = get().lists.map((w) => {
        if (w.id !== activeId || w.symbols.includes(normalized)) return w;
        return { ...w, symbols: [...w.symbols, normalized], updatedAt: Date.now() };
      });
      set({ lists });
      await persist(get());
    },

    removeSymbol: async (symbol) => {
      const normalized = symbol.trim().toUpperCase();
      const activeId = get().activeWatchlistId;
      const lists = get().lists.map((w) => {
        if (w.id !== activeId) return w;
        return { ...w, symbols: w.symbols.filter((s) => s !== normalized), updatedAt: Date.now() };
      });
      set({ lists });
      await persist(get());
    },

    resetWatchlists: () => {
      const fresh = createDefaultWatchlistsData();
      set({
        activeWatchlistId: fresh.activeWatchlistId,
        lists: fresh.lists,
        hydrated: false,
      });
    },
  };
});

export function selectActiveWatchlist(state: WatchlistState): Watchlist | undefined {
  return state.lists.find((w) => w.id === state.activeWatchlistId) ?? state.lists[0];
}
