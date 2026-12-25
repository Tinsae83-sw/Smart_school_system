"use client";

type NameParts = {
  first_name: string;
  middle_name: string;
  last_name: string;
};

interface Props {
  value: NameParts;
  onChange: (patch: Partial<NameParts>) => void;
  errors?: Partial<Record<keyof NameParts, string>>;
  legacyFullName?: string;
  labels?: Partial<Record<keyof NameParts, string>>;
  className?: string;
  disabled?: boolean;
}

const fields: Array<{ key: keyof NameParts; label: string; autoComplete: string }> = [
  { key: "first_name", label: "First name", autoComplete: "given-name" },
  { key: "middle_name", label: "Middle name", autoComplete: "additional-name" },
  { key: "last_name", label: "Last name", autoComplete: "family-name" },
];

export default function PersonNameFields({
  value,
  onChange,
  errors = {},
  legacyFullName,
  labels = {},
  className = "",
  disabled = false,
}: Props) {
  const needsNameParts = !value.first_name || !value.middle_name || !value.last_name;

  return (
    <div className={`grid gap-3 sm:grid-cols-3 ${className}`}>
      {legacyFullName && needsNameParts && (
        <p className="sm:col-span-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Existing name reference: {legacyFullName}. Fill in all three name fields.
        </p>
      )}
      {fields.map(({ key, label, autoComplete }) => (
        <div key={key}>
          <label htmlFor={key} className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            {labels[key] || label} *
          </label>
          <input
            id={key}
            type="text"
            autoComplete={autoComplete}
            maxLength={50}
            required={!disabled}
            disabled={disabled}
            value={value[key]}
            onChange={(event) => onChange({ [key]: event.target.value })}
            aria-invalid={Boolean(errors[key])}
            className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 dark:bg-slate-700 dark:text-white ${
              errors[key]
                ? "border-red-500 focus:ring-red-500"
                : "border-slate-300 focus:ring-teal-500 dark:border-slate-600"
            }`}
          />
          {errors[key] && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors[key]}</p>}
        </div>
      ))}
    </div>
  );
}
