import { create } from 'zustand';
import type { Drawing } from '../domain/drawings/types.ts';
import { getActiveRepository } from './repositoryContext.ts';

export interface DrawingsState {
  drawingsBySymbol: Record<string, Drawing[]>;
  loadedSymbols: Record<string, boolean>;

  loadDrawingsForSymbol: (symbol: string) => Promise<Drawing[]>;
  setDrawingsForSymbol: (symbol: string, drawings: Drawing[]) => Promise<void>;
  addDrawing: (symbol: string, drawing: Drawing) => Promise<void>;
  updateDrawing: (symbol: string, id: string, patch: Partial<Omit<Drawing, 'id'>>) => Promise<void>;
  removeDrawing: (symbol: string, id: string) => Promise<void>;
  clearDrawingsForSymbol: (symbol: string) => Promise<void>;
  resetDrawings: () => void;
}

export const useDrawingsStore = create<DrawingsState>((set, get) => ({
  drawingsBySymbol: {},
  loadedSymbols: {},

  loadDrawingsForSymbol: async (symbol) => {
    const drawings = await getActiveRepository().getDrawings(symbol);
    set((state) => ({
      drawingsBySymbol: { ...state.drawingsBySymbol, [symbol]: drawings },
      loadedSymbols: { ...state.loadedSymbols, [symbol]: true },
    }));
    return drawings;
  },

  setDrawingsForSymbol: async (symbol, drawings) => {
    set((state) => ({
      drawingsBySymbol: { ...state.drawingsBySymbol, [symbol]: drawings },
      loadedSymbols: { ...state.loadedSymbols, [symbol]: true },
    }));
    await getActiveRepository().saveDrawings(symbol, drawings);
  },

  addDrawing: async (symbol, drawing) => {
    const current = get().drawingsBySymbol[symbol] ?? [];
    const next = [...current, drawing];
    set((state) => ({
      drawingsBySymbol: { ...state.drawingsBySymbol, [symbol]: next },
      loadedSymbols: { ...state.loadedSymbols, [symbol]: true },
    }));
    await getActiveRepository().saveDrawings(symbol, next);
  },

  updateDrawing: async (symbol, id, patch) => {
    const current = get().drawingsBySymbol[symbol] ?? [];
    const next = current.map((d) => (d.id === id ? { ...d, ...patch } : d));
    set((state) => ({
      drawingsBySymbol: { ...state.drawingsBySymbol, [symbol]: next },
    }));
    await getActiveRepository().saveDrawings(symbol, next);
  },

  removeDrawing: async (symbol, id) => {
    const current = get().drawingsBySymbol[symbol] ?? [];
    const next = current.filter((d) => d.id !== id);
    set((state) => ({
      drawingsBySymbol: { ...state.drawingsBySymbol, [symbol]: next },
    }));
    await getActiveRepository().saveDrawings(symbol, next);
  },

  clearDrawingsForSymbol: async (symbol) => {
    set((state) => ({
      drawingsBySymbol: { ...state.drawingsBySymbol, [symbol]: [] },
      loadedSymbols: { ...state.loadedSymbols, [symbol]: true },
    }));
    await getActiveRepository().saveDrawings(symbol, []);
  },

  resetDrawings: () => set({ drawingsBySymbol: {}, loadedSymbols: {} }),
}));
