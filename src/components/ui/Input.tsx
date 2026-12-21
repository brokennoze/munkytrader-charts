import React from 'react';
import { cn } from './cn';
import { inputBaseClass, inputFullWidthClass } from './Input.tailwind';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  fullWidth?: boolean;
}

/** Reusable themed text/search/numeric input component. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ fullWidth = false, className, ...rest }, ref) => (
    <input
      ref={ref}
      className={cn(inputBaseClass, fullWidth && inputFullWidthClass, className)}
      {...rest}
    />
  ),
);

Input.displayName = 'Input';
