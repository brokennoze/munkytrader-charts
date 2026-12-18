import { Eye, EyeOff, Lock, Trash2, Unlock, X } from 'lucide-react';
import type { Drawing, DrawingPatch, DrawingStyle } from '../../domain/drawings';

export interface DrawingPropertiesPanelProps {
  drawing: Drawing;
  onUpdate: (id: string, patch: DrawingPatch) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const SWATCHES = ['#2962ff', '#26a69a', '#ef5350', '#ff9800', '#ab47bc', '#e0e3eb'] as const;
const LINE_STYLES: readonly DrawingStyle['dash'][] = ['solid', 'dashed', 'dotted'];

const inputStyle: React.CSSProperties = {
  background: '#131722',
  border: '1px solid #2a2e39',
  borderRadius: 4,
  color: '#d1d4dc',
  padding: '4px 6px',
  fontSize: 12,
  width: '100%',
};

const iconBtnStyle: React.CSSProperties = {
  background: '#2a2e39',
  border: 'none',
  color: '#d1d4dc',
  borderRadius: 4,
  padding: '5px 7px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
  fontSize: 11,
};

/** Compact floating inspector for the currently selected drawing. */
export function DrawingPropertiesPanel({
  drawing,
  onUpdate,
  onDelete,
  onClose,
}: DrawingPropertiesPanelProps) {
  const updateStyle = (patch: Partial<DrawingStyle>) => {
    onUpdate(drawing.id, { style: { ...drawing.style, ...patch } });
  };

  return (
    <div
      role="region"
      aria-label="Drawing properties"
      style={{
        position: 'absolute',
        top: 44,
        left: 12,
        zIndex: 30,
        width: 240,
        background: 'rgba(30, 34, 45, 0.96)',
        border: '1px solid #2a2e39',
        borderRadius: 8,
        padding: 10,
        color: '#d1d4dc',
        fontSize: 12,
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>
          {drawing.kind} Properties
        </span>
        <button
          type="button"
          aria-label="Close drawing properties"
          onClick={onClose}
          style={{ background: 'transparent', border: 'none', color: '#868d9d', cursor: 'pointer', padding: 2 }}
        >
          <X size={14} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <span style={{ fontSize: 11, color: '#868d9d' }}>Color</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="color"
            aria-label="Drawing color"
            value={drawing.style.color.startsWith('#') ? drawing.style.color : '#2962ff'}
            onChange={(e) => updateStyle({ color: e.target.value })}
            style={{ width: 28, height: 24, border: '1px solid #2a2e39', background: '#131722', cursor: 'pointer' }}
          />
          {SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Color ${swatch}`}
              onClick={() => updateStyle({ color: swatch })}
              style={{
                width: 18,
                height: 18,
                borderRadius: '50%',
                border: drawing.style.color === swatch ? '2px solid #ffffff' : '1px solid #363a45',
                background: swatch,
                cursor: 'pointer',
                padding: 0,
              }}
            />
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <label style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 11, color: '#868d9d' }}>Width</span>
          <select
            aria-label="Line width"
            value={drawing.style.width}
            onChange={(e) => updateStyle({ width: Number(e.target.value) })}
            style={inputStyle}
          >
            {[1, 2, 3, 4, 6].map((w) => (
              <option key={w} value={w}>
                {w}px
              </option>
            ))}
          </select>
        </label>

        <label style={{ flex: 1.3, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 11, color: '#868d9d' }}>Style</span>
          <select
            aria-label="Line style"
            value={drawing.style.dash}
            onChange={(e) => updateStyle({ dash: e.target.value as DrawingStyle['dash'] })}
            style={inputStyle}
          >
            {LINE_STYLES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ fontSize: 11, color: '#868d9d', display: 'flex', justifyContent: 'space-between' }}>
          <span>Opacity</span>
          <span>{Math.round(drawing.style.opacity * 100)}%</span>
        </span>
        <input
          type="range"
          aria-label="Drawing opacity"
          min={0.1}
          max={1}
          step={0.05}
          value={drawing.style.opacity}
          onChange={(e) => updateStyle({ opacity: Number(e.target.value) })}
        />
      </label>

      <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{ fontSize: 11, color: '#868d9d' }}>Label</span>
        <input
          type="text"
          aria-label="Drawing label"
          value={drawing.text ?? ''}
          onChange={(e) => onUpdate(drawing.id, { text: e.target.value })}
          placeholder="Optional label..."
          style={inputStyle}
        />
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingTop: 2 }}>
        <button
          type="button"
          aria-label={drawing.locked ? 'Unlock drawing' : 'Lock drawing'}
          onClick={() => onUpdate(drawing.id, { locked: !drawing.locked })}
          style={{
            ...iconBtnStyle,
            flex: 1,
            color: drawing.locked ? '#ff9800' : '#d1d4dc',
          }}
        >
          {drawing.locked ? <Lock size={13} /> : <Unlock size={13} />}
          {drawing.locked ? 'Locked' : 'Lock'}
        </button>

        <button
          type="button"
          aria-label={drawing.visible ? 'Hide drawing' : 'Show drawing'}
          onClick={() => onUpdate(drawing.id, { visible: !drawing.visible })}
          style={{ ...iconBtnStyle, flex: 1 }}
        >
          {drawing.visible ? <Eye size={13} /> : <EyeOff size={13} />}
          {drawing.visible ? 'Visible' : 'Hidden'}
        </button>

        <button
          type="button"
          aria-label="Delete drawing"
          title={drawing.locked ? 'Unlock before deleting' : 'Delete drawing'}
          disabled={drawing.locked}
          onClick={() => onDelete(drawing.id)}
          style={{
            ...iconBtnStyle,
            background: drawing.locked ? '#2a2e39' : 'rgba(239, 83, 80, 0.18)',
            color: drawing.locked ? '#5c6370' : '#ef5350',
            cursor: drawing.locked ? 'not-allowed' : 'pointer',
          }}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}
