import React from 'react';

export interface SparklineProps {
  points: string;
  width: number;
  height: number;
  color: string;
  strokeWidth?: number;
  ariaLabel?: string;
  style?: React.CSSProperties;
}

export const Sparkline: React.FC<SparklineProps> = React.memo(
  ({ points, width, height, color, strokeWidth = 1.5, ariaLabel, style }) => (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      style={{ flexShrink: 0, ...style }}
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  ),
);

Sparkline.displayName = 'Sparkline';
