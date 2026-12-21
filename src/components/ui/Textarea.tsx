import React from 'react';
import { cn } from './cn';
import { textareaBaseClass, textareaFullWidthClass } from './Textarea.tailwind';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  fullWidth?: boolean;
}

/** Reusable themed textarea. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ fullWidth = false, className, ...rest }, ref) => (
    <textarea
      ref={ref}
      className={cn(textareaBaseClass, fullWidth && textareaFullWidthClass, className)}
      {...rest}
    />
  ),
);

Textarea.displayName = 'Textarea';
