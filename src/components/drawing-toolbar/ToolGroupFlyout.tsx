import React, { useEffect, useRef } from 'react';
import { Star } from 'lucide-react';
import { type DrawingToolDefinition, type DrawingToolType } from '../../stubs/drawings';
import { ToolbarButton } from '../ui';
import { TOOL_ICONS } from './drawingToolConfig';

export interface ToolGroupFlyoutProps {
  groupId: string;
  groupLabel: string;
  tools: DrawingToolDefinition[];
  activeTool: DrawingToolType;
  favorites: DrawingToolType[];
  isOpen: boolean;
  onToggleOpen: (groupId: string) => void;
  onClose: () => void;
  onSelectTool: (tool: DrawingToolType) => void;
  onToggleFavorite: (tool: DrawingToolType) => void;
}

export const ToolGroupFlyout: React.FC<ToolGroupFlyoutProps> = ({
  groupId,
  groupLabel,
  tools,
  activeTool,
  favorites,
  isOpen,
  onToggleOpen,
  onClose,
  onSelectTool,
  onToggleFavorite,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  const primaryTool = tools.find((t) => t.id === activeTool) ?? tools[0];
  const isGroupActive = tools.some((t) => t.id === activeTool);
  const hasMultiple = tools.length > 1;
  const primaryTitle = primaryTool.shortcut
    ? `${primaryTool.label} (${primaryTool.shortcut})`
    : primaryTool.label;

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <ToolbarButton
        title={primaryTitle}
        aria-label={primaryTitle}
        aria-pressed={isGroupActive}
        active={isGroupActive}
        onClick={() => {
          onSelectTool(primaryTool.id);
          onClose();
        }}
      >
        {TOOL_ICONS[primaryTool.id]}
      </ToolbarButton>

      {hasMultiple && (
        <button
          type="button"
          title={`${groupLabel} tools`}
          aria-label={`Open ${groupLabel} tools`}
          aria-expanded={isOpen}
          onClick={(e) => {
            e.stopPropagation();
            onToggleOpen(groupId);
          }}
          className={`absolute bottom-[1px] right-[1px] inline-flex h-2.5 w-2.5 cursor-pointer items-center justify-center border-none bg-transparent p-0 text-[8px] leading-none ${
            isOpen || isGroupActive ? 'text-[#f0f3fa]' : 'text-[#787b86]'
          }`}
        >
          ▸
        </button>
      )}

      {hasMultiple && isOpen && (
        <div
          role="menu"
          aria-label={`${groupLabel} tools`}
          className="absolute left-12 top-0 z-[1000] flex min-w-[210px] flex-col gap-0.5 rounded-md border border-[#2a2e39] bg-[#1e222d] p-1.5 shadow-2xl"
        >
          <div className="px-2 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[#787b86]">
            {groupLabel}
          </div>
          {tools.map((tool) => {
            const isActive = activeTool === tool.id;
            const isFav = favorites.includes(tool.id);
            return (
              <div
                key={tool.id}
                role="menuitem"
                onClick={() => {
                  onSelectTool(tool.id);
                  onClose();
                }}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-xs ${
                  isActive
                    ? 'bg-[#2962ff]/20 text-[#f0f3fa]'
                    : 'text-[#d1d4dc] hover:bg-[#2a2e39]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {TOOL_ICONS[tool.id]}
                  <span>{tool.label}</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  {tool.shortcut && (
                    <span className="font-mono text-[10px] text-[#787b86]">{tool.shortcut}</span>
                  )}
                  <button
                    type="button"
                    title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    aria-label={isFav ? `Unstar ${tool.label}` : `Star ${tool.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(tool.id);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center border-none bg-transparent p-0.5 ${
                      isFav ? 'text-[#f59e0b]' : 'text-[#787b86]'
                    }`}
                  >
                    <Star size={12} fill={isFav ? '#f59e0b' : 'none'} />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
