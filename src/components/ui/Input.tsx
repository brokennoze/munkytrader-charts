import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  fullWidth?: boolean;
}

/** Reusable themed text/search input component. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ fullWidth = false, className = '', ...rest }, ref) => (
    <input
      ref={ref}
      className={`box-border rounded border border-[#2a2e39] bg-[#131722] px-2 py-1.5 text-xs text-[#f0f3fa] placeholder-[#787b86] outline-none focus:border-[#2962ff] ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    />
  ),
);

Input.displayName = 'Input';
