import { Keyboard } from 'lucide-react';
import { Dialog, ShortcutRow } from '../components/ui';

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
  return (
    <Dialog
      open={open}
      onClose={onClose}
      ariaLabel="Keyboard shortcuts"
      maxWidthClass="max-w-[440px]"
      title={
        <span className="inline-flex items-center gap-2">
          <Keyboard size={16} />
          Keyboard Shortcuts
        </span>
      }
    >
      <div className="flex flex-col gap-1.5 text-[#b2b5be]">
        {SHORTCUTS.map((item) => (
          <ShortcutRow key={item.keys} label={item.description} shortcut={item.keys} />
        ))}
      </div>
    </Dialog>
  );
}
