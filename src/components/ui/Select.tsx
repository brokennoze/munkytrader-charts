import React from 'react';
import { cn } from './cn';
import { selectBaseClass, selectFullWidthClass } from './Select.tailwind';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  fullWidth?: boolean;
}

/** Reusable themed select dropdown. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ fullWidth = false, className, children, ...rest }, ref) => (
    <select
      ref={ref}
      className={cn(selectBaseClass, fullWidth && selectFullWidthClass, className)}
      {...rest}
    >
      {children}
    </select>
  ),
);

Select.displayName = 'Select';
