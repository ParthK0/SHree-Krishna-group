import React from 'react';
import { AlertCircle } from 'lucide-react';

export const inputClass = 'sk-input';
export const labelClass =
  "block font-['Manrope'] text-[10px] font-bold text-[#4A554C] uppercase tracking-widest mb-1.5";

interface FormFieldProps {
  label: string;
  name: string;
  value?: string;
  onChange?: (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  error?: string;
  hint?: string;
  children?: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  name,
  value = '',
  onChange,
  placeholder,
  type = 'text',
  required,
  inputMode,
  maxLength,
  error,
  hint,
  children,
}) => (
  <div>
    <label htmlFor={name} className={labelClass}>
      {label}
      {required && <span className="text-[#0B3A66] ml-0.5">*</span>}
      {hint && (
        <span className="text-neutral-400 text-[9px] lowercase font-normal ml-1">
          {hint}
        </span>
      )}
    </label>
    {children ?? (
      <input
        id={name}
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        inputMode={inputMode}
        maxLength={maxLength}
        className={`${inputClass} ${
          error ? 'border-red-500 bg-red-50/40 focus:border-red-600 focus:ring-red-500/20' : ''
        }`}
      />
    )}
    {error && (
      <p className="mt-1 text-[11px] font-['Manrope'] font-bold text-red-600 flex items-center gap-1">
        <AlertCircle size={12} className="shrink-0" />
        <span>{error}</span>
      </p>
    )}
  </div>
);

