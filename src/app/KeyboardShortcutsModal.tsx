import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

export interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: readonly { keys: string; description: string }[] = [
  { keys: 'Esc', description: 'Return to cursor / cancel active drawing or drag' },
  { keys: 'Delete / Backspace', description: 'Delete selected unlocked drawing' },
  { keys: 'Ctrl + Z / Cmd + Z', description: 'Undo last drawing action' },
  { keys: 'Ctrl + Y / Cmd + Shift + Z', description: 'Redo drawing action' },
  { keys: 'Hold Ctrl / Cmd', description: 'Temporarily toggle OHLC magnet snapping' },
  { keys: '?', description: 'Toggle keyboard shortcuts help' },
];

/** Dark-theme modal listing keyboard shortcuts for the V2 workspace. */
export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        background: 'rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 440,
          background: '#1e222d',
          border: '1px solid #2a2e39',
          borderRadius: 10,
          color: '#d1d4dc',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid #2a2e39',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 15 }}>
            <Keyboard size={16} />
            Keyboard Shortcuts
          </span>
          <button
            type="button"
            aria-label="Close shortcuts dialog"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#868d9d', cursor: 'pointer', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
            >
              <span style={{ color: '#b2b5be' }}>{item.description}</span>
              <kbd
                style={{
                  background: '#131722',
                  border: '1px solid #363a45',
                  borderRadius: 4,
                  padding: '2px 7px',
                  fontSize: 11,
                  fontFamily: 'monospace',
                  color: '#f0f3fa',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
