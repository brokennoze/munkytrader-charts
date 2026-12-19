import type { ReactNode } from 'react';
import {
  ArrowUpRight,
  GitCommitHorizontal,
  Layers,
  Lock,
  Magnet,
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
import { DRAWING_KINDS, type DrawingKind, type MagnetMode } from '../../domain/drawings';
import type { ActiveTool } from '../../store';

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
  fib: { label: 'Fib Retracement', icon: <GitCommitHorizontal size={16} /> },
  arrow: { label: 'Arrow', icon: <ArrowUpRight size={16} /> },
  text: { label: 'Text Note', icon: <Type size={16} /> },
  measure: { label: 'Measure', icon: <Ruler size={16} /> },
};

function toolButtonStyle(active: boolean, disabled = false): React.CSSProperties {
  return {
    width: 34,
    height: 34,
    borderRadius: 5,
    border: 'none',
    background: active ? 'rgba(41, 98, 255, 0.24)' : 'transparent',
    color: disabled ? '#4b5263' : active ? '#5b9cf6' : '#b2b5be',
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    flexShrink: 0,
  };
}

const dividerStyle: React.CSSProperties = {
  width: 24,
  height: 1,
  background: '#2a2e39',
  margin: '4px 0',
  flexShrink: 0,
};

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
    magnetMode === 'off' ? 'Magnet: Off' : magnetMode === 'weak' ? 'Magnet: Weak OHLC' : 'Magnet: Strong OHLC';

  return (
    <aside
      aria-label="Drawing toolbar"
      style={{
        width: 46,
        background: '#1e222d',
        borderRight: '1px solid #2a2e39',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '8px 0',
        gap: 3,
        overflowY: 'auto',
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      <button
        type="button"
        aria-label="Cursor (Esc)"
        aria-pressed={activeTool === 'cursor'}
        title="Cursor (Esc)"
        onClick={() => onSelectTool('cursor')}
        style={toolButtonStyle(activeTool === 'cursor')}
      >
        <MousePointer2 size={16} />
      </button>

      <div style={dividerStyle} />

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
            style={toolButtonStyle(active)}
          >
            {meta.icon}
          </button>
        );
      })}

      <div style={dividerStyle} />

      <button
        type="button"
        aria-label={magnetLabel}
        aria-pressed={magnetMode !== 'off'}
        title={magnetLabel}
        onClick={onCycleMagnet}
        style={toolButtonStyle(magnetMode !== 'off')}
      >
        <Magnet size={16} />
        {magnetMode === 'strong' && (
          <span
            style={{
              position: 'absolute',
              bottom: 3,
              right: 3,
              width: 5,
              height: 5,
              borderRadius: '50%',
              background: '#ff9800',
            }}
          />
        )}
      </button>

      <button
        type="button"
        aria-label={stayInDrawingMode ? 'Stay in drawing mode: On' : 'Stay in drawing mode: Off'}
        aria-pressed={stayInDrawingMode}
        title={stayInDrawingMode ? 'Stay in drawing mode: On' : 'Stay in drawing mode: Off'}
        onClick={onToggleStayInDrawingMode}
        style={toolButtonStyle(stayInDrawingMode)}
      >
        <Lock size={15} />
      </button>

      <div style={dividerStyle} />

      <button
        type="button"
        aria-label="Undo drawing (Ctrl+Z)"
        title="Undo (Ctrl+Z)"
        disabled={!canUndo}
        onClick={onUndo}
        style={toolButtonStyle(false, !canUndo)}
      >
        <Undo2 size={15} />
      </button>

      <button
        type="button"
        aria-label="Redo drawing (Ctrl+Y)"
        title="Redo (Ctrl+Y)"
        disabled={!canRedo}
        onClick={onRedo}
        style={toolButtonStyle(false, !canRedo)}
      >
        <Redo2 size={15} />
      </button>

      <button
        type="button"
        aria-label="Object Tree"
        aria-pressed={objectTreeOpen}
        title={`Object Tree (${drawingCount})`}
        onClick={onToggleObjectTree}
        style={toolButtonStyle(objectTreeOpen)}
      >
        <Layers size={15} />
        {drawingCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              fontSize: 9,
              fontWeight: 600,
              color: '#d1d4dc',
              background: '#2a2e39',
              borderRadius: 6,
              padding: '0 3px',
              lineHeight: '12px',
            }}
          >
            {drawingCount}
          </span>
        )}
      </button>

      <div style={{ marginTop: 'auto' }} />

      <button
        type="button"
        aria-label="Clear symbol drawings"
        title="Clear all drawings on symbol"
        disabled={drawingCount === 0}
        onClick={onClearDrawings}
        style={{
          ...toolButtonStyle(false, drawingCount === 0),
          color: drawingCount === 0 ? '#4b5263' : '#ef5350',
        }}
      >
        <Trash2 size={15} />
      </button>
    </aside>
  );
}
