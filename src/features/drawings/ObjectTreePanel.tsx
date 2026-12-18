import { Eye, EyeOff, Layers, Lock, Trash2, Unlock, X } from 'lucide-react';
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

const iconBtnStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#868d9d',
  cursor: 'pointer',
  padding: 3,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 3,
};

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
    <aside
      aria-label="Object tree"
      style={{
        width: 240,
        background: '#1e222d',
        borderRight: '1px solid #2a2e39',
        display: 'flex',
        flexDirection: 'column',
        color: '#d1d4dc',
        fontSize: 12,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          padding: '9px 10px',
          borderBottom: '1px solid #2a2e39',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontWeight: 600,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Layers size={14} />
          Objects · {symbol}
        </span>
        <button
          type="button"
          aria-label="Close object tree"
          onClick={onClose}
          style={iconBtnStyle}
        >
          <X size={14} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {ordered.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', color: '#787b86', fontSize: 12 }}>
            No drawings on {symbol}.
          </div>
        ) : (
          ordered.map((d) => {
            const selected = d.id === selectedId;
            const title = d.text?.trim() ? `${d.kind} — ${d.text.trim()}` : d.kind;
            return (
              <div
                key={d.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 7px',
                  borderRadius: 5,
                  background: selected ? 'rgba(41, 98, 255, 0.2)' : '#131722',
                  border: selected ? '1px solid #2962ff' : '1px solid #2a2e39',
                  opacity: d.visible ? 1 : 0.5,
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(d.id)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    background: 'transparent',
                    border: 'none',
                    color: '#e0e3eb',
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: 0,
                    fontSize: 12,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: d.style.color,
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      textTransform: 'capitalize',
                    }}
                  >
                    {title}
                  </span>
                </button>

                <button
                  type="button"
                  aria-label={d.visible ? 'Hide drawing' : 'Show drawing'}
                  title={d.visible ? 'Hide' : 'Show'}
                  onClick={() => onUpdate(d.id, { visible: !d.visible })}
                  style={iconBtnStyle}
                >
                  {d.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>

                <button
                  type="button"
                  aria-label={d.locked ? 'Unlock drawing' : 'Lock drawing'}
                  title={d.locked ? 'Unlock' : 'Lock'}
                  onClick={() => onUpdate(d.id, { locked: !d.locked })}
                  style={{ ...iconBtnStyle, color: d.locked ? '#ff9800' : '#868d9d' }}
                >
                  {d.locked ? <Lock size={13} /> : <Unlock size={13} />}
                </button>

                <button
                  type="button"
                  aria-label="Delete drawing"
                  title={d.locked ? 'Unlock before deleting' : 'Delete'}
                  disabled={d.locked}
                  onClick={() => onDelete(d.id)}
                  style={{
                    ...iconBtnStyle,
                    color: d.locked ? '#4b5263' : '#ef5350',
                    cursor: d.locked ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
