import React, { useEffect, useRef, useState } from 'react';
import {
  MousePointer,
  TrendingUp,
  TrendingDown,
  MoveUpRight,
  Minus,
  SeparatorVertical,
  Columns2,
  GitCommitHorizontal,
  Square,
  Circle,
  ArrowUpRight,
  Brush,
  Type,
  Ruler,
  Trash2,
  Lock,
  Unlock,
  Magnet,
  Eye,
  EyeOff,
  Star,
  HelpCircle,
  Search,
  X,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import {
  DRAWING_TOOL_DEFINITIONS,
  DRAWING_TOOL_GROUPS,
  getDrawingToolByShortcut,
  getDrawingToolsByGroup,
  type DrawingToolType,
} from '../stubs/drawings';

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

const TOOL_ICONS: Record<DrawingToolType, React.ReactNode> = {
  cursor: <MousePointer size={16} />,
  trendline: <TrendingUp size={16} />,
  ray: <MoveUpRight size={16} />,
  hline: <Minus size={16} />,
  vline: <SeparatorVertical size={16} />,
  channel: <Columns2 size={16} />,
  fib: <GitCommitHorizontal size={16} />,
  rect: <Square size={16} />,
  circle: <Circle size={16} />,
  arrow: <ArrowUpRight size={16} />,
  brush: <Brush size={16} />,
  text: <Type size={16} />,
  measure: <Ruler size={16} />,
  longpos: <TrendingUp size={16} color="#26a69a" />,
  shortpos: <TrendingDown size={16} color="#ef5350" />,
};

const dividerStyle: React.CSSProperties = {
  width: 24,
  height: 1,
  background: '#2a2e39',
  margin: '4px auto',
  flexShrink: 0,
};

const FAVORITES_STORAGE_KEY = 'chartview_favorite_tools_v1';
const STYLE_PRESET_STORAGE_KEY = 'chartview_drawing_style_preset_v1';
const COMPACT_RAIL_STORAGE_KEY = 'chartview_drawing_rail_compact_v1';

const STYLE_PRESETS = [
  { id: 'bullish', label: 'Bullish', color: '#26a69a' },
  { id: 'bearish', label: 'Bearish', color: '#ef5350' },
  { id: 'gold', label: 'Gold', color: '#f59e0b' },
  { id: 'accent', label: 'Accent', color: '#2962ff' },
] as const;

type StylePresetId = (typeof STYLE_PRESETS)[number]['id'];

function loadCompactRail(): boolean {
  try {
    return localStorage.getItem(COMPACT_RAIL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadStylePreset(): StylePresetId {
  try {
    const raw = localStorage.getItem(STYLE_PRESET_STORAGE_KEY);
    if (raw && STYLE_PRESETS.some((p) => p.id === raw)) {
      return raw as StylePresetId;
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return 'accent';
}

function loadFavoriteTools(): DrawingToolType[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(DRAWING_TOOL_DEFINITIONS.map((t) => t.id));
    return parsed.filter(
      (id): id is DrawingToolType => typeof id === 'string' && validIds.has(id as DrawingToolType)
    );
  } catch {
    return [];
  }
}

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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [stylePreset, setStylePreset] = useState<StylePresetId>(loadStylePreset);
  const [isCompactRail, setIsCompactRail] = useState<boolean>(loadCompactRail);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const quickSearchRef = useRef<HTMLDivElement | null>(null);
  const openGroupRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STYLE_PRESET_STORAGE_KEY, stylePreset);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [stylePreset]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPACT_RAIL_STORAGE_KEY, String(isCompactRail));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [isCompactRail]);

  useEffect(() => {
    if (showQuickSearch) {
      searchInputRef.current?.focus();
    }
  }, [showQuickSearch]);

  useEffect(() => {
    if (!showQuickSearch) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (quickSearchRef.current && !quickSearchRef.current.contains(e.target as Node)) {
        setShowQuickSearch(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showQuickSearch]);

  useEffect(() => {
    if (!openGroupId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (openGroupRef.current && !openGroupRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openGroupId]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota / privacy mode errors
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
        setSearchQuery('');
        setSelectedIndex(0);
        setShowQuickSearch((prev) => !prev);
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }
      if (e.key === 'Escape' && showQuickSearch) {
        e.preventDefault();
        setShowQuickSearch(false);
        return;
      }
      if (e.key === 'Escape' && openGroupId) {
        e.preventDefault();
        setOpenGroupId(null);
        return;
      }
      if (e.key === 'Escape' && showShortcutsModal) {
        e.preventDefault();
        setShowShortcutsModal(false);
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (onToggleMagnetMode) {
          onToggleMagnetMode();
        } else {
          setLocalMagnet((prev) => !prev);
        }
        return;
      }
      const tool = getDrawingToolByShortcut(e);
      if (tool) {
        e.preventDefault();
        onSelectTool(tool);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelectTool, onToggleMagnetMode, openGroupId, showQuickSearch, showShortcutsModal]);

  const toggleFavorite = (toolId: DrawingToolType) => {
    setFavorites((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId]
    );
  };

  const favoriteTools = favorites
    .map((id) => DRAWING_TOOL_DEFINITIONS.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const isMagnetActive = magnetMode ?? localMagnet;
  const isHidden = hideDrawings ?? localHide;

  const handleToggleMagnet = () => {
    if (onToggleMagnetMode) {
      onToggleMagnetMode();
    } else {
      setLocalMagnet((prev) => !prev);
    }
  };

  const handleToggleHide = () => {
    if (onToggleHideDrawings) {
      onToggleHideDrawings();
    } else {
      setLocalHide((prev) => !prev);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTools = normalizedQuery
    ? DRAWING_TOOL_DEFINITIONS.filter((tool) => {
        const labelMatch = tool.label.toLowerCase().includes(normalizedQuery);
        const shortMatch = tool.shortLabel.toLowerCase().includes(normalizedQuery);
        const groupMatch = tool.group.toLowerCase().includes(normalizedQuery);
        const shortcutMatch = tool.shortcut?.toLowerCase().includes(normalizedQuery) ?? false;
        return labelMatch || shortMatch || groupMatch || shortcutMatch;
      })
    : DRAWING_TOOL_DEFINITIONS;

  const activeSearchIndex =
    filteredTools.length > 0 ? Math.min(selectedIndex, filteredTools.length - 1) : 0;

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setShowQuickSearch(false);
      return;
    }
    if (filteredTools.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filteredTools.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredTools.length) % filteredTools.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredTools[activeSearchIndex];
      if (chosen) {
        onSelectTool(chosen.id);
        setShowQuickSearch(false);
      }
    }
  };

  return (
    <aside
      className="drawing-toolbar"
      aria-label="Drawing Tools"
      style={{
        width: isCompactRail ? 36 : 44,
        transition: 'width 0.15s ease',
      }}
    >
      <div ref={quickSearchRef} style={{ position: 'relative', display: 'inline-flex' }}>
        <button
          type="button"
          title="Search Drawing Tools (/)"
          aria-label="Search Drawing Tools"
          aria-expanded={showQuickSearch}
          className={`drawing-tool-btn ${showQuickSearch ? 'active' : ''}`}
          onClick={() => {
            setSearchQuery('');
            setSelectedIndex(0);
            setShowQuickSearch((prev) => !prev);
          }}
        >
          <Search size={16} />
        </button>

        {showQuickSearch && (
          <div
            role="dialog"
            aria-label="Quick Search Drawing Tools"
            style={{
              position: 'absolute',
              left: 'calc(100% + 8px)',
              top: 0,
              zIndex: 1000,
              width: 240,
              backgroundColor: '#1e222d',
              border: '1px solid #2a2e39',
              borderRadius: 6,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
              padding: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search tools... (/)"
              aria-label="Filter drawing tools"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                backgroundColor: '#131722',
                border: '1px solid #2a2e39',
                borderRadius: 4,
                color: '#f0f3fa',
                fontSize: 12,
                padding: '6px 8px',
                outline: 'none',
              }}
            />
            <div
              role="listbox"
              aria-label="Matching drawing tools"
              style={{
                maxHeight: 240,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              {filteredTools.length === 0 ? (
                <div
                  style={{
                    padding: '8px 6px',
                    fontSize: 12,
                    color: '#787b86',
                    textAlign: 'center',
                  }}
                >
                  No matching tools
                </div>
              ) : (
                filteredTools.map((tool, index) => {
                  const isHighlighted = index === activeSearchIndex;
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
                        setShowQuickSearch(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        width: '100%',
                        padding: '6px 8px',
                        border: 'none',
                        borderRadius: 4,
                        backgroundColor: isHighlighted
                          ? '#2a2e39'
                          : isActive
                            ? 'rgba(41, 98, 255, 0.15)'
                            : 'transparent',
                        color: isHighlighted || isActive ? '#f0f3fa' : '#d1d4dc',
                        cursor: 'pointer',
                        fontSize: 12,
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        {TOOL_ICONS[tool.id]}
                        <span>{tool.label}</span>
                      </span>
                      {tool.shortcut && (
                        <span
                          style={{
                            fontSize: 10,
                            color: '#787b86',
                            fontFamily: 'monospace',
                          }}
                        >
                          {tool.shortcut}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
      <div style={dividerStyle} role="separator" />
      {favoriteTools.length > 0 && (
        <>
          <div
            aria-label="Favorite Drawing Tools"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
              padding: '2px 0',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                marginBottom: 1,
              }}
            >
              <span
                title="Favorites"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#f59e0b',
                  opacity: 0.85,
                }}
              >
                <Star size={10} fill="#f59e0b" />
              </span>
              <button
                type="button"
                title="Clear Favorites"
                aria-label="Clear Favorites"
                onClick={() => setFavorites([])}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 12,
                  height: 12,
                  padding: 0,
                  border: 'none',
                  borderRadius: 3,
                  background: 'transparent',
                  color: '#787b86',
                  fontSize: 11,
                  lineHeight: 1,
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
            </div>
            {favoriteTools.map((tool) => {
              const title = tool.shortcut
                ? `${tool.label} (${tool.shortcut})`
                : tool.label;
              const isActive = activeTool === tool.id;
              return (
                <button
                  key={`fav-${tool.id}`}
                  type="button"
                  title={`${title} — Right-click to unstar`}
                  aria-label={`Favorite: ${title}`}
                  aria-pressed={isActive}
                  className={`drawing-tool-btn ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectTool(tool.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    toggleFavorite(tool.id);
                  }}
                >
                  {TOOL_ICONS[tool.id]}
                </button>
              );
            })}
          </div>
          <div style={dividerStyle} role="separator" />
        </>
      )}

      {DRAWING_TOOL_GROUPS.map((group) => {
        const tools = getDrawingToolsByGroup(group.id);
        if (tools.length === 0) return null;

        const primaryTool = tools.find((t) => t.id === activeTool) ?? tools[0];
        const isGroupActive = tools.some((t) => t.id === activeTool);
        const isFlyoutOpen = openGroupId === group.id;
        const hasMultiple = tools.length > 1;
        const primaryTitle = primaryTool.shortcut
          ? `${primaryTool.label} (${primaryTool.shortcut})`
          : primaryTool.label;

        return (
          <div
            key={group.id}
            ref={isFlyoutOpen ? openGroupRef : null}
            style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
          >
            <button
              type="button"
              title={primaryTitle}
              aria-label={primaryTitle}
              aria-pressed={isGroupActive}
              className={`drawing-tool-btn ${isGroupActive ? 'active' : ''}`}
              onClick={() => {
                onSelectTool(primaryTool.id);
                setOpenGroupId(null);
              }}
            >
              {TOOL_ICONS[primaryTool.id]}
            </button>

            {hasMultiple && (
              <button
                type="button"
                title={`${group.label} tools`}
                aria-label={`Open ${group.label} tools`}
                aria-expanded={isFlyoutOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenGroupId((prev) => (prev === group.id ? null : group.id));
                }}
                style={{
                  position: 'absolute',
                  right: 1,
                  bottom: 1,
                  width: 10,
                  height: 10,
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  color: isFlyoutOpen || isGroupActive ? '#f0f3fa' : '#787b86',
                  fontSize: 8,
                  lineHeight: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                ▸
              </button>
            )}

            {hasMultiple && isFlyoutOpen && (
              <div
                role="menu"
                aria-label={`${group.label} tools`}
                style={{
                  position: 'absolute',
                  left: 48,
                  top: 0,
                  zIndex: 1000,
                  minWidth: 210,
                  backgroundColor: '#1e222d',
                  border: '1px solid #2a2e39',
                  borderRadius: 6,
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
                  padding: 6,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#787b86',
                    padding: '4px 8px 6px',
                  }}
                >
                  {group.label}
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
                        setOpenGroupId(null);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 4,
                        backgroundColor: isActive ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
                        color: isActive ? '#f0f3fa' : '#d1d4dc',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        {TOOL_ICONS[tool.id]}
                        <span>{tool.label}</span>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        {tool.shortcut && (
                          <span
                            style={{
                              fontSize: 10,
                              color: '#787b86',
                              fontFamily: 'monospace',
                            }}
                          >
                            {tool.shortcut}
                          </span>
                        )}
                        <button
                          type="button"
                          title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                          aria-label={isFav ? `Unstar ${tool.label}` : `Star ${tool.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(tool.id);
                          }}
                          style={{
                            padding: 2,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            color: isFav ? '#f59e0b' : '#787b86',
                          }}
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
      })}

      <div style={{ ...dividerStyle, marginTop: 'auto' }} role="separator" />

      <button
        type="button"
        title={isMagnetActive ? 'Weak Magnet: ON (Snap to OHLC)' : 'Magnet Mode: OFF (Snap to OHLC)'}
        aria-label="Toggle Magnet Mode"
        aria-pressed={isMagnetActive}
        className={`drawing-tool-btn ${isMagnetActive ? 'active' : ''}`}
        onClick={handleToggleMagnet}
      >
        <Magnet size={15} />
      </button>

      {onToggleDrawingLock && (
        <button
          type="button"
          title={drawingLock ? 'Stay in Drawing Mode: ON' : 'Stay in Drawing Mode: OFF'}
          aria-label="Toggle Stay in Drawing Mode"
          aria-pressed={drawingLock}
          className={`drawing-tool-btn ${drawingLock ? 'active' : ''}`}
          onClick={onToggleDrawingLock}
        >
          {drawingLock ? <Lock size={15} /> : <Unlock size={15} />}
        </button>
      )}

      <button
        type="button"
        title={isHidden ? 'Show All Drawings' : 'Hide All Drawings'}
        aria-label={isHidden ? 'Show All Drawings' : 'Hide All Drawings'}
        aria-pressed={isHidden}
        className={`drawing-tool-btn ${isHidden ? 'active' : ''}`}
        onClick={handleToggleHide}
      >
        {isHidden ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>

      {onClearDrawings && (
        <button
          type="button"
          title="Remove Drawings for Symbol"
          aria-label="Remove Drawings for Symbol"
          className="drawing-tool-btn"
          onClick={onClearDrawings}
        >
          <Trash2 size={16} />
        </button>
      )}

      <div style={dividerStyle} role="separator" />
      <div
        role="group"
        aria-label="Drawing Style Presets"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 12px)',
          gap: 4,
          padding: '2px 0',
          justifyContent: 'center',
        }}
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
              style={{
                width: 12,
                height: 12,
                padding: 0,
                borderRadius: 3,
                backgroundColor: preset.color,
                border: isSelected ? '2px solid #f0f3fa' : '1px solid rgba(255, 255, 255, 0.2)',
                cursor: 'pointer',
              }}
            />
          );
        })}
      </div>

      <button
        type="button"
        title="Keyboard Shortcuts (?)"
        aria-label="Keyboard Shortcuts"
        aria-pressed={showShortcutsModal}
        className={`drawing-tool-btn ${showShortcutsModal ? 'active' : ''}`}
        onClick={() => setShowShortcutsModal((prev) => !prev)}
      >
        <HelpCircle size={16} />
      </button>

      <div
        title={`Active tool: ${DRAWING_TOOL_DEFINITIONS.find((t) => t.id === activeTool)?.label ?? activeTool}`}
        aria-label={`Active tool: ${DRAWING_TOOL_DEFINITIONS.find((t) => t.id === activeTool)?.shortLabel ?? activeTool}`}
        style={{
          marginTop: 'auto',
          padding: '2px 4px',
          borderRadius: 3,
          backgroundColor: '#1e222d',
          border: '1px solid #2a2e39',
          color: '#787b86',
          fontSize: 9,
          fontWeight: 600,
          letterSpacing: '0.03em',
          lineHeight: 1.2,
          textAlign: 'center',
          maxWidth: 34,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          userSelect: 'none',
        }}
      >
        {DRAWING_TOOL_DEFINITIONS.find((t) => t.id === activeTool)?.shortLabel ?? activeTool}
      </div>

      <button
        type="button"
        title={isCompactRail ? 'Expand Drawing Rail' : 'Collapse Drawing Rail'}
        aria-label={isCompactRail ? 'Expand Drawing Rail' : 'Collapse Drawing Rail'}
        aria-pressed={isCompactRail}
        className="drawing-tool-btn"
        onClick={() => setIsCompactRail((prev) => !prev)}
      >
        {isCompactRail ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
      </button>

      {showShortcutsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          onClick={() => setShowShortcutsModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#1e222d',
              border: '1px solid #2a2e39',
              borderRadius: 8,
              width: 'min(92vw, 640px)',
              maxHeight: '82vh',
              display: 'flex',
              flexDirection: 'column',
              color: '#d1d4dc',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.5)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 22px',
                borderBottom: '1px solid #2a2e39',
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 600, color: '#f0f3fa' }}>
                Keyboard Shortcuts
              </span>
              <button
                type="button"
                aria-label="Close Keyboard Shortcuts"
                onClick={() => setShowShortcutsModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#787b86',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: '20px 22px', display: 'grid', gap: 20 }}>
              <section>
                <h3
                  style={{
                    margin: '0 0 10px',
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#787b86',
                  }}
                >
                  Drawing Tools
                </h3>
                <div style={{ display: 'grid', gap: 6 }}>
                  {DRAWING_TOOL_DEFINITIONS.filter((t) => Boolean(t.shortcut)).map((tool) => (
                    <div
                      key={tool.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        padding: '4px 0',
                      }}
                    >
                      <span>{tool.label}</span>
                      <kbd
                        style={{
                          backgroundColor: '#131722',
                          border: '1px solid #2a2e39',
                          borderRadius: 4,
                          padding: '2px 7px',
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: '#d1d4dc',
                        }}
                      >
                        {tool.shortcut}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3
                  style={{
                    margin: '0 0 10px',
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#787b86',
                  }}
                >
                  Chart Navigation
                </h3>
                <div style={{ display: 'grid', gap: 6 }}>
                  {[
                    { label: 'Pan Chart Left / Right', shortcut: 'Drag / ← →' },
                    { label: 'Zoom In / Out', shortcut: 'Scroll / + -' },
                    { label: 'Reset Chart View', shortcut: 'Alt+R' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        padding: '4px 0',
                      }}
                    >
                      <span>{item.label}</span>
                      <kbd
                        style={{
                          backgroundColor: '#131722',
                          border: '1px solid #2a2e39',
                          borderRadius: 4,
                          padding: '2px 7px',
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: '#d1d4dc',
                        }}
                      >
                        {item.shortcut}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3
                  style={{
                    margin: '0 0 10px',
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#787b86',
                  }}
                >
                  General
                </h3>
                <div style={{ display: 'grid', gap: 6 }}>
                  {[
                    { label: 'Toggle Keyboard Shortcuts', shortcut: '?' },
                    { label: 'Close Modal / Cancel Drawing', shortcut: 'Esc' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        padding: '4px 0',
                      }}
                    >
                      <span>{item.label}</span>
                      <kbd
                        style={{
                          backgroundColor: '#131722',
                          border: '1px solid #2a2e39',
                          borderRadius: 4,
                          padding: '2px 7px',
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: '#d1d4dc',
                        }}
                      >
                        {item.shortcut}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
