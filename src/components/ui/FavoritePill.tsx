import React, { useEffect, useRef, useState } from 'react';
import { SectionHeading } from './Panel';

const FAVORITE_PILL_COLORS = [
  '#2962ff', '#5b9cf6', '#00bcd4', '#26a69a',
  '#4caf50', '#8bc34a', '#cddc39', '#ffeb3b',
  '#f59e0b', '#ff9800', '#ff5722', '#ef5350',
  '#e91e63', '#ab47bc', '#7e57c2', '#78909c',
] as const;

const FAVORITE_PILL_EMOJIS = [
  '🚀', '🔥', '⭐', '💎', '📈', '📉',
  '🪙', '💰', '⚡', '🎯', '🛡️', '👀',
] as const;

const DEFAULT_COLOR = '#2962ff';

function getShortBadge(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || '★';
}

export interface FavoritePillProps {
  name: string;
  color?: string;
  emoji?: string;
  active?: boolean;
  onClick: () => void;
  onColorChange: (color: string) => void;
  onEmojiChange: (emoji: string | undefined) => void;
  onRemoveFavorite: () => void;
}

/** Reusable compact colored pill with right-click 16-color + emoji picker menu. */
export const FavoritePill: React.FC<FavoritePillProps> = ({
  name,
  color = DEFAULT_COLOR,
  emoji,
  active = false,
  onClick,
  onColorChange,
  onEmojiChange,
  onRemoveFavorite,
}) => {
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuPos) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuPos(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuPos(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuPos]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  return (
    <>
      <button
        type="button"
        title={`${name} (right-click for color & emoji)`}
        aria-label={`Favorite: ${name}`}
        aria-pressed={active}
        onClick={onClick}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenuPos({ x: e.clientX, y: e.clientY });
        }}
        style={{
          backgroundColor: active ? `${color}40` : `${color}22`,
          borderColor: active ? color : `${color}66`,
          color: active ? '#f8fafc' : '#e2e8f0',
        }}
        className="inline-flex shrink-0 cursor-pointer items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide transition-colors hover:brightness-125"
      >
        {emoji ? (
          <span className="text-[11px] leading-none">{emoji}</span>
        ) : (
          getShortBadge(name)
        )}
      </button>

      {menuPos && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Favorite pill customization"
          style={{
            left: Math.max(8, Math.min(menuPos.x, vw - 168)),
            top: Math.max(8, Math.min(menuPos.y, vh - 245)),
          }}
          className="fixed z-[9999] flex flex-col gap-2 rounded-md border border-[#2a2e39] bg-[#1e222d] p-2 shadow-2xl"
        >
          <SectionHeading className="text-[9px]">Pill Color</SectionHeading>
          <div className="grid grid-cols-4 gap-1.5">
            {FAVORITE_PILL_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Color ${hex}`}
                onClick={() => {
                  onColorChange(hex);
                  setMenuPos(null);
                }}
                style={{ backgroundColor: hex }}
                className={`h-5 w-5 cursor-pointer rounded-full transition-transform hover:scale-110 ${
                  color === hex
                    ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1e222d]'
                    : 'border border-white/15'
                }`}
              />
            ))}
          </div>

          <div role="separator" className="h-px bg-[#2a2e39]" />

          <div className="flex items-center justify-between">
            <SectionHeading className="text-[9px]">Emoji</SectionHeading>
            {emoji && (
              <button
                type="button"
                onClick={() => {
                  onEmojiChange(undefined);
                  setMenuPos(null);
                }}
                className="cursor-pointer border-none bg-transparent p-0 text-[10px] text-[#787b86] hover:text-[#d1d4dc]"
              >
                Use text
              </button>
            )}
          </div>
          <div className="grid grid-cols-6 gap-1">
            {FAVORITE_PILL_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                aria-label={`Emoji ${em}`}
                onClick={() => {
                  onEmojiChange(em);
                  setMenuPos(null);
                }}
                className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded text-sm hover:bg-[#2a2e39] ${
                  emoji === em ? 'bg-[#2962ff]/25 ring-1 ring-[#5b9cf6]' : 'bg-transparent'
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div role="separator" className="h-px bg-[#2a2e39]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onRemoveFavorite();
              setMenuPos(null);
            }}
            className="cursor-pointer rounded border-none bg-transparent px-1 py-1 text-left text-[11px] text-[#9598a1] hover:bg-[#2a2e39] hover:text-[#ef5350]"
          >
            Remove from favorites
          </button>
        </div>
      )}
    </>
  );
};
