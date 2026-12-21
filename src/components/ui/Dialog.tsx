import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';
import {
  dialogBackdropClass,
  dialogBodyClass,
  dialogCloseButtonClass,
  dialogFloatingCloseButtonClass,
  dialogHeaderClass,
  dialogSurfaceClass,
  dialogTitleClass,
} from './Dialog.tailwind';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  ariaLabel?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/** Reusable modal dialog with backdrop click and Escape-key dismissal. */
export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  title,
  ariaLabel,
  maxWidthClass = 'max-w-[640px]',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? (typeof title === 'string' ? title : undefined)}
      onClick={onClose}
      className={dialogBackdropClass}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(dialogSurfaceClass, maxWidthClass)}
      >
        {title !== undefined ? (
          <div className={dialogHeaderClass}>
            <span className={dialogTitleClass}>{title}</span>
            <button
              type="button"
              aria-label={typeof title === 'string' ? `Close ${title}` : 'Close dialog'}
              onClick={onClose}
              className={dialogCloseButtonClass}
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className={dialogFloatingCloseButtonClass}
          >
            <X size={15} />
          </button>
        )}
        <div className={dialogBodyClass}>{children}</div>
      </div>
    </div>
  );
};
