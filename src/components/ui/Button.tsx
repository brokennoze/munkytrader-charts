import React from 'react';
import {
  buttonActiveClass,
  buttonBaseClass,
  buttonVariantClasses,
  toolbarButtonActiveClass,
  toolbarButtonBaseClass,
  type ButtonVariant,
} from './Button.tailwind';
import { cn } from './cn';

export type { ButtonVariant };

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  active?: boolean;
}

/** Reusable themed button component. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'default', active = false, className, type = 'button', ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        buttonBaseClass,
        buttonVariantClasses[variant],
        active && buttonActiveClass,
        className,
      )}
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
  ({ active = false, className, type = 'button', ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(toolbarButtonBaseClass, active && toolbarButtonActiveClass, className)}
      {...rest}
    />
  ),
);

ToolbarButton.displayName = 'ToolbarButton';
