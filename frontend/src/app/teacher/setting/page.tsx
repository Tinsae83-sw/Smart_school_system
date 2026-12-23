"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/lib/auth";
import { authFetch } from "../shared";
import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { teacherTranslations } from "@/translations/teacher";
import { v, validateForm, normalizePhone } from "@/lib/validation";

type TabType = "account" | "notifications" | "security" | "appearance";

export default function SettingPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const t = teacherTranslations[language];
  const [token, setToken] = useState("");
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");
  const [activeTab, setActiveTab] = useState<TabType>("account");
  const [accountErrors, setAccountErrors] = useState<Record<string, string>>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});

  // Account settings form
  const [accountForm, setAccountForm] = useState({
    full_name: "",
    email: "",
    phone_number: ""
  });

  // Notification settings form
  const [notificationForm, setNotificationForm] = useState({
    email_notifications: true,
    assignment_reminders: true,
    grade_notifications: true,
    attendance_alerts: false
  });

  // Security form
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: ""
  });

  // Appearance settings form
  const [appearanceForm, setAppearanceForm] = useState({
    timezone: "Africa/Addis_Ababa",
    language: "en",
    theme: "light"
  });

  useEffect(() => {
    const savedToken = getToken("TEACHER");
    if (!savedToken) {
      router.push("/login");
      return;
    }
    setToken(savedToken);
    loadSettings(savedToken);
  }, [router]);

  async function loadSettings(token: string) {
    try {
      // Load profile data for account tab
      const profileData = await authFetch("/api/teacher/profile", {}, token);
      setSettings(profileData);

      if (profileData) {
        setAccountForm({
          full_name: profileData.full_name || "",
          email: profileData.email || "",
          phone_number: profileData.phone_number || ""
        });
      }

      // Load settings data for other tabs
      try {
        const settingsData = await authFetch("/api/teacher/settings", {}, token);

        if (settingsData) {
          // Parse notification preferences if they're stored as JSON
          const notificationPrefs = typeof settingsData.notification_preferences === 'string'
            ? JSON.parse(settingsData.notification_preferences)
            : settingsData.notification_preferences || {};

          setNotificationForm({
            email_notifications: notificationPrefs.email_notifications ?? true,
            assignment_reminders: notificationPrefs.assignment_reminders ?? true,
            grade_notifications: notificationPrefs.grade_notifications ?? true,
            attendance_alerts: notificationPrefs.attendance_alerts ?? false
          });
          // Only 'en' and 'am' are supported by the app language context
          const savedLang = settingsData.language === "am" ? "am" : "en";
          setAppearanceForm({
            timezone: settingsData.timezone || "Africa/Addis_Ababa",
            language: savedLang,
            theme: settingsData.theme || "light"
          });
          setLanguage(savedLang);

          // Sync with theme context
          if (settingsData.theme) {
            setTheme(settingsData.theme as 'light' | 'dark' | 'system');
          }
        }
      } catch (settingsError) {
        console.error("Failed to load settings, using defaults:", settingsError);
        // Use default values if settings endpoint fails
        setNotificationForm({
          email_notifications: true,
          assignment_reminders: true,
          grade_notifications: true,
          attendance_alerts: false
        });
        setAppearanceForm({
          timezone: "UTC",
          language: "en",
          theme: "light"
        });
      }
    } catch (e) { console.error(e); }
    setLoading(false);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();

    const { isValid, errors } = validateForm(accountForm, {
      full_name: [
        v.required(t.fullNameField),
        v.name(t.fullNameField),
        v.noDigits(t.fullNameField),
      ],
      email: [v.required(t.emailField), v.email(t.emailField)],
      phone_number: [v.phone(t.phoneField)],
    });
    setAccountErrors(errors);
    if (!isValid) {
      setMessage(t.errCorrectFields);
      setMessageType("error");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const normalizedPhone = normalizePhone(accountForm.phone_number);
      await authFetch("/api/teacher/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...accountForm,
          phone_number: normalizedPhone ?? accountForm.phone_number.trim(),
        })
      }, token);
      setMessage(t.accountUpdated);
      setMessageType("success");
      loadSettings(token);
    } catch (e: any) {
      setMessage(e?.message || t.errUpdateAccount);
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveNotifications(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      // Send notification preferences as part of notification_preferences
      await authFetch("/api/teacher/settings", {
        method: "PUT",
        body: JSON.stringify({
          notification_preferences: notificationForm
        })
      }, token);
      setMessage(t.notifUpdated);
      setMessageType("success");
      loadSettings(token);
    } catch (e: any) {
      setMessage(e?.message || t.errUpdateNotif);
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAppearance(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      await authFetch("/api/teacher/settings", {
        method: "PUT",
        body: JSON.stringify({
          timezone: appearanceForm.timezone,
          language: appearanceForm.language,
          theme: appearanceForm.theme
        })
      }, token);
      
      // Sync language & theme with app contexts so changes apply immediately
      setLanguage(appearanceForm.language === "am" ? "am" : "en");
      setTheme(appearanceForm.theme as 'light' | 'dark' | 'system');

      setMessage(t.appearanceSaved);
      setMessageType("success");
      loadSettings(token);
    } catch (e: any) {
      setMessage(e?.message || t.errUpdateAppearance);
      setMessageType("error");
      console.error(e);
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();

    const { isValid, errors } = validateForm(passwordForm, {
      current_password: [v.currentPassword(t.currentPasswordField)],
      new_password: [v.required(t.newPasswordField), v.password(t.newPasswordField)],
      confirm_password: [
        v.required(t.confirmPasswordField),
        v.matches("new_password", t.passwordsMismatch),
      ],
    });
    setPasswordErrors(errors);
    if (!isValid) {
      setMessage(t.errCorrectPassword);
      setMessageType("error");
      return;
    }
    if (passwordForm.new_password === passwordForm.current_password) {
      setPasswordErrors((prev) => ({
        ...prev,
        new_password: t.passwordDifferent,
      }));
      setMessage(t.passwordDifferent);
      setMessageType("error");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      await authFetch("/api/teacher/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password
        })
      }, token);
      setMessage(t.passwordChanged);
      setMessageType("success");
      setPasswordForm({
        current_password: "",
        new_password: "",
        confirm_password: ""
      });
      setPasswordErrors({});
    } catch (e: any) {
      setMessage(e?.message || t.errChangePassword);
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 to-teal-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600 mx-auto mb-4"></div>
          <p className="text-slate-600">{t.loadingSettings}</p>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: "account" as TabType, label: t.accountTab, icon: "👤" },
    { id: "notifications" as TabType, label: t.notifications, icon: "🔔" },
    { id: "security" as TabType, label: t.securityTab, icon: "🔒" },
    { id: "appearance" as TabType, label: t.appearanceTab, icon: "🎨" }
  ];

  return (
    <main className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-teal-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 p-6 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold bg-gradient-to-r from-orange-600 to-amber-500 dark:from-orange-400 dark:to-teal-400 bg-clip-text text-transparent">
            {t.settings}
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mt-2">{t.settingsSubtitle}</p>
        </div>

        {message && (
          <div className={`mb-6 rounded-xl p-4 ${messageType === "success" ? "bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-700 text-orange-800 dark:text-orange-300" : "bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-300"}`}>
            <p className="text-sm font-medium">{message}</p>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar Navigation */}
          <div className="lg:w-64 flex-shrink-0">
            <nav className="bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-100 dark:border-slate-700 p-4 sticky top-8">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all mb-2 ${
                    activeTab === tab.id
                      ? "bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 font-semibold"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  <span className="text-xl">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </nav>
          </div>

          {/* Main Content */}
          <div className="flex-1">
            {/* Account Tab */}
            {activeTab === "account" && (
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 p-8">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t.accountInfo}</h2>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">{t.updatePersonal}</p>
                </div>
                <form onSubmit={handleSaveAccount} className="space-y-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.fullName}</label>
                      <input
                        type="text"
                        value={accountForm.full_name}
                        onChange={(e) => {
                          setAccountForm({ ...accountForm, full_name: e.target.value });
                          setAccountErrors((prev) => ({ ...prev, full_name: "" }));
                        }}
                        className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:border-transparent transition ${
                          accountErrors.full_name
                            ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                            : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                        }`}
                      />
                      {accountErrors.full_name && (
                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{accountErrors.full_name}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.emailAddress}</label>
                      <input
                        type="email"
                        value={accountForm.email}
                        onChange={(e) => {
                          setAccountForm({ ...accountForm, email: e.target.value });
                          setAccountErrors((prev) => ({ ...prev, email: "" }));
                        }}
                        className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:border-transparent transition ${
                          accountErrors.email
                            ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                            : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                        }`}
                      />
                      {accountErrors.email && (
                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{accountErrors.email}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.phoneNumber}</label>
                      <input
                        type="tel"
                        value={accountForm.phone_number}
                        onChange={(e) => {
                          setAccountForm({ ...accountForm, phone_number: e.target.value });
                          setAccountErrors((prev) => ({ ...prev, phone_number: "" }));
                        }}
                        className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:border-transparent transition ${
                          accountErrors.phone_number
                            ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                            : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                        }`}
                      />
                      {accountErrors.phone_number && (
                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{accountErrors.phone_number}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-xl bg-orange-600 px-8 py-3 text-white font-semibold hover:bg-orange-700 transition disabled:bg-slate-300 dark:disabled:bg-slate-600 shadow-lg shadow-orange-200 dark:shadow-orange-900/50"
                    >
                      {saving ? t.saving : t.saveChanges}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Notifications Tab */}
            {activeTab === "notifications" && (
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 p-8">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t.notifPrefsTitle}</h2>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">{t.chooseNotif}</p>
                </div>
                <form onSubmit={handleSaveNotifications} className="space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-700 rounded-xl">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t.emailNotif}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{t.emailNotifDesc}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.email_notifications}
                          onChange={(e) => setNotificationForm({ ...notificationForm, email_notifications: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-700 rounded-xl">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t.assignmentRemindersLabel}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{t.assignmentRemindersDesc}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.assignment_reminders}
                          onChange={(e) => setNotificationForm({ ...notificationForm, assignment_reminders: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-700 rounded-xl">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t.gradeNotifLabel}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{t.gradeNotifDesc}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.grade_notifications}
                          onChange={(e) => setNotificationForm({ ...notificationForm, grade_notifications: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
                      </label>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-700 rounded-xl">
                      <div>
                        <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t.attendanceAlertsLabel}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{t.attendanceAlertsDesc}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationForm.attendance_alerts}
                          onChange={(e) => setNotificationForm({ ...notificationForm, attendance_alerts: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-orange-600 px-8 py-3 text-white font-semibold hover:bg-orange-700 transition disabled:bg-slate-300 shadow-lg shadow-orange-200"
                  >
                    {saving ? t.saving : t.savePreferences}
                  </button>
                </form>
              </div>
            )}

            {/* Security Tab */}
            {activeTab === "security" && (
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 p-8">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t.securitySettingsTitle}</h2>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">{t.managePassword}</p>
                </div>
                <form onSubmit={handleChangePassword} className="space-y-6">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.currentPasswordLabel}</label>
                      <input
                        type="password"
                        value={passwordForm.current_password}
                        onChange={(e) => {
                          setPasswordForm({ ...passwordForm, current_password: e.target.value });
                          setPasswordErrors((prev) => ({ ...prev, current_password: "" }));
                        }}
                        required
                        className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:border-transparent transition ${
                          passwordErrors.current_password
                            ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                            : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                        }`}
                      />
                      {passwordErrors.current_password && (
                        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{passwordErrors.current_password}</p>
                      )}
                    </div>
                    <div className="grid gap-6 md:grid-cols-2">
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.newPasswordLabel}</label>
                        <input
                          type="password"
                          value={passwordForm.new_password}
                          onChange={(e) => {
                            setPasswordForm({ ...passwordForm, new_password: e.target.value });
                            setPasswordErrors((prev) => ({ ...prev, new_password: "" }));
                          }}
                          required
                          className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:border-transparent transition ${
                            passwordErrors.new_password
                              ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                              : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                          }`}
                        />
                        {passwordErrors.new_password && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{passwordErrors.new_password}</p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.confirmNewPasswordLabel}</label>
                        <input
                          type="password"
                          value={passwordForm.confirm_password}
                          onChange={(e) => {
                            setPasswordForm({ ...passwordForm, confirm_password: e.target.value });
                            setPasswordErrors((prev) => ({ ...prev, confirm_password: "" }));
                          }}
                          required
                          className={`w-full rounded-xl border px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:border-transparent transition ${
                            passwordErrors.confirm_password
                              ? "border-red-500 focus:ring-red-500 bg-red-50/30 dark:bg-red-950/20"
                              : "border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 focus:ring-orange-500"
                          }`}
                        />
                        {passwordErrors.confirm_password && (
                          <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{passwordErrors.confirm_password}</p>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-orange-600 px-8 py-3 text-white font-semibold hover:bg-orange-700 transition disabled:bg-slate-300 shadow-lg shadow-orange-200"
                  >
                    {saving ? t.changing : t.updatePasswordBtn}
                  </button>
                </form>

                <div className="mt-8 pt-8 border-t border-slate-200 dark:border-slate-700">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">{t.securityTipsTitle}</h3>
                  <ul className="space-y-3 text-slate-600 dark:text-slate-400">
                    <li className="flex items-start gap-3">
                      <span className="text-orange-600 mt-1">✓</span>
                      <span>{t.tip1}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="text-orange-600 mt-1">✓</span>
                      <span>{t.tip2}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="text-orange-600 mt-1">✓</span>
                      <span>{t.tip3}</span>
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {/* Appearance Tab */}
            {activeTab === "appearance" && (
              <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 p-8">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t.appearanceSettingsTitle}</h2>
                  <p className="text-slate-500 dark:text-slate-400 mt-1">{t.customizeInterface}</p>
                </div>
                <form onSubmit={handleSaveAppearance} className="space-y-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.timezoneLabel}</label>
                      <select
                        value={appearanceForm.timezone}
                        onChange={(e) => setAppearanceForm({ ...appearanceForm, timezone: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition"
                      >
                        <option value="UTC">UTC (Coordinated Universal Time)</option>
                        <option value="Africa/Addis_Ababa">Africa/Addis_Ababa (EAT)</option>
                        <option value="America/New_York">America/New_York (EST)</option>
                        <option value="America/Los_Angeles">America/Los_Angeles (PST)</option>
                        <option value="Europe/London">Europe/London (GMT)</option>
                        <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.languageLabel}</label>
                      <select
                        value={appearanceForm.language}
                        onChange={(e) => setAppearanceForm({ ...appearanceForm, language: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition"
                      >
                        <option value="en">English</option>
                        <option value="am">አማርኛ (Amharic)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">{t.themeLabel}</label>
                      <select
                        value={appearanceForm.theme}
                        onChange={(e) => setAppearanceForm({ ...appearanceForm, theme: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition"
                      >
                        <option value="light">{t.themeLight}</option>
                        <option value="dark">{t.themeDark}</option>
                        <option value="system">{t.themeSystem}</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-orange-600 px-8 py-3 text-white font-semibold hover:bg-orange-700 transition disabled:bg-slate-300 shadow-lg shadow-orange-200"
                  >
                    {saving ? t.saving : t.saveAppearance}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
