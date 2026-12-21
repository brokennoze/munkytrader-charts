import { useEffect, useRef, useState } from 'react';
import { Columns2, Grid2x2, Rows2, Square } from 'lucide-react';
import { Button, SectionHeading } from '../../components/ui';
import type { GridPreset } from '../../storage/schemas';
import { selectActiveLayout, useLayoutStore } from '../../store';
import { gridPaneCount } from './layoutHelpers';

const PRESETS: readonly { grid: GridPreset; label: string; short: string; icon: React.ReactNode }[] = [
  { grid: '1x1', label: '1 × 1', short: '1×1', icon: <Square size={14} /> },
  { grid: '1x2', label: '2 Columns', short: '1×2', icon: <Columns2 size={14} /> },
  { grid: '2x1', label: '2 Rows', short: '2×1', icon: <Rows2 size={14} /> },
  { grid: '2x2', label: '2 × 2 Grid', short: '2×2', icon: <Grid2x2 size={14} /> },
];

const FALLBACK_SYMBOLS = ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD'] as const;

/** Compact top-bar dropdown solely for choosing the number/arrangement of visible charts. */
export function GridSelector() {
  const activeLayout = useLayoutStore(selectActiveLayout);
  const setGrid = useLayoutStore((s) => s.setGrid);
  const addPane = useLayoutStore((s) => s.addPane);

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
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

  const current = PRESETS.find((p) => p.grid === activeLayout.grid) ?? PRESETS[0];

  const handleSelectGrid = async (grid: GridPreset) => {
    const needed = gridPaneCount(grid);
    for (let i = activeLayout.panes.length; i < needed; i++) {
      await addPane({
        symbol: FALLBACK_SYMBOLS[i % FALLBACK_SYMBOLS.length] ?? 'BTC-USD',
        timeframe: '1h',
      });
    }
    await setGrid(grid);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Number of charts"
        title="Charts"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-1 text-xs ${
          open ? 'bg-[#2a2e39] text-white' : 'bg-[#131722] text-[#d1d4dc]'
        }`}
      >
        {current.icon}
        <span>{current.short}</span>
      </Button>

      {open && (
        <div
          role="menu"
          aria-label="Chart count"
          className="absolute right-0 top-[calc(100%+6px)] z-[100] flex w-[210px] flex-col gap-1.5 rounded-lg border border-[#2a2e39] bg-[#1e222d] p-2.5 text-xs text-[#d1d4dc] shadow-2xl"
        >
          <SectionHeading>Charts</SectionHeading>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((p) => {
              const active = activeLayout.grid === p.grid;
              return (
                <button
                  key={p.grid}
                  type="button"
                  onClick={() => void handleSelectGrid(p.grid)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1.5 text-xs ${
                    active
                      ? 'border-[#2962ff] bg-[#2962ff]/20 text-white'
                      : 'border-[#2a2e39] bg-[#131722] text-[#d1d4dc] hover:bg-[#2a2e39]'
                  }`}
                >
                  {p.icon}
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
