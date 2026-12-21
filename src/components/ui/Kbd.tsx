import React from 'react';
import { cn } from './cn';
import { kbdBaseClass, shortcutRowClass } from './Kbd.tailwind';

export interface KbdProps {
  children: React.ReactNode;
  className?: string;
}

/** Reusable keyboard shortcut keycap badge. */
export const Kbd: React.FC<KbdProps> = ({ children, className }) => (
  <kbd className={cn(kbdBaseClass, className)}>{children}</kbd>
);

export interface ShortcutRowProps {
  label: string;
  shortcut: string;
}

/** Label + keycap row for keyboard shortcut legends. */
export const ShortcutRow: React.FC<ShortcutRowProps> = ({ label, shortcut }) => (
  <div className={shortcutRowClass}>
    <span>{label}</span>
    <Kbd>{shortcut}</Kbd>
  </div>
);
