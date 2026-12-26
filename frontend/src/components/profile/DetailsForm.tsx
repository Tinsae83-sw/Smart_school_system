"use client";

import { FormEvent, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import { profileApi } from "@/lib/api";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";
import PersonalInfoReadOnlyNotice from "@/components/PersonalInfoReadOnlyNotice";
import { toast } from "@/components/Toast";
import { v, validateForm, type ValidationRules } from "@/lib/validation";
import { Profile, roleLabel, useProfile } from "./ProfileContext";
import { labelClass, readError } from "@/app/registeral/components/shared";

const NAME_RULES: ValidationRules = {
  first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
  middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
  last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
};

const formValues = (profile: Profile) => ({
  first_name: profile.first_name || "",
  middle_name: profile.middle_name || "",
  last_name: profile.last_name || "",
  phone_number: profile.phone_number || "",
});
type Values = ReturnType<typeof formValues>;

const readOnlyClass =
  "mt-1 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";

export default function DetailsForm({ profile }: { profile: Profile }) {
  const { setProfile } = useProfile();
  const isAdmin = profile.role === "ADMIN";
  const saved = formValues(profile);
  const [values, setValues] = useState(saved);
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [saving, setSaving] = useState(false);

  const dirty = isAdmin && (Object.keys(saved) as (keyof Values)[]).some((field) => values[field].trim() !== saved[field]);

  function change(patch: Partial<Values>) {
    setValues((current) => ({ ...current, ...patch }));
    const cleared = Object.fromEntries(Object.keys(patch).map((field) => [field, ""]));
    setErrors((current) => ({ ...current, ...cleared }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    // An older number in another format stays valid until the user changes it.
    const phoneChanged = values.phone_number !== saved.phone_number;
    const result = validateForm(values, { ...NAME_RULES, phone_number: phoneChanged ? [v.phone()] : [] });
    setErrors(result.errors);
    if (!result.isValid) return;

    setSaving(true);
    try {
      const response = await profileApi.update({
        first_name: values.first_name.trim(),
        middle_name: values.middle_name.trim(),
        last_name: values.last_name.trim(),
        ...(phoneChanged && { phone_number: values.phone_number }),
      });
      if (!response.ok) {
        toast.error(await readError(response, "Unable to save your changes."));
        return;
      }
      const updated: Profile = (await response.json()).data;
      setProfile(updated);
      setValues(formValues(updated));
      toast.success("Profile updated.");
    } catch {
      toast.error("Unable to connect to the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {!isAdmin && <PersonalInfoReadOnlyNotice className="mb-5" />}
      <PersonNameFields value={values} onChange={change} errors={errors} disabled={!isAdmin} legacyFullName={profile.full_name} />

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div>
          <EthiopianPhoneField
            id="phone_number"
            label="Phone number"
            value={values.phone_number}
            disabled={!isAdmin}
            onChange={(phone_number) => change({ phone_number })}
            error={Boolean(errors.phone_number)}
          />
          {errors.phone_number && (
            <p role="alert" className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{errors.phone_number}</p>
          )}
        </div>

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

      {isAdmin && (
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
      )}
    </form>
  );
}
