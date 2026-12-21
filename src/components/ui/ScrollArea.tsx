import React from 'react';

export interface ScrollAreaProps extends React.HTMLAttributes<HTMLDivElement> {
  axis?: 'y' | 'x' | 'both';
}

const AXIS_CLASS = {
  y: 'overflow-y-auto overflow-x-hidden',
  x: 'overflow-x-auto overflow-y-hidden',
  both: 'overflow-auto',
} as const;

/** Reusable scroll container with a thin dark scrollbar that appears on hover. */
export const ScrollArea = React.forwardRef<HTMLDivElement, ScrollAreaProps>(
  ({ axis = 'y', className = '', ...rest }, ref) => (
    <div
      ref={ref}
      className={`app-scrollbar ${AXIS_CLASS[axis]} ${className}`}
      {...rest}
    />
  ),
);

ScrollArea.displayName = 'ScrollArea';
