import { create } from 'zustand';
import {
  CRYPTO_SEED_WATCHLIST_ID,
  createCryptoSeedWatchlist,
  createDefaultWatchlistsData,
} from '../storage/schemas.ts';
import type { Watchlist, WatchlistsData } from '../storage/schemas.ts';
import { getActiveRepository } from './repositoryContext.ts';

export interface WatchlistState {
  activeWatchlistId: string;
  lists: Watchlist[];
  hydrated: boolean;

  hydrateWatchlists: () => Promise<void>;
  setActiveWatchlist: (id: string) => Promise<void>;
  createWatchlist: (name: string, symbols?: string[]) => Promise<Watchlist>;
  renameWatchlist: (id: string, name: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  setFavoriteColor: (id: string, color: string) => Promise<void>;
  setFavoriteEmoji: (id: string, emoji: string | undefined) => Promise<void>;
  deleteWatchlist: (id: string) => Promise<void>;
  addSymbol: (symbol: string) => Promise<void>;
  removeSymbol: (symbol: string) => Promise<void>;
  insertSectionBefore: (targetIndex: number, name?: string) => Promise<string | null>;
  renameSection: (index: number, name: string) => Promise<void>;
  removeSection: (index: number) => Promise<void>;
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
      const hasCryptoSeed = data.lists.some(
        (w) => w.id === CRYPTO_SEED_WATCHLIST_ID || w.name.toLowerCase() === 'crypto',
      );
      if (!hasCryptoSeed) {
        const nextLists = [...data.lists, createCryptoSeedWatchlist()];
        set({
          activeWatchlistId: data.activeWatchlistId,
          lists: nextLists,
          hydrated: true,
        });
        await persist({ activeWatchlistId: data.activeWatchlistId, lists: nextLists });
        return;
      }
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

    renameWatchlist: async (id, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const lists = get().lists.map((w) =>
        w.id === id ? { ...w, name: trimmed, updatedAt: Date.now() } : w,
      );
      set({ lists });
      await persist(get());
    },

    toggleFavorite: async (id) => {
      const lists = get().lists.map((w) =>
        w.id === id ? { ...w, favorite: !w.favorite, updatedAt: Date.now() } : w,
      );
      set({ lists });
      await persist(get());
    },

    setFavoriteColor: async (id, color) => {
      const lists = get().lists.map((w) =>
        w.id === id ? { ...w, favoriteColor: color, updatedAt: Date.now() } : w,
      );
      set({ lists });
      await persist(get());
    },

    setFavoriteEmoji: async (id, emoji) => {
      const lists = get().lists.map((w) =>
        w.id === id ? { ...w, favoriteEmoji: emoji || undefined, updatedAt: Date.now() } : w,
      );
      set({ lists });
      await persist(get());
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

    insertSectionBefore: async (targetIndex, name = 'New Section') => {
      const activeId = get().activeWatchlistId;
      const header = `###${name.trim() || 'New Section'}`;
      let inserted: string | null = null;
      const lists = get().lists.map((w) => {
        if (w.id !== activeId) return w;
        const clamped = Math.max(0, Math.min(targetIndex, w.symbols.length));
        const next = [...w.symbols];
        next.splice(clamped, 0, header);
        inserted = header;
        return { ...w, symbols: next, updatedAt: Date.now() };
      });
      set({ lists });
      await persist(get());
      return inserted;
    },

    renameSection: async (index, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const activeId = get().activeWatchlistId;
      const lists = get().lists.map((w) => {
        if (w.id !== activeId || index < 0 || index >= w.symbols.length) return w;
        if (!w.symbols[index].startsWith('###')) return w;
        const next = [...w.symbols];
        next[index] = `###${trimmed}`;
        return { ...w, symbols: next, updatedAt: Date.now() };
      });
      set({ lists });
      await persist(get());
    },

    removeSection: async (index) => {
      const activeId = get().activeWatchlistId;
      const lists = get().lists.map((w) => {
        if (w.id !== activeId || index < 0 || index >= w.symbols.length) return w;
        if (!w.symbols[index].startsWith('###')) return w;
        const next = w.symbols.filter((_, idx) => idx !== index);
        return { ...w, symbols: next, updatedAt: Date.now() };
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
