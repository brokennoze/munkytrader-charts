import React from 'react';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
}

/** Reusable themed checkbox with optional inline label. */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, className = '', ...rest }, ref) => (
    <label className={`inline-flex cursor-pointer items-center gap-2 text-xs text-[#d1d4dc] ${className}`}>
      <input
        ref={ref}
        type="checkbox"
        className="h-3.5 w-3.5 cursor-pointer accent-[#2962ff]"
        {...rest}
      />
      {label !== undefined && <span>{label}</span>}
    </label>
  ),
);

Checkbox.displayName = 'Checkbox';
