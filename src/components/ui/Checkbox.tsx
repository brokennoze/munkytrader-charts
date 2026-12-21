import React from 'react';
import { checkboxInputClass, checkboxLabelClass } from './Checkbox.tailwind';
import { cn } from './cn';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
}

/** Reusable themed checkbox with optional inline label. */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, className, ...rest }, ref) => (
    <label className={cn(checkboxLabelClass, className)}>
      <input ref={ref} type="checkbox" className={checkboxInputClass} {...rest} />
      {label !== undefined && <span>{label}</span>}
    </label>
  ),
);

Checkbox.displayName = 'Checkbox';
