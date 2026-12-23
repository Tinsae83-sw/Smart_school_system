"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE, financeApi } from "@/lib/api";
import { getAuthenticatedRole, getToken, getUser, isAuthenticated, setAuth } from "@/lib/auth";
import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAdministrationTranslations } from "@/translations/vp-administration";
import { v, validateField, validateForm, type ValidationRules } from "@/lib/validation";

type TabType = "account" | "security" | "appearance";

type Profile = {
  user_id: number;
  full_name: string;
  email: string;
  phone_number?: string | null;
  profile_picture_url?: string | null;
  role: string;
  preferred_language?: string;
};

const inputBase =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100";

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{error}</p> : null}
    </div>
  );
}

export default function FinanceSettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const t = vpAdministrationTranslations[language].financePage.settingsPage;

  const passwordRules: ValidationRules = {
    currentPassword: [v.required(t.currentPassword)],
    newPassword: [v.required(t.newPassword), v.password(t.newPassword)],
    confirmPassword: [v.required(t.confirmNewPassword), v.matches("newPassword", t.passwordsDontMatch)],
  };

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("account");
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [accountForm, setAccountForm] = useState({ full_name: "", email: "", phone_number: "" });
  const [accountErrors, setAccountErrors] = useState<Record<string, string>>({});

  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  const [appearanceForm, setAppearanceForm] = useState({ language: "en", theme: "light" });

  useEffect(() => {
    if (!isAuthenticated("FINANCIAL_OFFICER")) {
      router.replace("/login");
      return;
    }
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function loadProfile() {
    try {
      const res = await financeApi.get("/profile");
      if (res.ok) {
        const data: Profile = await res.json();
        setProfile(data);
        setAccountForm({
          full_name: data.full_name || "",
          email: data.email || "",
          phone_number: data.phone_number || "",
        });
        setAppearanceForm({
          language: data.preferred_language === "am" ? "am" : "en",
          theme,
        });
      } else {
        showMessage(t.loadProfileFailed, "error");
      }
    } catch {
      showMessage(t.loadProfileFailed, "error");
    } finally {
      setLoading(false);
    }
  }

  function showMessage(text: string, type: "success" | "error") {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5000);
  }

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    const { isValid, errors } = validateForm(accountForm, {
      full_name: [v.required(t.fullName), v.name(t.fullName), v.noDigits(t.fullName)],
      email: [v.required(t.emailAddress), v.email(t.emailAddress)],
      phone_number: [v.phone(t.phoneNumber)],
    });
    setAccountErrors(errors);
    if (!isValid) {
      showMessage(t.correctFields, "error");
      return;
    }

    setSaving(true);
    try {
      const res = await financeApi.put("/profile", {
        full_name: accountForm.full_name.trim(),
        email: accountForm.email.trim(),
        phone_number: accountForm.phone_number.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showMessage(data.error || t.updateProfileFailed, "error");
        return;
      }
      setProfile((prev) => (prev ? { ...prev, ...data } : prev));
      // Keep the locally stored user in sync so the sidebar shows the new name
      const role = getAuthenticatedRole();
      const token = role ? getToken(role) : null;
      const stored = role ? getUser(role) : null;
      if (role && token) {
        setAuth(role, token, { ...(stored || {}), full_name: data.full_name, email: data.email });
      }
      showMessage(t.profileUpdated, "success");
    } catch {
      showMessage(t.networkError, "error");
    } finally {
      setSaving(false);
    }
  }

  function validatePasswordField(field: keyof typeof passwordForm, value: string) {
    const message = validateField(value, passwordRules[field], passwordForm);
    setPasswordErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    const { isValid, errors } = validateForm(passwordForm, passwordRules);
    setPasswordErrors(errors);
    if (!isValid) {
      showMessage(t.correctPasswordFields, "error");
      return;
    }
    if (passwordForm.newPassword === passwordForm.currentPassword) {
      setPasswordErrors((prev) => ({ ...prev, newPassword: t.newPasswordDifferent }));
      showMessage(t.newPasswordDifferent, "error");
      return;
    }

    const role = getAuthenticatedRole();
    const token = role ? getToken(role) : null;
    if (!role || !token) {
      showMessage(t.sessionMissing, "error");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
          confirmPassword: passwordForm.confirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showMessage(data.error || t.passwordChangeFailed, "error");
        return;
      }
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordErrors({});
      showMessage(t.passwordChanged, "success");
    } catch {
      showMessage(t.networkError, "error");
    } finally {
      setSaving(false);
    }
  }

  function handleSaveAppearance() {
    setLanguage(appearanceForm.language === "am" ? "am" : "en");
    setTheme(appearanceForm.theme as "light" | "dark" | "system");
    showMessage(t.appearanceSaved, "success");
  }

  const tabs: { id: TabType; label: string }[] = [
    { id: "account", label: t.tabAccount },
    { id: "security", label: t.tabSecurity },
    { id: "appearance", label: t.tabAppearance },
  ];

  const themeLabels: Record<string, string> = {
    light: t.themeLight,
    dark: t.themeDark,
    system: t.themeSystem,
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-orange-200 border-t-orange-600" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.title}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.subtitle}</p>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-5 py-4 text-sm font-medium ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        {/* Tab nav */}
        <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-none lg:flex-col lg:overflow-visible dark:border-slate-700 dark:bg-slate-800">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
                  : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Content */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-none dark:border-slate-700 dark:bg-slate-800 sm:p-8">
          {activeTab === "account" && (
            <form onSubmit={handleSaveAccount} className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.accountInfo}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.accountInfoDesc}</p>
              </div>
              <div className="grid gap-6 md:grid-cols-2">
                <Field label={t.fullName} error={accountErrors.full_name}>
                  <input
                    type="text"
                    value={accountForm.full_name}
                    onChange={(e) => {
                      setAccountForm({ ...accountForm, full_name: e.target.value });
                      setAccountErrors((p) => ({ ...p, full_name: "" }));
                    }}
                    className={inputBase}
                  />
                </Field>
                <Field label={t.emailAddress} error={accountErrors.email}>
                  <input
                    type="email"
                    value={accountForm.email}
                    onChange={(e) => {
                      setAccountForm({ ...accountForm, email: e.target.value });
                      setAccountErrors((p) => ({ ...p, email: "" }));
                    }}
                    className={inputBase}
                  />
                </Field>
                <Field label={t.phoneNumber} error={accountErrors.phone_number}>
                  <input
                    type="tel"
                    value={accountForm.phone_number}
                    onChange={(e) => {
                      setAccountForm({ ...accountForm, phone_number: e.target.value });
                      setAccountErrors((p) => ({ ...p, phone_number: "" }));
                    }}
                    className={inputBase}
                  />
                </Field>
                <Field label={t.role}>
                  <input type="text" value={profile?.role?.replace(/_/g, " ") || ""} disabled className={`${inputBase} opacity-60`} />
                </Field>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-orange-600 px-8 py-3 text-sm font-semibold text-white shadow-none transition hover:bg-orange-700 disabled:bg-slate-300 dark:disabled:bg-slate-600"
              >
                {saving ? t.saving : t.saveChanges}
              </button>
            </form>
          )}

          {activeTab === "security" && (
            <form onSubmit={handleChangePassword} className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.changePassword}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.changePasswordDesc}</p>
              </div>
              <div className="max-w-md space-y-6">
                <Field label={t.currentPassword} error={passwordErrors.currentPassword}>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => {
                      setPasswordForm({ ...passwordForm, currentPassword: e.target.value });
                      setPasswordErrors((p) => ({ ...p, currentPassword: "" }));
                    }}
                    onBlur={() => validatePasswordField("currentPassword", passwordForm.currentPassword)}
                    className={inputBase}
                  />
                </Field>
                <Field label={t.newPassword} error={passwordErrors.newPassword}>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={passwordForm.newPassword}
                    onChange={(e) => {
                      setPasswordForm({ ...passwordForm, newPassword: e.target.value });
                      setPasswordErrors((p) => ({ ...p, newPassword: "" }));
                    }}
                    onBlur={() => validatePasswordField("newPassword", passwordForm.newPassword)}
                    className={inputBase}
                  />
                </Field>
                <Field label={t.confirmNewPassword} error={passwordErrors.confirmPassword}>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => {
                      setPasswordForm({ ...passwordForm, confirmPassword: e.target.value });
                      setPasswordErrors((p) => ({ ...p, confirmPassword: "" }));
                    }}
                    onBlur={() => validatePasswordField("confirmPassword", passwordForm.confirmPassword)}
                    className={inputBase}
                  />
                </Field>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-orange-600 px-8 py-3 text-sm font-semibold text-white shadow-none transition hover:bg-orange-700 disabled:bg-slate-300 dark:disabled:bg-slate-600"
              >
                {saving ? t.changing : t.changePassword}
              </button>
            </form>
          )}

          {activeTab === "appearance" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t.tabAppearance}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.appearanceDesc}</p>
              </div>
              <div className="grid gap-6 md:grid-cols-2">
                <Field label={t.language}>
                  <select
                    value={appearanceForm.language}
                    onChange={(e) => setAppearanceForm({ ...appearanceForm, language: e.target.value })}
                    className={inputBase}
                  >
                    <option value="en">English</option>
                    <option value="am">አማርኛ (Amharic)</option>
                  </select>
                </Field>
                <Field label={t.theme}>
                  <select
                    value={appearanceForm.theme}
                    onChange={(e) => setAppearanceForm({ ...appearanceForm, theme: e.target.value })}
                    className={inputBase}
                  >
                    <option value="light">{t.themeLight}</option>
                    <option value="dark">{t.themeDark}</option>
                    <option value="system">{t.themeSystem}</option>
                  </select>
                </Field>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                {t.language}: {language === "am" ? "አማርኛ" : "English"} · {t.theme}: {themeLabels[theme] || theme}
              </p>
              <button
                type="button"
                onClick={handleSaveAppearance}
                className="rounded-xl bg-orange-600 px-8 py-3 text-sm font-semibold text-white shadow-none transition hover:bg-orange-700"
              >
                {t.savePreferences}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
