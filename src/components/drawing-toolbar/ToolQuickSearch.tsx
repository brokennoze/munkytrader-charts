import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { DRAWING_TOOL_DEFINITIONS, type DrawingToolType } from '../../stubs/drawings';
import { Input, ToolbarButton } from '../ui';
import { TOOL_ICONS } from './drawingToolConfig';

export interface ToolQuickSearchProps {
  open: boolean;
  activeTool: DrawingToolType;
  onToggle: () => void;
  onClose: () => void;
  onSelectTool: (tool: DrawingToolType) => void;
}

export const ToolQuickSearch: React.FC<ToolQuickSearchProps> = ({
  open,
  activeTool,
  onToggle,
  onClose,
  onSelectTool,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const handleToggle = () => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
    }
    onToggle();
  };

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open, onClose]);

  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? DRAWING_TOOL_DEFINITIONS.filter((tool) => {
        const label = tool.label.toLowerCase();
        const short = tool.shortLabel.toLowerCase();
        const group = tool.group.toLowerCase();
        const shortcut = tool.shortcut?.toLowerCase() ?? '';
        return (
          label.includes(normalized) ||
          short.includes(normalized) ||
          group.includes(normalized) ||
          shortcut.includes(normalized)
        );
      })
    : DRAWING_TOOL_DEFINITIONS;

  const activeIndex = filtered.length > 0 ? Math.min(selectedIndex, filtered.length - 1) : 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (filtered.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filtered[activeIndex];
      if (chosen) {
        onSelectTool(chosen.id);
        onClose();
      }
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex">
      <ToolbarButton
        title="Search Drawing Tools (/)"
        aria-label="Search Drawing Tools"
        aria-expanded={open}
        active={open}
        onClick={handleToggle}
      >
        <Search size={16} />
      </ToolbarButton>

      {open && (
        <div
          role="dialog"
          aria-label="Quick Search Drawing Tools"
          className="absolute left-[calc(100%+8px)] top-0 z-[1000] flex w-60 flex-col gap-1.5 rounded-md border border-[#2a2e39] bg-[#1e222d] p-1.5 shadow-2xl"
        >
          <Input
            ref={inputRef}
            fullWidth
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search tools... (/)"
            aria-label="Filter drawing tools"
          />
          <div
            role="listbox"
            aria-label="Matching drawing tools"
            className="flex max-h-60 flex-col gap-0.5 overflow-y-auto"
          >
            {filtered.length === 0 ? (
              <div className="px-1.5 py-2 text-center text-xs text-[#787b86]">
                No matching tools
              </div>
            ) : (
              filtered.map((tool, index) => {
                const isHighlighted = index === activeIndex;
                const isActive = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => {
                      onSelectTool(tool.id);
                      onClose();
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs ${
                      isHighlighted
                        ? 'bg-[#2a2e39] text-[#f0f3fa]'
                        : isActive
                          ? 'bg-[#2962ff]/15 text-[#f0f3fa]'
                          : 'text-[#d1d4dc]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {TOOL_ICONS[tool.id]}
                      <span>{tool.label}</span>
                    </span>
                    {tool.shortcut && (
                      <span className="font-mono text-[10px] text-[#787b86]">{tool.shortcut}</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
