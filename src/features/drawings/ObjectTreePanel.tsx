import { Eye, EyeOff, Layers, Lock, Trash2, Unlock } from 'lucide-react';
import { Button, Panel, PanelHeader } from '../../components/ui';
import type { Drawing, DrawingPatch } from '../../domain/drawings';

export interface ObjectTreePanelProps {
  symbol: string;
  drawings: readonly Drawing[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: DrawingPatch) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

/** Panel listing all drawings on the active symbol with select, visibility, lock, and delete controls. */
export function ObjectTreePanel({
  symbol,
  drawings,
  selectedId,
  onSelect,
  onUpdate,
  onDelete,
  onClose,
}: ObjectTreePanelProps) {
  const ordered = [...drawings].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <Panel
      bordered={false}
      role="complementary"
      aria-label="Object tree"
      className="w-60 shrink-0 border-r border-[#2a2e39] text-xs"
    >
      <PanelHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <Layers size={14} />
            Objects · {symbol}
          </span>
        }
        onClose={onClose}
        closeLabel="Close object tree"
        className="bg-transparent px-2.5 py-2"
      />

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto p-1.5">
        {ordered.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#787b86]">
            No drawings on {symbol}.
          </div>
        ) : (
          ordered.map((d) => {
            const selected = d.id === selectedId;
            const title = d.text?.trim() ? `${d.kind} — ${d.text.trim()}` : d.kind;
            return (
              <div
                key={d.id}
                className={`flex items-center gap-1.5 rounded border px-1.5 py-1 ${
                  selected
                    ? 'border-[#2962ff] bg-[#2962ff]/20'
                    : 'border-[#2a2e39] bg-[#131722]'
                } ${d.visible ? 'opacity-100' : 'opacity-50'}`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(d.id)}
                  className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-none bg-transparent p-0 text-left text-xs text-[#e0e3eb]"
                >
                  <span
                    style={{ background: d.style.color }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                  <span className="truncate capitalize">{title}</span>
                </button>

                <Button
                  variant="icon"
                  aria-label={d.visible ? 'Hide drawing' : 'Show drawing'}
                  title={d.visible ? 'Hide' : 'Show'}
                  onClick={() => onUpdate(d.id, { visible: !d.visible })}
                  className="p-0.5"
                >
                  {d.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </Button>

                <Button
                  variant="icon"
                  aria-label={d.locked ? 'Unlock drawing' : 'Lock drawing'}
                  title={d.locked ? 'Unlock' : 'Lock'}
                  onClick={() => onUpdate(d.id, { locked: !d.locked })}
                  className={`p-0.5 ${d.locked ? 'text-[#ff9800]' : ''}`}
                >
                  {d.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </Button>

                <Button
                  variant="icon"
                  aria-label="Delete drawing"
                  title={d.locked ? 'Unlock before deleting' : 'Delete'}
                  disabled={d.locked}
                  onClick={() => onDelete(d.id)}
                  className={`p-0.5 ${d.locked ? 'text-[#4b5263]' : 'text-[#ef5350]'}`}
                >
                  <Trash2 size={13} />
                </Button>
              </div>
            );
          })
        )}
      </div>
    </Panel>
  );
}
