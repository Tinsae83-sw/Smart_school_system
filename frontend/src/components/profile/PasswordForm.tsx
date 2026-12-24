"use client";

import { FormEvent, useState } from "react";
import { Check, Circle, Eye, EyeOff, Loader2 } from "lucide-react";
import { profileApi } from "@/lib/api";
import { toast } from "@/components/Toast";
import { v, validateForm, type ValidationRules } from "@/lib/validation";
import { inputClass, labelClass, readError } from "@/app/registeral/components/shared";

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };
type Field = keyof typeof EMPTY;

const FORM_RULES: ValidationRules = {
  currentPassword: [v.currentPassword()],
  newPassword: [
    v.required("New password"),
    v.password("New password"),
    (value, values) => (value === values.currentPassword ? "New password must be different from the current password." : null),
  ],
  confirmPassword: [v.required("Confirm password"), v.matches("newPassword", "Passwords do not match.")],
};

// Same policy as v.password(), split up so each rule can be ticked off while typing.
const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: "At least 8 characters", test: (value) => value.length >= 8 },
  { label: "An uppercase letter", test: (value) => /[A-Z]/.test(value) },
  { label: "A lowercase letter", test: (value) => /[a-z]/.test(value) },
  { label: "A number", test: (value) => /[0-9]/.test(value) },
  { label: "A special character (!@#$%^&*)", test: (value) => /[!@#$%^&*]/.test(value) },
];

const FIELDS: { name: Field; label: string; autoComplete: string }[] = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirm new password", autoComplete: "new-password" },
];

export default function PasswordForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState<Partial<Record<Field, boolean>>>({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateForm(values, FORM_RULES);
    setErrors(result.errors);
    if (!result.isValid) return;

    setSaving(true);
    try {
      const response = await profileApi.changePassword(values);
      if (!response.ok) {
        const message = await readError(response, "Unable to change the password.");
        if (/current password is incorrect/i.test(message)) setErrors({ currentPassword: message });
        else toast.error(message);
        return;
      }
      setValues(EMPTY);
      setVisible({});
      toast.success("Password changed. Other devices have been signed out.");
    } catch {
      toast.error("Unable to connect to the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="space-y-5">
          {FIELDS.map(({ name, label, autoComplete }) => (
            <div key={name}>
              <label htmlFor={name} className={labelClass}>{label}</label>
              <div className="relative">
                <input
                  id={name}
                  type={visible[name] ? "text" : "password"}
                  autoComplete={autoComplete}
                  value={values[name]}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, [name]: event.target.value }));
                    setErrors((current) => ({ ...current, [name]: "" }));
                  }}
                  aria-invalid={Boolean(errors[name])}
                  aria-describedby={errors[name] ? `${name}-error` : undefined}
                  className={`${inputClass} !pr-12 ${errors[name] ? "!border-rose-500" : ""}`}
                />
                <button
                  type="button"
                  onClick={() => setVisible((current) => ({ ...current, [name]: !current[name] }))}
                  aria-label={`${visible[name] ? "Hide" : "Show"} ${label.toLowerCase()}`}
                  className="absolute bottom-0 right-1 top-1 flex w-10 items-center justify-center rounded-lg text-slate-400 transition hover:text-slate-700 dark:hover:text-white"
                >
                  {visible[name] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors[name] && (
                <p id={`${name}-error`} role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                  {errors[name]}
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="h-fit rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Your new password needs</p>
          <ul className="mt-3 space-y-2">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(values.newPassword);
              return (
                <li
                  key={rule.label}
                  className={`flex items-center gap-2 text-xs transition-colors ${
                    met ? "font-medium text-teal-600 dark:text-teal-300" : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {met ? <Check className="h-4 w-4 shrink-0" /> : <Circle className="h-4 w-4 shrink-0 opacity-50" />}
                  {rule.label}
                  <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-700">
        <p className="text-xs text-slate-500 dark:text-slate-400">Changing your password signs you out on every other device.</p>
        <button
          type="submit"
          disabled={saving || !values.currentPassword || !values.newPassword || !values.confirmPassword}
          className="ml-auto inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 !text-sm !font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {saving ? "Updating..." : "Update password"}
        </button>
      </div>
    </form>
  );
}
