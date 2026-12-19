import React from 'react';

export interface KbdProps {
  children: React.ReactNode;
  className?: string;
}

/** Reusable keyboard shortcut keycap badge. */
export const Kbd: React.FC<KbdProps> = ({ children, className = '' }) => (
  <kbd
    className={`rounded border border-[#2a2e39] bg-[#131722] px-1.5 py-0.5 font-mono text-[11px] text-[#d1d4dc] ${className}`}
  >
    {children}
  </kbd>
);

export interface ShortcutRowProps {
  label: string;
  shortcut: string;
}

/** Label + keycap row for keyboard shortcut legends. */
export const ShortcutRow: React.FC<ShortcutRowProps> = ({ label, shortcut }) => (
  <div className="flex items-center justify-between py-1 text-[13px]">
    <span>{label}</span>
    <Kbd>{shortcut}</Kbd>
  </div>
);
