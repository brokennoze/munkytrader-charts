import React from 'react';

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {}

export const Label: React.FC<LabelProps> = ({ className = '', ...rest }) => (
  <label
    className={`text-[11px] font-medium text-[#9ca3af] ${className}`}
    {...rest}
  />
);

export interface FormFieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Reusable label + input + hint/error field wrapper. */
export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = '',
}) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    {label !== undefined && <Label htmlFor={htmlFor}>{label}</Label>}
    {children}
    {error ? (
      <span className="text-[11px] text-[#ef5350]">{error}</span>
    ) : hint ? (
      <span className="text-[11px] text-[#787b86]">{hint}</span>
    ) : null}
  </div>
);
