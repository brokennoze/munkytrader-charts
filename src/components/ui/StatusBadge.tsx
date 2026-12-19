import React from 'react';

export interface StatusDotProps {
  color: string;
  boxShadow?: string;
  size?: number;
  title?: string;
}

export const StatusDot: React.FC<StatusDotProps> = React.memo(
  ({ color, boxShadow, size = 6, title }) => (
    <span
      title={title}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: color,
        boxShadow,
        display: 'inline-block',
        flexShrink: 0,
      }}
    />
  ),
);

StatusDot.displayName = 'StatusDot';

export interface StatusBadgeProps {
  children: React.ReactNode;
  color?: string;
  background?: string;
  borderColor?: string;
  title?: string;
  style?: React.CSSProperties;
}

export const StatusBadge: React.FC<StatusBadgeProps> = React.memo(
  ({
    children,
    color = '#d1d4dc',
    background = '#1e222d',
    borderColor = '#2a2e39',
    title,
    style,
  }) => (
    <span
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 6px',
        borderRadius: 999,
        background,
        border: `1px solid ${borderColor}`,
        fontSize: 10,
        fontWeight: 600,
        color,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  ),
);

StatusBadge.displayName = 'StatusBadge';
