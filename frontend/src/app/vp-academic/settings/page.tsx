"use client";

import React, { useEffect, useState } from "react";
import { vpAcademicApi } from "@/lib/api";
import { v, validateField, normalizePhone, type Validator } from "@/lib/validation";

type ProfileData = {
  user_id: number;
  full_name: string;
  email: string;
  phone_number?: string | null;
  role: string;
  employee_id?: string | null;
  appointment_date?: string | null;
  last_login?: string | null;
};

export default function VPAcademicSettingsPage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone_number: "",
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      try {
        const res = await vpAcademicApi.get("/settings/profile");
        if (res.ok) {
          const data: ProfileData = await res.json();
          setProfile(data);
          setForm((prev) => ({
            ...prev,
            full_name: data.full_name || "",
            email: data.email || "",
            phone_number: data.phone_number || "",
          }));
        }
      } catch {
        setStatusMessage({ type: "error", message: "Failed to load profile details." });
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  // Shared validators for blur checks (password rules handled separately since they are conditional).
  const fieldValidators: Record<string, Validator[]> = {
    full_name: [v.required("Full name"), v.minLength(2, "Full name"), v.name("Full name"), v.noDigits("Full name"), v.maxLength(100, "Full name")],
    email: [v.required("Email"), v.email("Email")],
    phone_number: [v.phone("Phone number")],
    current_password: [v.currentPassword("Current password")],
    new_password: [v.password("New password")],
    confirm_password: [v.matches("new_password", "New password and confirmation do not match.")],
  };

  function handleFieldBlur(field: string) {
    const rules = fieldValidators[field];
    if (!rules) return;
    const message = validateField(form[field as keyof typeof form], rules, form as unknown as Record<string, unknown>);
    setErrors((prev) => ({ ...prev, [field]: message ?? "" }));
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    // Shared validators for the always-required fields.
    for (const field of ["full_name", "email", "phone_number"] as const) {
      const msg = validateField(form[field], fieldValidators[field], form as unknown as Record<string, unknown>);
      if (msg) nextErrors[field] = msg;
    }
    if (form.new_password) {
      const pwMsg = validateField(form.new_password, fieldValidators.new_password, form as unknown as Record<string, unknown>);
      if (pwMsg) nextErrors.new_password = pwMsg;
      const confirmMsg = validateField(form.confirm_password, fieldValidators.confirm_password, form as unknown as Record<string, unknown>);
      if (confirmMsg) nextErrors.confirm_password = confirmMsg;
      if (!form.current_password) {
        nextErrors.current_password = "Current password is required to change your password.";
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || saving) return;

    setSaving(true);
    setStatusMessage(null);
    try {
      const payload: Record<string, string> = {
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone_number: normalizePhone(form.phone_number.trim()) || form.phone_number.trim(),
      };
      if (form.new_password) {
        payload.current_password = form.current_password;
        payload.new_password = form.new_password;
      }

      const res = await vpAcademicApi.put("/settings/profile", payload);
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const updatedUser = data.user || data;
        setProfile((prev) => (prev ? { ...prev, ...updatedUser } : prev));
        setForm((prev) => ({ ...prev, current_password: "", new_password: "", confirm_password: "" }));
        try {
          const storedKey = "user_VP_ACADEMIC";
          const raw = localStorage.getItem(storedKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            localStorage.setItem(storedKey, JSON.stringify({ ...parsed, ...updatedUser }));
          }
          window.dispatchEvent(new Event("vp-academic:profile-updated"));
        } catch {
          // ignore localStorage sync failures
        }
        setStatusMessage({ type: "success", message: "Profile settings updated successfully." });
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to update profile." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Network error while updating profile." });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 border border-slate-200 dark:border-slate-700">
        Loading profile settings...
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-slate-900 dark:text-white">VP Academic Profile Settings</h1>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Manage your account profile, contact information, and password security
        </p>
      </div>

      {statusMessage && (
        <div
          className={`rounded-xl px-4 py-2.5 text-sm border ${
            statusMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800"
          }`}
        >
          {statusMessage.message}
        </div>
      )}

      {/* Account Overview Card */}
      <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-600 text-white text-lg font-bold">
            {(form.full_name || "V").charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-base font-bold text-slate-900 dark:text-white">{profile?.full_name || "VP Academic"}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Employee ID: <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">{profile?.employee_id || "Assigned by Principal"}</span>
            </p>
          </div>
        </div>
        <span className="inline-flex items-center rounded-full bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800 px-3 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
          {profile?.role || "VP_ACADEMIC"}
        </span>
      </div>

      {/* Edit Profile & Security Form */}
      <form onSubmit={handleSaveProfile} noValidate className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700 space-y-5">
        <div>
          <h2 className="text-slate-900 dark:text-white mb-3">Personal Information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
              <input
                type="text"
                value={form.full_name}
                onChange={(e) => {
                  setForm({ ...form, full_name: e.target.value });
                  if (errors.full_name) setErrors({ ...errors, full_name: "" });
                }}
                onBlur={() => handleFieldBlur("full_name")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
              />
              {errors.full_name && <p className="mt-1 text-xs text-rose-600">{errors.full_name}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address *</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value });
                  if (errors.email) setErrors({ ...errors, email: "" });
                }}
                onBlur={() => handleFieldBlur("email")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone Number</label>
              <input
                type="text"
                placeholder="+251911000000"
                value={form.phone_number}
                onChange={(e) => {
                  setForm({ ...form, phone_number: e.target.value });
                  if (errors.phone_number) setErrors({ ...errors, phone_number: "" });
                }}
                onBlur={() => handleFieldBlur("phone_number")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
              />
              {errors.phone_number && <p className="mt-1 text-xs text-rose-600">{errors.phone_number}</p>}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
          <h2 className="text-slate-900 dark:text-white mb-1">Change Password (Optional)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Leave blank if you do not want to update your password.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Current Password</label>
              <input
                type="password"
                value={form.current_password}
                onChange={(e) => {
                  setForm({ ...form, current_password: e.target.value });
                  if (errors.current_password) setErrors({ ...errors, current_password: "" });
                }}
                onBlur={() => {
                  if (form.new_password) handleFieldBlur("current_password");
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
              />
              {errors.current_password && <p className="mt-1 text-xs text-rose-600">{errors.current_password}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">New Password</label>
              <input
                type="password"
                value={form.new_password}
                onChange={(e) => {
                  setForm({ ...form, new_password: e.target.value });
                  if (errors.new_password) setErrors({ ...errors, new_password: "" });
                }}
                onBlur={() => handleFieldBlur("new_password")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
              />
              {errors.new_password && <p className="mt-1 text-xs text-rose-600">{errors.new_password}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Confirm New Password</label>
              <input
                type="password"
                value={form.confirm_password}
                onChange={(e) => {
                  setForm({ ...form, confirm_password: e.target.value });
                  if (errors.confirm_password) setErrors({ ...errors, confirm_password: "" });
                }}
                onBlur={() => handleFieldBlur("confirm_password")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
              />
              {errors.confirm_password && <p className="mt-1 text-xs text-rose-600">{errors.confirm_password}</p>}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {saving ? "Saving Changes..." : "Save Profile Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
