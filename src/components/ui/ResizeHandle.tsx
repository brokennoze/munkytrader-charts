import React, { useState } from 'react';

export interface ResizeHandleProps {
  ariaLabel: string;
  isResizing: boolean;
  onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void;
  side?: 'left' | 'right';
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  ariaLabel,
  isResizing,
  onMouseDown,
  side = 'left',
}) => {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      onMouseDown={onMouseDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'absolute',
        top: 0,
        [side]: 0,
        bottom: 0,
        width: 5,
        cursor: 'col-resize',
        zIndex: 10,
        background: isResizing
          ? 'rgba(41, 98, 255, 0.5)'
          : hovered
            ? 'rgba(41, 98, 255, 0.28)'
            : 'transparent',
        transition: 'background 0.15s ease',
      }}
    />
  );
};
