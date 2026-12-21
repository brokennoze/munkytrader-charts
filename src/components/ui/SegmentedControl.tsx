import React from 'react';
import { cn } from './cn';
import {
  segmentedButtonActiveClass,
  segmentedButtonBaseClass,
  segmentedButtonFullWidthClass,
  segmentedButtonInactiveClass,
  segmentedContainerClass,
  segmentedContainerFullWidthClass,
} from './SegmentedControl.tailwind';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
  className?: string;
}

/** Reusable segmented toggle / pill button group. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        segmentedContainerClass,
        fullWidth && segmentedContainerFullWidthClass,
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title}
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              segmentedButtonBaseClass,
              fullWidth && segmentedButtonFullWidthClass,
              active ? segmentedButtonActiveClass : segmentedButtonInactiveClass,
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
