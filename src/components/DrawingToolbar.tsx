import React from 'react';
import {
  MousePointer,
  TrendingUp,
  GitCommitHorizontal,
  Brush,
  Type,
  Ruler,
} from 'lucide-react';
import type { DrawingToolType } from '../stubs/drawings';

interface DrawingToolbarProps {
  activeTool: DrawingToolType;
  onSelectTool: (tool: DrawingToolType) => void;
}

const TOOLS: { id: DrawingToolType; label: string; icon: React.ReactNode }[] = [
  { id: 'cursor', label: 'Crosshair / Cursor', icon: <MousePointer size={16} /> },
  { id: 'trendline', label: 'Trend Line (Stub)', icon: <TrendingUp size={16} /> },
  { id: 'fib', label: 'Fib Retracement (Stub)', icon: <GitCommitHorizontal size={16} /> },
  { id: 'brush', label: 'Brush (Stub)', icon: <Brush size={16} /> },
  { id: 'text', label: 'Text Note (Stub)', icon: <Type size={16} /> },
  { id: 'measure', label: 'Measure (Stub)', icon: <Ruler size={16} /> },
];

export const DrawingToolbar: React.FC<DrawingToolbarProps> = ({
  activeTool,
  onSelectTool,
}) => {
  return (
    <aside className="drawing-toolbar" aria-label="Drawing Tools">
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          type="button"
          title={tool.label}
          className={`drawing-tool-btn ${activeTool === tool.id ? 'active' : ''}`}
          onClick={() => onSelectTool(tool.id)}
        >
          {tool.icon}
        </button>
      ))}
    </aside>
  );
};
