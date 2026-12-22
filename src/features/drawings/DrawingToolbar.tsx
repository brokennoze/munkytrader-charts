import type { ReactNode } from 'react';
import {
  ArrowUpDown,
  ArrowUpRight,
  Circle,
  GitCommitHorizontal,
  Layers,
  Lock,
  Magnet,
  MessageSquare,
  Minus,
  MousePointer2,
  MoveUpRight,
  Redo2,
  Ruler,
  SeparatorVertical,
  Square,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
} from 'lucide-react';
import { cn } from '../../components/ui';
import { DRAWING_KINDS, type DrawingKind, type MagnetMode } from '../../domain/drawings';
import type { ActiveTool } from '../../store';
import {
  drawingToolbarButtonActiveClass,
  drawingToolbarButtonBaseClass,
  drawingToolbarButtonIdleClass,
  drawingToolbarCountBadgeClass,
  drawingToolbarDangerClass,
  drawingToolbarDividerClass,
  drawingToolbarMagnetDotClass,
  drawingToolbarRailClass,
} from './DrawingToolbar.tailwind';

export interface DrawingToolbarProps {
  activeTool: ActiveTool;
  magnetMode: MagnetMode;
  stayInDrawingMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  drawingCount: number;
  objectTreeOpen: boolean;
  onSelectTool: (tool: ActiveTool) => void;
  onCycleMagnet: () => void;
  onToggleStayInDrawingMode: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearDrawings: () => void;
  onToggleObjectTree: () => void;
}

const TOOL_META: Readonly<Record<DrawingKind, { label: string; icon: ReactNode }>> = {
  trendline: { label: 'Trend Line', icon: <TrendingUp size={16} /> },
  ray: { label: 'Ray', icon: <MoveUpRight size={16} /> },
  hline: { label: 'Horizontal Line', icon: <Minus size={16} /> },
  vline: { label: 'Vertical Line', icon: <SeparatorVertical size={16} /> },
  rect: { label: 'Rectangle', icon: <Square size={16} /> },
  ellipse: { label: 'Ellipse', icon: <Circle size={16} /> },
  fib: { label: 'Fib Retracement', icon: <GitCommitHorizontal size={16} /> },
  arrow: { label: 'Arrow', icon: <ArrowUpRight size={16} /> },
  text: { label: 'Text Note', icon: <Type size={16} /> },
  callout: { label: 'Price Callout', icon: <MessageSquare size={15} /> },
  measure: { label: 'Measure', icon: <Ruler size={16} /> },
  pricerange: { label: 'Price Range', icon: <ArrowUpDown size={16} /> },
};

function toolBtnClass(active: boolean, extra?: string) {
  return cn(
    drawingToolbarButtonBaseClass,
    active ? drawingToolbarButtonActiveClass : drawingToolbarButtonIdleClass,
    extra,
  );
}

/** Vertical left drawing toolbar for cursor, all V2 drawing tools, magnet, sticky mode, and history. */
export function DrawingToolbar({
  activeTool,
  magnetMode,
  stayInDrawingMode,
  canUndo,
  canRedo,
  drawingCount,
  objectTreeOpen,
  onSelectTool,
  onCycleMagnet,
  onToggleStayInDrawingMode,
  onUndo,
  onRedo,
  onClearDrawings,
  onToggleObjectTree,
}: DrawingToolbarProps) {
  const magnetLabel =
    magnetMode === 'off'
      ? 'Magnet: Off (hold Ctrl to snap)'
      : magnetMode === 'weak'
        ? 'Magnet: Weak OHLC (hold Ctrl to bypass)'
        : 'Magnet: Strong OHLC (hold Ctrl to bypass)';

  return (
    <aside aria-label="Drawing toolbar" className={drawingToolbarRailClass}>
      <button
        type="button"
        aria-label="Cursor (Esc)"
        aria-pressed={activeTool === 'cursor'}
        title="Cursor (Esc)"
        onClick={() => onSelectTool('cursor')}
        className={toolBtnClass(activeTool === 'cursor')}
      >
        <MousePointer2 size={16} />
      </button>

      <div className={drawingToolbarDividerClass} />

      {DRAWING_KINDS.map((kind) => {
        const meta = TOOL_META[kind];
        const active = activeTool === kind;
        return (
          <button
            key={kind}
            type="button"
            aria-label={meta.label}
            aria-pressed={active}
            title={meta.label}
            onClick={() => onSelectTool(kind)}
            className={toolBtnClass(active)}
          >
            {meta.icon}
          </button>
        );
      })}

      <div className={drawingToolbarDividerClass} />

      <button
        type="button"
        aria-label={magnetLabel}
        aria-pressed={magnetMode !== 'off'}
        title={magnetLabel}
        onClick={onCycleMagnet}
        className={toolBtnClass(magnetMode !== 'off')}
      >
        <Magnet size={16} />
        {magnetMode === 'strong' && <span className={drawingToolbarMagnetDotClass} />}
      </button>

      <button
        type="button"
        aria-label={stayInDrawingMode ? 'Stay in drawing mode: On' : 'Stay in drawing mode: Off'}
        aria-pressed={stayInDrawingMode}
        title={stayInDrawingMode ? 'Stay in drawing mode: On' : 'Stay in drawing mode: Off'}
        onClick={onToggleStayInDrawingMode}
        className={toolBtnClass(stayInDrawingMode)}
      >
        <Lock size={15} />
      </button>

      <div className={drawingToolbarDividerClass} />

      <button
        type="button"
        aria-label="Undo drawing (Ctrl+Z)"
        title="Undo (Ctrl+Z)"
        disabled={!canUndo}
        onClick={onUndo}
        className={toolBtnClass(false)}
      >
        <Undo2 size={15} />
      </button>

      <button
        type="button"
        aria-label="Redo drawing (Ctrl+Y)"
        title="Redo (Ctrl+Y)"
        disabled={!canRedo}
        onClick={onRedo}
        className={toolBtnClass(false)}
      >
        <Redo2 size={15} />
      </button>

      <button
        type="button"
        aria-label="Object Tree"
        aria-pressed={objectTreeOpen}
        title={`Object Tree (${drawingCount})`}
        onClick={onToggleObjectTree}
        className={toolBtnClass(objectTreeOpen)}
      >
        <Layers size={15} />
        {drawingCount > 0 && <span className={drawingToolbarCountBadgeClass}>{drawingCount}</span>}
      </button>

      <div className="mt-auto" />

      <button
        type="button"
        aria-label="Clear symbol drawings"
        title="Clear all drawings on symbol"
        disabled={drawingCount === 0}
        onClick={onClearDrawings}
        className={toolBtnClass(false, drawingCount > 0 ? drawingToolbarDangerClass : undefined)}
      >
        <Trash2 size={15} />
      </button>
    </aside>
  );
}
