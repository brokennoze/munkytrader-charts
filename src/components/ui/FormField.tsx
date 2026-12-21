import React from 'react';
import { cn } from './cn';
import {
  formFieldErrorClass,
  formFieldHintClass,
  formFieldWrapperClass,
  labelBaseClass,
} from './FormField.tailwind';

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {}

export const Label: React.FC<LabelProps> = ({ className, ...rest }) => (
  <label className={cn(labelBaseClass, className)} {...rest} />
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
  className,
}) => (
  <div className={cn(formFieldWrapperClass, className)}>
    {label !== undefined && <Label htmlFor={htmlFor}>{label}</Label>}
    {children}
    {error ? (
      <span className={formFieldErrorClass}>{error}</span>
    ) : hint ? (
      <span className={formFieldHintClass}>{hint}</span>
    ) : null}
  </div>
);
