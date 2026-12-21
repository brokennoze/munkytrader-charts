import { Activity, Code2, Eye, EyeOff, Layers, Lock, Trash2, Unlock } from 'lucide-react';
import { Button, Panel, PanelHeader, ScrollArea, SectionHeading } from '../../components/ui';
import type { Drawing, DrawingPatch } from '../../domain/drawings';
import { formatIndicatorTitle, type IndicatorInstance } from '../../domain/indicators';
import type { IndicatorConfig } from '../../storage/schemas';

export interface ObjectTreePanelProps {
  symbol: string;
  indicators?: readonly IndicatorInstance[];
  scriptIndicators?: readonly IndicatorConfig[];
  selectedIndicatorId?: string | null;
  onSelectIndicator?: (id: string) => void;
  onToggleIndicatorVisibility?: (id: string) => void;
  onDeleteIndicator?: (id: string) => void;
  drawings: readonly Drawing[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: DrawingPatch) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

/** Outliner panel listing indicators and drawings on the active chart pane. */
export function ObjectTreePanel({
  symbol,
  indicators = [],
  scriptIndicators = [],
  selectedIndicatorId = null,
  onSelectIndicator,
  onToggleIndicatorVisibility,
  onDeleteIndicator,
  drawings,
  selectedId,
  onSelect,
  onUpdate,
  onDelete,
  onClose,
}: ObjectTreePanelProps) {
  const orderedDrawings = [...drawings].sort((a, b) => b.zIndex - a.zIndex);
  const totalIndicators = indicators.length + scriptIndicators.length;
  const isEmpty = totalIndicators === 0 && orderedDrawings.length === 0;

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

      <ScrollArea className="flex flex-1 flex-col gap-2 p-1.5">
        {isEmpty ? (
          <div className="p-4 text-center text-xs text-[#787b86]">
            No indicators or drawings on {symbol}.
          </div>
        ) : (
          <>
            {totalIndicators > 0 && (
              <section aria-label="Indicators" className="flex flex-col gap-1">
                <SectionHeading className="flex items-center justify-between px-1 py-0.5 text-[10px]">
                  <span className="inline-flex items-center gap-1">
                    <Activity size={11} />
                    Indicators
                  </span>
                  <span className="text-[#868d9d]">{totalIndicators}</span>
                </SectionHeading>

                {indicators.map((inst) => {
                  const selected = inst.id === selectedIndicatorId;
                  const title = formatIndicatorTitle(inst);
                  return (
                    <div
                      key={inst.id}
                      className={`flex items-center gap-1.5 rounded border px-1.5 py-1 ${
                        selected
                          ? 'border-[#2962ff] bg-[#2962ff]/20'
                          : 'border-[#2a2e39] bg-[#131722]'
                      } ${inst.visible ? 'opacity-100' : 'opacity-50'}`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectIndicator?.(inst.id)}
                        className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-none bg-transparent p-0 text-left text-xs text-[#e0e3eb]"
                      >
                        <span
                          style={{ background: inst.style.color }}
                          className="h-2 w-2 shrink-0 rounded-full"
                        />
                        <span className="truncate">{title}</span>
                      </button>

                      {onToggleIndicatorVisibility && (
                        <Button
                          variant="icon"
                          aria-label={inst.visible ? `Hide ${title}` : `Show ${title}`}
                          title={inst.visible ? 'Hide' : 'Show'}
                          onClick={() => onToggleIndicatorVisibility(inst.id)}
                          className="p-0.5"
                        >
                          {inst.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                        </Button>
                      )}

                      {onDeleteIndicator && (
                        <Button
                          variant="icon"
                          aria-label={`Delete ${title}`}
                          title="Remove indicator"
                          onClick={() => onDeleteIndicator(inst.id)}
                          className="p-0.5 text-[#ef5350]"
                        >
                          <Trash2 size={13} />
                        </Button>
                      )}
                    </div>
                  );
                })}

                {scriptIndicators.map((cfg) => {
                  const selected = cfg.id === selectedIndicatorId;
                  const title = cfg.scriptName || 'Custom Script';
                  return (
                    <div
                      key={cfg.id}
                      className={`flex items-center gap-1.5 rounded border px-1.5 py-1 ${
                        selected
                          ? 'border-[#2962ff] bg-[#2962ff]/20'
                          : 'border-[#2a2e39] bg-[#131722]'
                      } ${cfg.enabled ? 'opacity-100' : 'opacity-50'}`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectIndicator?.(cfg.id)}
                        className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-none bg-transparent p-0 text-left text-xs text-[#e0e3eb]"
                      >
                        <Code2 size={11} className="shrink-0 text-[#5b9cf6]" />
                        <span className="truncate">{title}</span>
                      </button>

                      {onToggleIndicatorVisibility && (
                        <Button
                          variant="icon"
                          aria-label={cfg.enabled ? `Hide ${title}` : `Show ${title}`}
                          title={cfg.enabled ? 'Hide' : 'Show'}
                          onClick={() => onToggleIndicatorVisibility(cfg.id)}
                          className="p-0.5"
                        >
                          {cfg.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                        </Button>
                      )}

                      {onDeleteIndicator && (
                        <Button
                          variant="icon"
                          aria-label={`Delete ${title}`}
                          title="Remove script indicator"
                          onClick={() => onDeleteIndicator(cfg.id)}
                          className="p-0.5 text-[#ef5350]"
                        >
                          <Trash2 size={13} />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {orderedDrawings.length > 0 && (
              <section aria-label="Drawings" className="flex flex-col gap-1">
                <SectionHeading className="flex items-center justify-between px-1 py-0.5 text-[10px]">
                  <span>Drawings</span>
                  <span className="text-[#868d9d]">{orderedDrawings.length}</span>
                </SectionHeading>

                {orderedDrawings.map((d) => {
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
                })}
              </section>
            )}
          </>
        )}
      </ScrollArea>
    </Panel>
  );
}
