import React, { useEffect, useState } from 'react';
import {
  ChevronsLeft,
  ChevronsRight,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Magnet,
  Star,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  DRAWING_TOOL_DEFINITIONS,
  DRAWING_TOOL_GROUPS,
  getDrawingToolByShortcut,
  getDrawingToolsByGroup,
  type DrawingToolType,
} from '../stubs/drawings';
import {
  COMPACT_RAIL_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  STYLE_PRESET_STORAGE_KEY,
  STYLE_PRESETS,
  TOOL_ICONS,
  loadCompactRail,
  loadFavoriteTools,
  loadStylePreset,
  type StylePresetId,
} from './drawing-toolbar/drawingToolConfig';
import { ShortcutsDialog } from './drawing-toolbar/ShortcutsDialog';
import { ToolGroupFlyout } from './drawing-toolbar/ToolGroupFlyout';
import { ToolQuickSearch } from './drawing-toolbar/ToolQuickSearch';
import { ToolbarButton } from './ui';

interface DrawingToolbarProps {
  activeTool: DrawingToolType;
  onSelectTool: (tool: DrawingToolType) => void;
  drawingLock?: boolean;
  onToggleDrawingLock?: () => void;
  onClearDrawings?: () => void;
  magnetMode?: boolean;
  onToggleMagnetMode?: () => void;
  hideDrawings?: boolean;
  onToggleHideDrawings?: () => void;
}

const Divider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div role="separator" className={`mx-auto my-1 h-px w-6 shrink-0 bg-[#2a2e39] ${className}`} />
);

export const DrawingToolbar: React.FC<DrawingToolbarProps> = ({
  activeTool,
  onSelectTool,
  drawingLock = false,
  onToggleDrawingLock,
  onClearDrawings,
  magnetMode,
  onToggleMagnetMode,
  hideDrawings,
  onToggleHideDrawings,
}) => {
  const [localMagnet, setLocalMagnet] = useState(false);
  const [localHide, setLocalHide] = useState(false);
  const [favorites, setFavorites] = useState<DrawingToolType[]>(loadFavoriteTools);
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [stylePreset, setStylePreset] = useState<StylePresetId>(loadStylePreset);
  const [isCompactRail, setIsCompactRail] = useState<boolean>(loadCompactRail);

  useEffect(() => {
    try {
      localStorage.setItem(STYLE_PRESET_STORAGE_KEY, stylePreset);
    } catch {
      // Ignore storage errors
    }
  }, [stylePreset]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPACT_RAIL_STORAGE_KEY, String(isCompactRail));
    } catch {
      // Ignore storage errors
    }
  }, [isCompactRail]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors
    }
  }, [favorites]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
      } else if (e.key === 'Escape' && showQuickSearch) {
        e.preventDefault();
        setShowQuickSearch(false);
      } else if (e.key === 'Escape' && openGroupId) {
        e.preventDefault();
        setOpenGroupId(null);
      } else if (e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (onToggleMagnetMode) onToggleMagnetMode();
        else setLocalMagnet((prev) => !prev);
      } else {
        const tool = getDrawingToolByShortcut(e);
        if (tool) {
          e.preventDefault();
          onSelectTool(tool);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelectTool, onToggleMagnetMode, openGroupId, showQuickSearch]);

  const toggleFavorite = (toolId: DrawingToolType) => {
    setFavorites((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId],
    );
  };

  const favoriteTools = favorites
    .map((id) => DRAWING_TOOL_DEFINITIONS.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const isMagnetActive = magnetMode ?? localMagnet;
  const isHidden = hideDrawings ?? localHide;
  const activeDef = DRAWING_TOOL_DEFINITIONS.find((t) => t.id === activeTool);

  return (
    <aside
      aria-label="Drawing Tools"
      className={`drawing-toolbar transition-[width] duration-150 ${isCompactRail ? 'w-9' : 'w-11'}`}
    >
      <ToolQuickSearch
        open={showQuickSearch}
        activeTool={activeTool}
        onToggle={() => setShowQuickSearch((prev) => !prev)}
        onClose={() => setShowQuickSearch(false)}
        onSelectTool={onSelectTool}
      />

      <Divider />

      {favoriteTools.length > 0 && (
        <>
          <div
            aria-label="Favorite Drawing Tools"
            className="flex flex-col items-center gap-0.5 py-0.5"
          >
            <div className="mb-px flex items-center justify-center gap-1">
              <span title="Favorites" className="inline-flex items-center justify-center text-[#f59e0b] opacity-85">
                <Star size={10} fill="#f59e0b" />
              </span>
              <button
                type="button"
                title="Clear Favorites"
                aria-label="Clear Favorites"
                onClick={() => setFavorites([])}
                className="inline-flex h-3 w-3 cursor-pointer items-center justify-center rounded-sm border-none bg-transparent p-0 text-[11px] leading-none text-[#787b86]"
              >
                ×
              </button>
            </div>
            {favoriteTools.map((tool) => {
              const title = tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label;
              const isActive = activeTool === tool.id;
              return (
                <ToolbarButton
                  key={`fav-${tool.id}`}
                  title={`${title} — Right-click to unstar`}
                  aria-label={`Favorite: ${title}`}
                  aria-pressed={isActive}
                  active={isActive}
                  onClick={() => onSelectTool(tool.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    toggleFavorite(tool.id);
                  }}
                >
                  {TOOL_ICONS[tool.id]}
                </ToolbarButton>
              );
            })}
          </div>
          <Divider />
        </>
      )}

      {DRAWING_TOOL_GROUPS.map((group) => {
        const tools = getDrawingToolsByGroup(group.id);
        if (tools.length === 0) return null;
        return (
          <ToolGroupFlyout
            key={group.id}
            groupId={group.id}
            groupLabel={group.label}
            tools={tools}
            activeTool={activeTool}
            favorites={favorites}
            isOpen={openGroupId === group.id}
            onToggleOpen={(id) => setOpenGroupId((prev) => (prev === id ? null : id))}
            onClose={() => setOpenGroupId(null)}
            onSelectTool={onSelectTool}
            onToggleFavorite={toggleFavorite}
          />
        );
      })}

      <Divider className="mt-auto" />

      <ToolbarButton
        title={isMagnetActive ? 'Weak Magnet: ON (Snap to OHLC)' : 'Magnet Mode: OFF (Snap to OHLC)'}
        aria-label="Toggle Magnet Mode"
        aria-pressed={isMagnetActive}
        active={isMagnetActive}
        onClick={() => (onToggleMagnetMode ? onToggleMagnetMode() : setLocalMagnet((p) => !p))}
      >
        <Magnet size={15} />
      </ToolbarButton>

      {onToggleDrawingLock && (
        <ToolbarButton
          title={drawingLock ? 'Stay in Drawing Mode: ON' : 'Stay in Drawing Mode: OFF'}
          aria-label="Toggle Stay in Drawing Mode"
          aria-pressed={drawingLock}
          active={drawingLock}
          onClick={onToggleDrawingLock}
        >
          {drawingLock ? <Lock size={15} /> : <Unlock size={15} />}
        </ToolbarButton>
      )}

      <ToolbarButton
        title={isHidden ? 'Show All Drawings' : 'Hide All Drawings'}
        aria-label={isHidden ? 'Show All Drawings' : 'Hide All Drawings'}
        aria-pressed={isHidden}
        active={isHidden}
        onClick={() => (onToggleHideDrawings ? onToggleHideDrawings() : setLocalHide((p) => !p))}
      >
        {isHidden ? <EyeOff size={15} /> : <Eye size={15} />}
      </ToolbarButton>

      {onClearDrawings && (
        <ToolbarButton
          title="Remove Drawings for Symbol"
          aria-label="Remove Drawings for Symbol"
          onClick={onClearDrawings}
        >
          <Trash2 size={16} />
        </ToolbarButton>
      )}

      <Divider />

      <div
        role="group"
        aria-label="Drawing Style Presets"
        className="grid grid-cols-[repeat(2,12px)] justify-center gap-1 py-0.5"
      >
        {STYLE_PRESETS.map((preset) => {
          const isSelected = stylePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              title={`${preset.label} (${preset.color})`}
              aria-label={`Style preset: ${preset.label}`}
              aria-pressed={isSelected}
              onClick={() => setStylePreset(preset.id)}
              style={{ backgroundColor: preset.color }}
              className={`h-3 w-3 cursor-pointer rounded-sm p-0 ${
                isSelected ? 'border-2 border-[#f0f3fa]' : 'border border-white/20'
              }`}
            />
          );
        })}
      </div>

      <ToolbarButton
        title="Keyboard Shortcuts (?)"
        aria-label="Keyboard Shortcuts"
        aria-pressed={showShortcutsModal}
        active={showShortcutsModal}
        onClick={() => setShowShortcutsModal((prev) => !prev)}
      >
        <HelpCircle size={16} />
      </ToolbarButton>

      <div
        title={`Active tool: ${activeDef?.label ?? activeTool}`}
        aria-label={`Active tool: ${activeDef?.shortLabel ?? activeTool}`}
        className="mt-auto max-w-[34px] select-none overflow-hidden text-ellipsis whitespace-nowrap rounded-sm border border-[#2a2e39] bg-[#1e222d] px-1 py-0.5 text-center text-[9px] font-semibold leading-tight tracking-wide text-[#787b86]"
      >
        {activeDef?.shortLabel ?? activeTool}
      </div>

      <ToolbarButton
        title={isCompactRail ? 'Expand Drawing Rail' : 'Collapse Drawing Rail'}
        aria-label={isCompactRail ? 'Expand Drawing Rail' : 'Collapse Drawing Rail'}
        aria-pressed={isCompactRail}
        onClick={() => setIsCompactRail((prev) => !prev)}
      >
        {isCompactRail ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
      </ToolbarButton>

      <ShortcutsDialog open={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />
    </aside>
  );
};
