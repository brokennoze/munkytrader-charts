import React from 'react';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  fullWidth?: boolean;
}

/** Reusable themed select dropdown. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ fullWidth = false, className = '', children, ...rest }, ref) => (
    <select
      ref={ref}
      className={`box-border cursor-pointer rounded border border-[#2a2e39] bg-[#131722] px-2 py-1.5 text-xs text-[#f0f3fa] outline-none focus:border-[#2962ff] disabled:cursor-default disabled:opacity-50 ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </select>
  ),
);

Select.displayName = 'Select';
