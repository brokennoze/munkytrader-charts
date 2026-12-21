import React from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';
import {
  panelBaseClass,
  panelBorderedClass,
  panelHeaderActionsClass,
  panelHeaderClass,
  panelHeaderCloseButtonClass,
  panelHeaderTitleClass,
  sectionHeadingClass,
} from './Panel.tailwind';

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  bordered?: boolean;
}

/** Reusable themed surface container for sidebars, drawers, and cards. */
export const Panel: React.FC<PanelProps> = ({ bordered = true, className, ...rest }) => (
  <div className={cn(panelBaseClass, bordered && panelBorderedClass, className)} {...rest} />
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
  className,
}) => (
  <div className={cn(panelHeaderClass, className)}>
    <span className={panelHeaderTitleClass}>{title}</span>
    <div className={panelHeaderActionsClass}>
      {actions}
      {onClose && (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className={panelHeaderCloseButtonClass}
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
export const SectionHeading: React.FC<SectionHeadingProps> = ({ children, className }) => (
  <h3 className={cn(sectionHeadingClass, className)}>{children}</h3>
);
