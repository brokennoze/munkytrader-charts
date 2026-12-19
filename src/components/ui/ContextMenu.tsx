import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';

export interface ContextMenuItem<T extends string = string> {
  id: T;
  label: React.ReactNode;
  checked?: boolean;
  disabled?: boolean;
}

export interface ContextMenuProps<T extends string = string> {
  open: boolean;
  x: number;
  y: number;
  ariaLabel?: string;
  items: ReadonlyArray<ContextMenuItem<T>>;
  onSelect: (id: T) => void;
  onClose: () => void;
}

/** Reusable floating context menu positioned at cursor coordinates. */
export function ContextMenu<T extends string = string>({
  open,
  x,
  y,
  ariaLabel = 'Context menu',
  items,
  onSelect,
  onClose,
}: ContextMenuProps<T>) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedX = Math.max(8, Math.min(x, vw - 188));
  const clampedY = Math.max(8, Math.min(y, vh - items.length * 34 - 16));

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      style={{ left: clampedX, top: clampedY }}
      className="fixed z-[9999] flex min-w-[180px] flex-col gap-0.5 rounded-md border border-[#2a2e39] bg-[#1e222d] p-1 shadow-2xl"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitemradio"
          aria-checked={item.checked}
          disabled={item.disabled}
          onClick={() => {
            onSelect(item.id);
            onClose();
          }}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-xs transition-colors disabled:cursor-default disabled:opacity-40 ${
            item.checked
              ? 'bg-[#2962ff]/20 font-semibold text-[#f0f3fa]'
              : 'bg-transparent text-[#d1d4dc] hover:bg-[#2a2e39]'
          }`}
        >
          <span>{item.label}</span>
          {item.checked && <Check size={13} className="shrink-0 text-[#5b9cf6]" />}
        </button>
      ))}
    </div>
  );
}
