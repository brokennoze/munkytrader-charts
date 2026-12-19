import React from 'react';

export type ButtonVariant = 'default' | 'primary' | 'ghost' | 'danger' | 'icon';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  active?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: 'border border-[#2a2e39] bg-[#1e222d] text-[#d1d4dc] hover:bg-[#2a2e39]',
  primary: 'border border-[#2962ff] bg-[#2962ff] text-white hover:bg-[#1e53e5]',
  ghost: 'border border-transparent bg-transparent text-[#787b86] hover:bg-[#2a2e39] hover:text-[#f0f3fa]',
  danger: 'border border-[#ef5350]/40 bg-[#ef5350]/15 text-[#ef5350] hover:bg-[#ef5350]/25',
  icon: 'inline-flex items-center justify-center border-none bg-transparent p-1 text-[#787b86] hover:text-[#f0f3fa]',
};

/** Reusable themed button component. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'default', active = false, className = '', type = 'button', ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      className={`cursor-pointer rounded text-xs font-medium transition-colors disabled:cursor-default disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${active ? 'ring-1 ring-[#2962ff]' : ''} ${className}`}
      {...rest}
    />
  ),
);

Button.displayName = 'Button';

export interface ToolbarButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/** Compact icon button tailored for vertical/horizontal toolbars. */
export const ToolbarButton = React.forwardRef<HTMLButtonElement, ToolbarButtonProps>(
  ({ active = false, className = '', type = 'button', ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      className={`drawing-tool-btn ${active ? 'active' : ''} ${className}`}
      {...rest}
    />
  ),
);

ToolbarButton.displayName = 'ToolbarButton';
