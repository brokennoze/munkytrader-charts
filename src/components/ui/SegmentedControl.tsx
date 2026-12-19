import React from 'react';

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
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-0.5 rounded border border-[#2a2e39] bg-[#1e222d] p-0.5 ${fullWidth ? 'w-full' : ''} ${className}`}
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
            className={`cursor-pointer whitespace-nowrap rounded px-2 py-0.5 text-[10px] transition-colors ${
              fullWidth ? 'flex-1' : ''
            } ${
              active
                ? 'bg-[#2a2e39] font-semibold text-[#d1d4dc]'
                : 'bg-transparent font-medium text-[#787b86] hover:text-[#d1d4dc]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
