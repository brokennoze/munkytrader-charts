import { useEffect, useRef, useState } from 'react';
import { Check, LayoutGrid, Pencil, Plus, Save, Star, Trash2 } from 'lucide-react';
import { Button, FavoritePill, Input, SectionHeading } from '../../components/ui';
import { selectActiveLayout, useLayoutStore } from '../../store';
import { gridPaneCount } from './layoutHelpers';

/** Top-bar dropdown for explicitly loading, saving, overwriting, renaming, and favoriting Layout Templates. */
export function LayoutSelector() {
  const layouts = useLayoutStore((s) => s.layouts);
  const activeLayout = useLayoutStore(selectActiveLayout);
  const switchLayout = useLayoutStore((s) => s.switchLayout);
  const overwriteLayout = useLayoutStore((s) => s.overwriteLayout);
  const createLayout = useLayoutStore((s) => s.createLayout);
  const renameLayout = useLayoutStore((s) => s.renameLayout);
  const toggleLayoutFavorite = useLayoutStore((s) => s.toggleLayoutFavorite);
  const setLayoutFavoriteColor = useLayoutStore((s) => s.setLayoutFavoriteColor);
  const setLayoutFavoriteEmoji = useLayoutStore((s) => s.setLayoutFavoriteEmoji);
  const deleteLayout = useLayoutStore((s) => s.deleteLayout);

  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditingId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setEditingId(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!activeLayout) return null;

  const handleSaveAsNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await createLayout(trimmed, {
      grid: activeLayout.grid,
      panes: activeLayout.panes.map((p) => ({
        ...p,
        indicators: p.indicators.map((ind) => ({ ...ind, inputs: { ...ind.inputs } })),
      })),
      activePaneId: activeLayout.activePaneId,
    });
    setNewName('');
    setOpen(false);
  };

  const handleOverwrite = async (id: string) => {
    await overwriteLayout(id);
    setSavedNoticeId(id);
    window.setTimeout(() => {
      setSavedNoticeId((curr) => (curr === id ? null : curr));
    }, 1200);
  };

  const commitRename = (id: string) => {
    const trimmed = draftName.trim();
    if (trimmed) void renameLayout(id, trimmed);
    setEditingId(null);
  };

  const favorites = layouts.filter((l) => l.favorite);

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      <Button
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Layout Templates"
        title="Layout Templates"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs ${
          open ? 'bg-[#2a2e39] text-white' : 'bg-[#131722] text-[#d1d4dc]'
        }`}
      >
        <LayoutGrid size={14} />
        <span>Layouts</span>
      </Button>

      {favorites.length > 0 && (
        <div role="group" aria-label="Favorite layout templates" className="flex items-center gap-1">
          {favorites.map((l) => (
            <FavoritePill
              key={l.id}
              name={l.name}
              color={l.favoriteColor}
              emoji={l.favoriteEmoji}
              onClick={() => void switchLayout(l.id)}
              onColorChange={(c) => void setLayoutFavoriteColor(l.id, c)}
              onEmojiChange={(em) => void setLayoutFavoriteEmoji(l.id, em)}
              onRemoveFavorite={() => void toggleLayoutFavorite(l.id)}
            />
          ))}
        </div>
      )}

      {open && (
        <div
          role="menu"
          aria-label="Layout Templates"
          className="absolute right-0 top-[calc(100%+6px)] z-[100] flex w-[290px] flex-col gap-2.5 rounded-lg border border-[#2a2e39] bg-[#1e222d] p-2.5 text-xs text-[#d1d4dc] shadow-2xl"
        >
          <div>
            <SectionHeading className="mb-1.5">Layout Templates</SectionHeading>
            <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
              {layouts.map((l) => {
                const isEditing = editingId === l.id;
                const justSaved = savedNoticeId === l.id;
                return (
                  <div
                    key={l.id}
                    className="flex items-center gap-1 rounded px-1.5 py-1 hover:bg-[#2a2e39]/60"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1">
                        <Input
                          autoFocus
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onBlur={() => commitRename(l.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(l.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="min-w-0 flex-1 py-0.5"
                        />
                        <Button
                          variant="icon"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => commitRename(l.id)}
                          title="Save name"
                          className="p-0.5 text-[#26a69a]"
                        >
                          <Check size={13} />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          title={`Load "${l.name}"`}
                          onClick={() => {
                            void switchLayout(l.id);
                            setOpen(false);
                          }}
                          className="min-w-0 flex-1 cursor-pointer truncate border-none bg-transparent p-0 text-left text-xs text-[#d1d4dc] hover:text-white"
                        >
                          {l.name}{' '}
                          <span className="text-[11px] font-normal text-[#868d9d]">
                            ({gridPaneCount(l.grid)})
                          </span>
                        </button>
                        <Button
                          variant="icon"
                          aria-label={`Save current layout to ${l.name}`}
                          title={`Save current workspace to "${l.name}"`}
                          onClick={() => void handleOverwrite(l.id)}
                          className={`p-0.5 ${justSaved ? 'text-[#26a69a]' : 'hover:text-[#5b9cf6]'}`}
                        >
                          {justSaved ? <Check size={12} /> : <Save size={12} />}
                        </Button>
                        <Button
                          variant="icon"
                          aria-label={l.favorite ? `Unstar template ${l.name}` : `Star template ${l.name}`}
                          title={l.favorite ? 'Remove from favorites' : 'Add to favorites'}
                          onClick={() => void toggleLayoutFavorite(l.id)}
                          className={`p-0.5 ${l.favorite ? 'text-[#f59e0b]' : ''}`}
                        >
                          <Star size={12} fill={l.favorite ? '#f59e0b' : 'none'} />
                        </Button>
                        <Button
                          variant="icon"
                          aria-label={`Rename template ${l.name}`}
                          title="Rename template"
                          onClick={() => {
                            setDraftName(l.name);
                            setEditingId(l.id);
                          }}
                          className="p-0.5"
                        >
                          <Pencil size={12} />
                        </Button>
                        {layouts.length > 1 && (
                          <Button
                            variant="icon"
                            aria-label={`Delete template ${l.name}`}
                            title="Delete template"
                            onClick={() => void deleteLayout(l.id)}
                            className="p-0.5 hover:text-[#ef5350]"
                          >
                            <Trash2 size={13} />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveAsNew(e)}
            className="flex gap-1.5 border-t border-[#2a2e39] pt-2"
          >
            <Input
              type="text"
              aria-label="New template name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Save as new template…"
              className="min-w-0 flex-1 py-1"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!newName.trim()}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs"
            >
              <Plus size={13} />
              Save
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
