import React, { useEffect } from 'react';
import { X } from 'lucide-react';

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
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative flex max-h-[82vh] w-[92vw] flex-col rounded-lg border border-[#2a2e39] bg-[#1e222d] text-[#d1d4dc] shadow-2xl ${maxWidthClass}`}
      >
        {title !== undefined ? (
          <div className="flex items-center justify-between border-b border-[#2a2e39] px-5 py-4">
            <span className="text-[15px] font-semibold text-[#f0f3fa]">{title}</span>
            <button
              type="button"
              aria-label={typeof title === 'string' ? `Close ${title}` : 'Close dialog'}
              onClick={onClose}
              className="flex cursor-pointer items-center justify-center rounded p-1 text-[#787b86] hover:bg-[#2a2e39] hover:text-[#f0f3fa]"
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="absolute right-2.5 top-2.5 z-10 flex cursor-pointer items-center justify-center rounded p-1 text-[#787b86] hover:bg-[#2a2e39] hover:text-[#f0f3fa]"
          >
            <X size={15} />
          </button>
        )}
        <div className="overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
};
