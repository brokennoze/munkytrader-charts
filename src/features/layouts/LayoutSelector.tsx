import { useEffect, useRef, useState } from 'react';
import { Columns2, Grid2x2, LayoutGrid, Plus, Rows2, Square, Trash2 } from 'lucide-react';
import type { GridPreset } from '../../storage/schemas';
import { selectActiveLayout, useLayoutStore } from '../../store';
import { gridPaneCount } from './layoutHelpers';

const PRESETS: readonly { grid: GridPreset; label: string; icon: React.ReactNode }[] = [
  { grid: '1x1', label: '1 × 1', icon: <Square size={14} /> },
  { grid: '1x2', label: '2 Columns', icon: <Columns2 size={14} /> },
  { grid: '2x1', label: '2 Rows', icon: <Rows2 size={14} /> },
  { grid: '2x2', label: '2 × 2 Grid', icon: <Grid2x2 size={14} /> },
];

const FALLBACK_SYMBOLS = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD'] as const;

/** Top-bar dropdown for switching grid presets and saving/loading named layouts. */
export function LayoutSelector() {
  const layouts = useLayoutStore((s) => s.layouts);
  const activeLayout = useLayoutStore(selectActiveLayout);
  const setGrid = useLayoutStore((s) => s.setGrid);
  const addPane = useLayoutStore((s) => s.addPane);
  const switchLayout = useLayoutStore((s) => s.switchLayout);
  const createLayout = useLayoutStore((s) => s.createLayout);
  const deleteLayout = useLayoutStore((s) => s.deleteLayout);

  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!activeLayout) return null;

  const handleSelectGrid = async (grid: GridPreset) => {
    const needed = gridPaneCount(grid);
    const currentCount = activeLayout.panes.length;
    for (let i = currentCount; i < needed; i++) {
      await addPane({ symbol: FALLBACK_SYMBOLS[i % FALLBACK_SYMBOLS.length] ?? 'BTC-USD', timeframe: '1h' });
    }
    await setGrid(grid);
    setOpen(false);
  };

  const handleSaveAsNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await createLayout(trimmed, {
      grid: activeLayout.grid,
      panes: activeLayout.panes.map((p) => ({ ...p, indicators: [...p.indicators] })),
      activePaneId: activeLayout.activePaneId,
    });
    setNewName('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Layouts and grid presets"
        onClick={() => setOpen((v) => !v)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 10px',
          borderRadius: 5,
          border: '1px solid #2a2e39',
          background: open ? '#2a2e39' : '#131722',
          color: '#d1d4dc',
          fontSize: 12,
          cursor: 'pointer',
        }}
      >
        <LayoutGrid size={14} />
        <span>{activeLayout.name}</span>
        <span style={{ color: '#868d9d', fontSize: 11 }}>({activeLayout.grid})</span>
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 100,
            width: 260,
            background: '#1e222d',
            border: '1px solid #2a2e39',
            borderRadius: 8,
            padding: 10,
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            color: '#d1d4dc',
            fontSize: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: '#868d9d', marginBottom: 6 }}>Grid Preset</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {PRESETS.map((p) => {
                const active = activeLayout.grid === p.grid;
                return (
                  <button
                    key={p.grid}
                    type="button"
                    onClick={() => void handleSelectGrid(p.grid)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 8px',
                      borderRadius: 5,
                      border: active ? '1px solid #2962ff' : '1px solid #2a2e39',
                      background: active ? 'rgba(41, 98, 255, 0.2)' : '#131722',
                      color: active ? '#ffffff' : '#d1d4dc',
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                  >
                    {p.icon}
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ borderTop: '1px solid #2a2e39', paddingTop: 8 }}>
            <div style={{ fontSize: 11, color: '#868d9d', marginBottom: 6 }}>Saved Layouts</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 140, overflowY: 'auto' }}>
              {layouts.map((l) => {
                const isCurrent = l.id === activeLayout.id;
                return (
                  <div
                    key={l.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 6px',
                      borderRadius: 4,
                      background: isCurrent ? 'rgba(41, 98, 255, 0.16)' : 'transparent',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void switchLayout(l.id);
                        setOpen(false);
                      }}
                      style={{
                        flex: 1,
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        color: isCurrent ? '#ffffff' : '#d1d4dc',
                        cursor: 'pointer',
                        fontSize: 12,
                        padding: 0,
                      }}
                    >
                      {l.name} <span style={{ color: '#868d9d', fontSize: 11 }}>({l.grid})</span>
                    </button>
                    {layouts.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete layout ${l.name}`}
                        onClick={() => void deleteLayout(l.id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#868d9d',
                          cursor: 'pointer',
                          padding: 2,
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveAsNew(e)}
            style={{ display: 'flex', gap: 6, borderTop: '1px solid #2a2e39', paddingTop: 8 }}
          >
            <input
              type="text"
              aria-label="New layout name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Save layout as…"
              style={{
                flex: 1,
                background: '#131722',
                border: '1px solid #2a2e39',
                borderRadius: 4,
                color: '#d1d4dc',
                padding: '5px 8px',
                fontSize: 12,
                minWidth: 0,
              }}
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '5px 9px',
                borderRadius: 4,
                border: 'none',
                background: '#2962ff',
                color: '#ffffff',
                cursor: newName.trim() ? 'pointer' : 'not-allowed',
                opacity: newName.trim() ? 1 : 0.5,
                fontSize: 12,
              }}
            >
              <Plus size={13} />
              Save
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
