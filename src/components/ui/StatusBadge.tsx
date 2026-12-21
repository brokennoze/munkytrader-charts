import React from 'react';
import { cn } from './cn';
import { statusBadgeClass, statusDotClass } from './StatusBadge.tailwind';

export interface StatusDotProps {
  color: string;
  boxShadow?: string;
  size?: number;
  title?: string;
  className?: string;
}

export const StatusDot: React.FC<StatusDotProps> = React.memo(
  ({ color, boxShadow, size = 6, title, className }) => (
    <span
      title={title}
      className={cn(statusDotClass, className)}
      style={{ width: size, height: size, backgroundColor: color, boxShadow }}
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
  className?: string;
  style?: React.CSSProperties;
}

export const StatusBadge: React.FC<StatusBadgeProps> = React.memo(
  ({
    children,
    color = '#d1d4dc',
    background = '#1e222d',
    borderColor = '#2a2e39',
    title,
    className,
    style,
  }) => (
    <span
      title={title}
      className={cn(statusBadgeClass, className)}
      style={{ background, borderColor, color, ...style }}
    >
      {children}
    </span>
  ),
);

StatusBadge.displayName = 'StatusBadge';
