import type { StorageRepository } from '../storage/repository.ts';
import { useDrawingsStore } from './drawingsStore.ts';
import { useLayoutStore } from './layoutStore.ts';
import { setActiveRepository } from './repositoryContext.ts';
import { useUiStore } from './uiStore.ts';
import { useWatchlistStore } from './watchlistStore.ts';

export { useUiStore } from './uiStore.ts';
export type { ActiveTool, UiState } from './uiStore.ts';

export { useLayoutStore, selectActiveLayout } from './layoutStore.ts';
export type { LayoutState } from './layoutStore.ts';

export { useDrawingsStore } from './drawingsStore.ts';
export type { DrawingsState } from './drawingsStore.ts';

export { useWatchlistStore, selectActiveWatchlist } from './watchlistStore.ts';
export type { WatchlistState } from './watchlistStore.ts';

export {
  getActiveRepository,
  setActiveRepository,
  mergeGuestDataIntoRemote,
} from './repositoryContext.ts';
export type { MergeSummary } from './repositoryContext.ts';

export async function hydrateAllStores(): Promise<void> {
  useDrawingsStore.getState().resetDrawings();
  await Promise.all([
    useUiStore.getState().hydrateUi(),
    useLayoutStore.getState().hydrateLayouts(),
    useWatchlistStore.getState().hydrateWatchlists(),
  ]);
}

/**
 * Switches the backing repository (e.g. LocalStorageRepository <-> FirestoreRepository)
 * and re-hydrates all store slices from the new source.
 */
export async function switchRepository(repo: StorageRepository): Promise<void> {
  setActiveRepository(repo);
  await hydrateAllStores();
}

export function resetAllStores(): void {
  useUiStore.getState().resetUi();
  useLayoutStore.getState().resetLayouts();
  useDrawingsStore.getState().resetDrawings();
  useWatchlistStore.getState().resetWatchlists();
}
