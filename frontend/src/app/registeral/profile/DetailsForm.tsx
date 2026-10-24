"use client";

import { FormEvent, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { profileApi } from "@/lib/api";
import { toast } from "@/components/Toast";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";
import { Profile, roleLabel, useProfile } from "../components/ProfileContext";
import { inputClass, labelClass, readError } from "../components/shared";

const RULES: ValidationRules = {
  full_name: [v.required("Full name"), v.minLength(3, "Full name"), v.maxLength(100, "Full name"), v.name("Full name")],
  phone_number: [v.phone()],
};

const readOnlyClass =
  "mt-1 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";

export default function DetailsForm({ profile }: { profile: Profile }) {
  const { setProfile } = useProfile();
  const saved = { full_name: profile.full_name, phone_number: profile.phone_number || "" };
  const [values, setValues] = useState(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const dirty = values.full_name.trim() !== saved.full_name || values.phone_number.trim() !== saved.phone_number;

  function change(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  function check(field: keyof typeof values) {
    const message = validateField(values[field], RULES[field], values);
    setErrors((current) => ({ ...current, [field]: message || "" }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateForm(values, RULES);
    setErrors(result.errors);
    if (!result.isValid) return;

    setSaving(true);
    try {
      const response = await profileApi.update({
        full_name: values.full_name.trim(),
        phone_number: values.phone_number.trim(),
      });
      if (!response.ok) {
        toast.error(await readError(response, "Unable to save your changes."));
        return;
      }
      const updated: Profile = (await response.json()).data;
      setProfile(updated);
      setValues({ full_name: updated.full_name, phone_number: updated.phone_number || "" });
      toast.success("Profile updated.");
    } catch {
      toast.error("Unable to connect to the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    { name: "full_name", label: "Full name", type: "text", autoComplete: "name", placeholder: "" },
    { name: "phone_number", label: "Phone number", type: "tel", autoComplete: "tel", placeholder: "+251912345678" },
  ] as const;

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.name}>
            <label htmlFor={field.name} className={labelClass}>{field.label}</label>
            <input
              id={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              placeholder={field.placeholder}
              value={values[field.name]}
              onChange={(event) => change(field.name, event.target.value)}
              onBlur={() => check(field.name)}
              aria-invalid={Boolean(errors[field.name])}
              aria-describedby={errors[field.name] ? `${field.name}-error` : undefined}
              className={`${inputClass} ${errors[field.name] ? "!border-rose-500" : ""}`}
            />
            {errors[field.name] && (
              <p id={`${field.name}-error`} role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                {errors[field.name]}
              </p>
            )}
          </div>
        ))}

        <div>
          <p className={labelClass}>Email</p>
          <p className={readOnlyClass}>
            <span className="truncate">{profile.email}</span>
            <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">You sign in with this email, so it can&apos;t be changed here.</p>
        </div>
        <div>
          <p className={labelClass}>Role</p>
          <p className={readOnlyClass}>
            <span className="truncate">{roleLabel(profile.role)}</span>
            <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-700">
        {dirty && <p className="mr-auto text-sm text-amber-700 dark:text-amber-300">You have unsaved changes.</p>}
        {dirty && (
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setValues(saved);
              setErrors({});
            }}
            className="rounded-xl px-4 py-2.5 !text-sm !font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            Discard
          </button>
        )}
        <button
          type="submit"
          disabled={!dirty || saving}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 !text-sm !font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {saving ? "Saving..." : "Save changes"}
        </button>
      </div>
    </form>
  );
}
