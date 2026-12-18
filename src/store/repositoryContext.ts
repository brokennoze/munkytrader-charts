import { LocalStorageRepository } from '../storage/localRepo.ts';
import type { StorageRepository } from '../storage/repository.ts';

let activeRepository: StorageRepository = new LocalStorageRepository();

export function getActiveRepository(): StorageRepository {
  return activeRepository;
}

export function setActiveRepository(repo: StorageRepository): void {
  activeRepository = repo;
}

export interface MergeSummary {
  mergedDrawingSymbols: number;
  mergedLayouts: number;
  mergedWatchlists: number;
  mergedScripts: number;
  mergedAlerts: number;
}

/**
 * Merges guest localStorage data into a signed-in remote repository without overwriting
 * existing remote items of the same ID.
 */
export async function mergeGuestDataIntoRemote(
  localRepo: StorageRepository,
  remoteRepo: StorageRepository
): Promise<MergeSummary> {
  const [localBundle, remoteBundle] = await Promise.all([
    localRepo.exportAll(),
    remoteRepo.exportAll(),
  ]);

  let mergedDrawingSymbols = 0;
  for (const [symbol, localList] of Object.entries(localBundle.drawings)) {
    if (localList.length === 0) continue;
    const remoteList = remoteBundle.drawings[symbol] ?? [];
    const seen = new Set(remoteList.map((d) => d.id));
    const additions = localList.filter((d) => !seen.has(d.id));
    if (additions.length > 0) {
      await remoteRepo.saveDrawings(symbol, [...remoteList, ...additions]);
      mergedDrawingSymbols += 1;
    }
  }

  const remoteLayoutIds = new Set(remoteBundle.layouts.layouts.map((l) => l.id));
  const extraLayouts = localBundle.layouts.layouts.filter((l) => !remoteLayoutIds.has(l.id));
  if (extraLayouts.length > 0) {
    await remoteRepo.saveLayouts({
      activeLayoutId: remoteBundle.layouts.activeLayoutId,
      layouts: [...remoteBundle.layouts.layouts, ...extraLayouts],
    });
  }

  const remoteWatchlistsById = new Map(remoteBundle.watchlists.lists.map((w) => [w.id, w]));
  let mergedWatchlists = 0;
  const nextWatchlists = remoteBundle.watchlists.lists.map((w) => ({ ...w, symbols: [...w.symbols] }));
  for (const localWl of localBundle.watchlists.lists) {
    const existing = remoteWatchlistsById.get(localWl.id);
    if (!existing) {
      nextWatchlists.push(localWl);
      mergedWatchlists += 1;
    } else {
      const target = nextWatchlists.find((w) => w.id === localWl.id);
      if (target) {
        const symSet = new Set(target.symbols);
        let added = false;
        for (const sym of localWl.symbols) {
          if (!symSet.has(sym)) {
            target.symbols.push(sym);
            symSet.add(sym);
            added = true;
          }
        }
        if (added) mergedWatchlists += 1;
      }
    }
  }
  if (mergedWatchlists > 0) {
    await remoteRepo.saveWatchlists({
      activeWatchlistId: remoteBundle.watchlists.activeWatchlistId,
      lists: nextWatchlists,
    });
  }

  const remoteScriptIds = new Set(remoteBundle.scripts.map((s) => s.id));
  const extraScripts = localBundle.scripts.filter((s) => !remoteScriptIds.has(s.id));
  if (extraScripts.length > 0) {
    await remoteRepo.saveScripts([...remoteBundle.scripts, ...extraScripts]);
  }

  const remoteAlertIds = new Set(remoteBundle.alerts.map((a) => a.id));
  const extraAlerts = localBundle.alerts.filter((a) => !remoteAlertIds.has(a.id));
  if (extraAlerts.length > 0) {
    await remoteRepo.saveAlerts([...remoteBundle.alerts, ...extraAlerts]);
  }

  return {
    mergedDrawingSymbols,
    mergedLayouts: extraLayouts.length,
    mergedWatchlists,
    mergedScripts: extraScripts.length,
    mergedAlerts: extraAlerts.length,
  };
}
