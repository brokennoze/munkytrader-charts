import { useEffect, useMemo, useState } from 'react';
import { Code2, Plus, Search, Star } from 'lucide-react';
import {
  Button,
  ContextMenu,
  Dialog,
  Input,
  ScrollArea,
  SegmentedControl,
} from '../../components/ui';
import {
  createIndicatorInstance,
  listIndicatorDefinitions,
  type IndicatorId,
  type IndicatorInstance,
} from '../../domain/indicators';
import { SCRIPT_PRESETS } from '../../domain/scripting';
import type { SavedScript } from '../../storage/schemas';
import { getActiveRepository, useUiStore } from '../../store';

export interface IndicatorPickerModalProps {
  open: boolean;
  onClose: () => void;
  onApply: (instance: IndicatorInstance) => void;
}

type PickerTab = 'builtin' | 'favorites' | 'scripts';

const TAB_OPTIONS = [
  { value: 'builtin' as const, label: 'Built-in' },
  { value: 'favorites' as const, label: 'Favorites' },
  { value: 'scripts' as const, label: 'Scripts' },
];

interface ScriptListItem {
  id: string;
  name: string;
  description: string;
  kind: 'preset' | 'saved';
}

function IndicatorPickerContent({
  onClose,
  onApply,
}: Omit<IndicatorPickerModalProps, 'open'>) {
  const definitions = useMemo(() => listIndicatorDefinitions(), []);
  const favoriteIndicators = useUiStore((s) => s.preferences.favoriteIndicators);
  const updatePreferences = useUiStore((s) => s.updatePreferences);

  const [tab, setTab] = useState<PickerTab>('builtin');
  const [query, setQuery] = useState('');
  const [savedScripts, setSavedScripts] = useState<SavedScript[]>([]);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    itemId: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getActiveRepository()
      .getScripts()
      .then((list) => {
        if (!cancelled) setSavedScripts(list);
      })
      .catch(() => {
        // Non-fatal: presets remain visible
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const favSet = useMemo(() => new Set(favoriteIndicators), [favoriteIndicators]);

  const toggleFavorite = (itemId: string) => {
    const next = favSet.has(itemId)
      ? favoriteIndicators.filter((id) => id !== itemId)
      : [...favoriteIndicators, itemId];
    void updatePreferences({ favoriteIndicators: next });
  };

  const scriptItems = useMemo<ScriptListItem[]>(() => {
    const presets: ScriptListItem[] = SCRIPT_PRESETS.map((p) => ({
      id: `script:${p.id}`,
      name: p.name,
      description: p.description,
      kind: 'preset',
    }));
    const saved: ScriptListItem[] = savedScripts.map((s) => ({
      id: `script:${s.id}`,
      name: s.name,
      description: 'Custom saved script',
      kind: 'saved',
    }));
    return [...saved, ...presets];
  }, [savedScripts]);

  const q = query.trim().toLowerCase();

  const filteredBuiltins = useMemo(() => {
    const base =
      tab === 'favorites'
        ? definitions.filter((d) => favSet.has(d.id))
        : definitions;
    if (!q) return base;
    return base.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.shortName.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q),
    );
  }, [definitions, favSet, q, tab]);

  const filteredScripts = useMemo(() => {
    const base =
      tab === 'favorites'
        ? scriptItems.filter((s) => favSet.has(s.id))
        : scriptItems;
    if (!q) return base;
    return base.filter(
      (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q),
    );
  }, [scriptItems, favSet, q, tab]);

  const handleAddBuiltin = (id: IndicatorId) => {
    onApply(createIndicatorInstance(id));
    onClose();
  };

  const showBuiltins = tab === 'builtin' || tab === 'favorites';
  const showScripts = tab === 'scripts' || tab === 'favorites';

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidthClass="max-w-[440px]"
      title="Indicators"
      ariaLabel="Add indicator"
    >
      <div className="-mx-5 -my-5 flex h-[400px] flex-col">
        <div className="flex flex-col gap-2 border-b border-[#2a2e39] p-3">
          <SegmentedControl
            fullWidth
            ariaLabel="Indicator category"
            options={TAB_OPTIONS}
            value={tab}
            onChange={setTab}
          />
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[#868d9d]"
            />
            <Input
              fullWidth
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search indicators..."
              aria-label="Search indicators"
              className="pl-7 text-[13px]"
            />
          </div>
        </div>

        <ScrollArea className="flex-1">
          {showBuiltins &&
            filteredBuiltins.map((def) => {
              const isFav = favSet.has(def.id);
              return (
                <div
                  key={def.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      itemId: def.id,
                      label: def.name,
                    });
                  }}
                  className="group flex items-center gap-2 border-b border-[#2a2e39]/40 px-3 py-2 text-[13px] text-[#d1d4dc] hover:bg-[#2a2e39]"
                >
                  <button
                    type="button"
                    onClick={() => handleAddBuiltin(def.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 border-none bg-transparent p-0 text-left text-inherit"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#f0f3fa]">{def.name}</div>
                      <div className="truncate text-[11px] text-[#868d9d]">{def.description}</div>
                    </div>
                    <span className="shrink-0 rounded-sm bg-[#131722] px-1.5 py-0.5 text-[10px] uppercase text-[#868d9d]">
                      {def.placement}
                    </span>
                  </button>

                  <Button
                    variant="icon"
                    aria-label={
                      isFav
                        ? `Remove ${def.name} from favorites`
                        : `Add ${def.name} to favorites`
                    }
                    title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    onClick={() => toggleFavorite(def.id)}
                    className={`shrink-0 p-1 ${isFav ? 'text-[#f59e0b]' : ''}`}
                  >
                    <Star size={13} fill={isFav ? '#f59e0b' : 'none'} />
                  </Button>

                  <Button
                    variant="icon"
                    aria-label={`Add ${def.name} to chart`}
                    title="Add to chart"
                    onClick={() => handleAddBuiltin(def.id)}
                    className="shrink-0 p-1 text-[#5b9cf6] hover:bg-[#2962ff]/20"
                  >
                    <Plus size={14} />
                  </Button>
                </div>
              );
            })}

          {showScripts &&
            filteredScripts.map((script) => {
              const isFav = favSet.has(script.id);
              return (
                <div
                  key={script.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      itemId: script.id,
                      label: script.name,
                    });
                  }}
                  className="flex items-center gap-2 border-b border-[#2a2e39]/40 px-3 py-2 text-[13px] text-[#d1d4dc] hover:bg-[#2a2e39]"
                >
                  <Code2 size={14} className="shrink-0 text-[#5b9cf6]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-[#f0f3fa]">{script.name}</div>
                    <div className="truncate text-[11px] text-[#868d9d]">
                      {script.kind === 'saved' ? 'Saved script' : 'Script preset'}
                    </div>
                  </div>
                  <Button
                    variant="icon"
                    aria-label={
                      isFav
                        ? `Remove ${script.name} from favorites`
                        : `Add ${script.name} to favorites`
                    }
                    title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    onClick={() => toggleFavorite(script.id)}
                    className={`shrink-0 p-1 ${isFav ? 'text-[#f59e0b]' : ''}`}
                  >
                    <Star size={13} fill={isFav ? '#f59e0b' : 'none'} />
                  </Button>
                </div>
              );
            })}

          {((showBuiltins && filteredBuiltins.length === 0) &&
            (!showScripts || filteredScripts.length === 0)) ||
          (tab === 'scripts' && filteredScripts.length === 0) ? (
            <div className="p-6 text-center text-xs text-[#868d9d]">
              {tab === 'favorites'
                ? 'No favorite indicators yet. Right-click or star any indicator to pin it.'
                : 'No matching indicators'}
            </div>
          ) : null}
        </ScrollArea>

        <div className="border-t border-[#2a2e39] px-3 py-2 text-[11px] text-[#868d9d]">
          Indicators are added with defaults. Customize each instance from the Layers outliner.
        </div>
      </div>

      <ContextMenu
        open={contextMenu !== null}
        x={contextMenu?.x ?? 0}
        y={contextMenu?.y ?? 0}
        ariaLabel="Indicator actions"
        items={
          contextMenu
            ? [
                {
                  id: 'toggle-fav',
                  label: favSet.has(contextMenu.itemId)
                    ? `Remove "${contextMenu.label}" from favorites`
                    : `Add "${contextMenu.label}" to favorites`,
                  checked: favSet.has(contextMenu.itemId),
                },
              ]
            : []
        }
        onSelect={() => {
          if (contextMenu) toggleFavorite(contextMenu.itemId);
        }}
        onClose={() => setContextMenu(null)}
      />
    </Dialog>
  );
}

/** Searchable modal to add indicators with defaults, featuring Built-in/Favorites/Scripts tabs. */
export function IndicatorPickerModal({ open, onClose, onApply }: IndicatorPickerModalProps) {
  if (!open) return null;
  return <IndicatorPickerContent onClose={onClose} onApply={onApply} />;
}
