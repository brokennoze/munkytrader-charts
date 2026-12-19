import React from 'react';
import { DRAWING_TOOL_DEFINITIONS } from '../../stubs/drawings';
import { Dialog, ShortcutRow } from '../ui';

export interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const CHART_NAVIGATION_SHORTCUTS = [
  { label: 'Pan Chart Left / Right', shortcut: 'Drag / ← →' },
  { label: 'Zoom In / Out', shortcut: 'Scroll / + -' },
  { label: 'Reset Chart View', shortcut: 'Alt+R' },
];

const GENERAL_SHORTCUTS = [
  { label: 'Toggle Keyboard Shortcuts', shortcut: '?' },
  { label: 'Close Modal / Cancel Drawing', shortcut: 'Esc' },
];

export const ShortcutsDialog: React.FC<ShortcutsDialogProps> = ({ open, onClose }) => (
  <Dialog open={open} onClose={onClose} title="Keyboard Shortcuts" ariaLabel="Keyboard Shortcuts">
    <div className="grid gap-5">
      <section>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#787b86]">
          Drawing Tools
        </h3>
        <div className="grid gap-1.5">
          {DRAWING_TOOL_DEFINITIONS.filter((t) => Boolean(t.shortcut)).map((tool) => (
            <ShortcutRow key={tool.id} label={tool.label} shortcut={tool.shortcut!} />
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#787b86]">
          Chart Navigation
        </h3>
        <div className="grid gap-1.5">
          {CHART_NAVIGATION_SHORTCUTS.map((item) => (
            <ShortcutRow key={item.label} label={item.label} shortcut={item.shortcut} />
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#787b86]">
          General
        </h3>
        <div className="grid gap-1.5">
          {GENERAL_SHORTCUTS.map((item) => (
            <ShortcutRow key={item.label} label={item.label} shortcut={item.shortcut} />
          ))}
        </div>
      </section>
    </div>
  </Dialog>
);
