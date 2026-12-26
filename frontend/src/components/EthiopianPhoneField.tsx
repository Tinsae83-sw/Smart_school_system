"use client";

import { inputClass } from "@/lib/formStyles";

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: boolean;
  className?: string;
  disabled?: boolean;
}

export default function EthiopianPhoneField({ id, label, value, onChange, required = false, error = false, className = "", disabled = false }: Props) {
  const local = value.startsWith("+251") ? value.slice(4) : "";

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}{required ? " *" : ""}</label>
      <div className="mt-2 flex">
        <span className="inline-flex items-center rounded-l-2xl border border-r-0 border-slate-300 bg-slate-100 px-3 text-sm dark:border-slate-600 dark:bg-slate-700">+251</span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={local}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 9);
            onChange(digits ? `+251${digits}` : "");
          }}
          pattern="[79][0-9]{8}"
          maxLength={9}
          required={required && !disabled}
          disabled={disabled}
          aria-invalid={error || undefined}
          className={`${inputClass(error)} rounded-l-none ${className}`}
        />
      </div>
      {value && !value.startsWith("+251") && (
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
          Existing number: {value}. Leave unchanged to keep it, or enter a new number after +251.
        </p>
      )}
    </div>
  );
}
