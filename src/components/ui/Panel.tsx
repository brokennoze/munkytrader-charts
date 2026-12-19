import React from 'react';
import { X } from 'lucide-react';

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  bordered?: boolean;
}

/** Reusable themed surface container for sidebars, drawers, and cards. */
export const Panel: React.FC<PanelProps> = ({ bordered = true, className = '', ...rest }) => (
  <div
    className={`flex flex-col bg-[#1e222d] text-[#d1d4dc] ${bordered ? 'border border-[#2a2e39]' : ''} ${className}`}
    {...rest}
  />
);

export interface PanelHeaderProps {
  title: React.ReactNode;
  actions?: React.ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
}

/** Reusable header bar for panels and sidebars. */
export const PanelHeader: React.FC<PanelHeaderProps> = ({
  title,
  actions,
  onClose,
  closeLabel = 'Close panel',
  className = '',
}) => (
  <div
    className={`flex shrink-0 items-center justify-between gap-2 border-b border-[#2a2e39] bg-[#131722] px-3 py-2 text-xs font-semibold text-[#d1d4dc] ${className}`}
  >
    <span className="truncate">{title}</span>
    <div className="flex items-center gap-1">
      {actions}
      {onClose && (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="inline-flex cursor-pointer items-center justify-center rounded p-0.5 text-[#787b86] hover:bg-[#2a2e39] hover:text-[#f0f3fa]"
        >
          <X size={14} />
        </button>
      )}
    </div>
  </div>
);

export interface SectionHeadingProps {
  children: React.ReactNode;
  className?: string;
}

/** Reusable uppercase section label for dialogs and sidebars. */
export const SectionHeading: React.FC<SectionHeadingProps> = ({ children, className = '' }) => (
  <h3 className={`text-[10px] font-semibold uppercase tracking-wider text-[#787b86] ${className}`}>
    {children}
  </h3>
);
