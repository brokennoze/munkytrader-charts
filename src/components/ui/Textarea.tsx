import React from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  fullWidth?: boolean;
}

/** Reusable themed textarea. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ fullWidth = false, className = '', ...rest }, ref) => (
    <textarea
      ref={ref}
      className={`box-border rounded border border-[#2a2e39] bg-[#131722] px-2 py-1.5 text-xs text-[#f0f3fa] placeholder-[#787b86] outline-none focus:border-[#2962ff] disabled:cursor-default disabled:opacity-50 ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    />
  ),
);

Textarea.displayName = 'Textarea';
