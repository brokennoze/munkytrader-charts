import { beforeEach, describe, expect, it } from 'vitest';
import type { Drawing } from '../domain/drawings/types.ts';
import { LocalStorageRepository, createMemoryStorage } from '../storage/localRepo.ts';
import {
  hydrateAllStores,
  mergeGuestDataIntoRemote,
  resetAllStores,
  selectActiveLayout,
  selectActiveWatchlist,
  setActiveRepository,
  switchRepository,
  useDrawingsStore,
  useLayoutStore,
  useUiStore,
  useWatchlistStore,
} from './index.ts';

function makeDrawing(id: string, symbol: string): Drawing {
  return {
    id,
    kind: 'trendline',
    anchors: [
      { time: 1700000000, price: 100 },
      { time: 1700003600, price: 120 },
    ],
    style: { color: '#2962ff', width: 2, dash: 'solid', opacity: 1 },
    locked: false,
    visible: true,
    zIndex: 0,
    symbol,
    createdAt: 1700000000,
  };
}

describe('Zustand stores + repository wiring', () => {
  beforeEach(() => {
    resetAllStores();
    setActiveRepository(new LocalStorageRepository(createMemoryStorage()));
  });

  it('switches layouts, updates panes, and persists to the active repository', async () => {
    const repo = new LocalStorageRepository(createMemoryStorage());
    await switchRepository(repo);

    const created = await useLayoutStore.getState().createLayout('Swing Desk');
    expect(useLayoutStore.getState().activeLayoutId).toBe(created.id);

    const firstPaneId = created.panes[0]!.id;
    await useLayoutStore.getState().updatePane(firstPaneId, { symbol: 'ETH-USD', timeframe: '4h' });
    await useLayoutStore.getState().setGrid('2x2');
    const addedPane = await useLayoutStore.getState().addPane({ symbol: 'SOL-USD', timeframe: '15m' });
    expect(addedPane).not.toBeNull();

    // Switch back to default and verify active layout selector
    await useLayoutStore.getState().switchLayout('default');
    expect(selectActiveLayout(useLayoutStore.getState())?.id).toBe('default');

    // Re-hydrate from the same repo into a fresh store state
    resetAllStores();
    await hydrateAllStores();
    const restored = useLayoutStore.getState().layouts.find((l) => l.id === created.id);
    expect(restored?.name).toBe('Swing Desk');
    expect(restored?.grid).toBe('2x2');
    expect(restored?.panes).toHaveLength(2);
    expect(restored?.panes[0]?.symbol).toBe('ETH-USD');
    expect(restored?.panes[0]?.timeframe).toBe('4h');
  });

  it('stores and hydrates drawings independently per symbol', async () => {
    const repo = new LocalStorageRepository(createMemoryStorage());
    await switchRepository(repo);

    const btcDrawing = makeDrawing('d-btc', 'BTC-USD');
    const ethDrawing = makeDrawing('d-eth', 'ETH-USD');

    await useDrawingsStore.getState().addDrawing('BTC-USD', btcDrawing);
    await useDrawingsStore.getState().addDrawing('ETH-USD', ethDrawing);
    await useDrawingsStore.getState().updateDrawing('BTC-USD', 'd-btc', { locked: true });

    expect(useDrawingsStore.getState().drawingsBySymbol['BTC-USD']?.[0]?.locked).toBe(true);
    expect(useDrawingsStore.getState().drawingsBySymbol['ETH-USD']).toHaveLength(1);

    // Clear in-memory store and re-load from repository
    useDrawingsStore.getState().resetDrawings();
    const loadedBtc = await useDrawingsStore.getState().loadDrawingsForSymbol('BTC-USD');
    const loadedEth = await useDrawingsStore.getState().loadDrawingsForSymbol('ETH-USD');
    expect(loadedBtc).toHaveLength(1);
    expect(loadedBtc[0]?.locked).toBe(true);
    expect(loadedEth[0]?.id).toBe('d-eth');

    await useDrawingsStore.getState().removeDrawing('BTC-USD', 'd-btc');
    expect(await repo.getDrawings('BTC-USD')).toEqual([]);
  });

  it('updates watchlist and UI settings and hydrates across repository switches', async () => {
    const repoA = new LocalStorageRepository(createMemoryStorage());
    const repoB = new LocalStorageRepository(createMemoryStorage());

    await switchRepository(repoA);
    await useWatchlistStore.getState().addSymbol('NVDA');
    await useUiStore.getState().updateChartSettings({ theme: 'light', magnetMode: 'weak' });

    expect(selectActiveWatchlist(useWatchlistStore.getState())?.symbols).toContain('NVDA');
    expect(useUiStore.getState().chartSettings.theme).toBe('light');

    // Switching to an empty repoB resets state to repoB's defaults
    await switchRepository(repoB);
    expect(selectActiveWatchlist(useWatchlistStore.getState())?.symbols).not.toContain('NVDA');
    expect(useUiStore.getState().chartSettings.theme).toBe('dark');

    // Switching back to repoA restores repoA's persisted state
    await switchRepository(repoA);
    expect(selectActiveWatchlist(useWatchlistStore.getState())?.symbols).toContain('NVDA');
    expect(useUiStore.getState().chartSettings.theme).toBe('light');
  });

  it('merges guest data into remote repository without duplicating existing items', async () => {
    const localRepo = new LocalStorageRepository(createMemoryStorage());
    const remoteRepo = new LocalStorageRepository(createMemoryStorage());

    await localRepo.saveDrawings('BTC-USD', [makeDrawing('d-shared', 'BTC-USD'), makeDrawing('d-local', 'BTC-USD')]);
    await remoteRepo.saveDrawings('BTC-USD', [makeDrawing('d-shared', 'BTC-USD')]);

    const localWatchlists = await localRepo.getWatchlists();
    localWatchlists.lists[0]!.symbols.push('AAPL');
    await localRepo.saveWatchlists(localWatchlists);

    const summary = await mergeGuestDataIntoRemote(localRepo, remoteRepo);
    expect(summary.mergedDrawingSymbols).toBe(1);
    expect(summary.mergedWatchlists).toBe(1);

    const remoteDrawings = await remoteRepo.getDrawings('BTC-USD');
    expect(remoteDrawings.map((d) => d.id)).toEqual(['d-shared', 'd-local']);

    const remoteWatchlists = await remoteRepo.getWatchlists();
    expect(remoteWatchlists.lists[0]?.symbols).toContain('AAPL');
  });
});
