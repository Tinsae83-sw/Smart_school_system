"use client";

import { useCallback, useEffect, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";

type UserProfile = {
  user_id: number;
  full_name: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  email: string;
  phone_number: string | null;
  profile_picture_url?: string;
  preferred_language: string;
};

type NotificationPreferences = {
  email_notifications: boolean;
  sms_notifications: boolean;
  in_app_notifications: boolean;
  meeting_reminders: boolean;
  announcement_alerts: boolean;
  grievance_updates: boolean;
};

type PTSAProfile = {
  ptsa_rep_id: number;
  position: string;
  term_start: string | null;
  term_end: string | null;
  notification_preferences: NotificationPreferences;
};

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  email_notifications: true,
  sms_notifications: false,
  in_app_notifications: true,
  meeting_reminders: true,
  announcement_alerts: true,
  grievance_updates: true,
};

type MeetingMinutes = {
  minutes_id: number;
  meeting_id: number;
  meeting_title: string;
  content: string;
  action_items: Array<string | { task?: string; deadline?: string; assigned_to?: string }>;
  created_at: string;
};

function formatDateInput(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

export default function SettingsPage() {
  const { language, setLanguage } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [originalPhone, setOriginalPhone] = useState("");
  const [ptsaProfile, setPTSAProfile] = useState<PTSAProfile | null>(null);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [meetingMinutes, setMeetingMinutes] = useState<MeetingMinutes[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"profile" | "ptsa" | "notifications" | "documents">("profile");
  const [loadError, setLoadError] = useState("");
  const [ptsaProfileError, setPTSAProfileError] = useState("");
  const [documentsError, setDocumentsError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [ptsaErrors, setPTSAErrors] = useState<Record<string, string>>({});

  const loadSettingsData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setPTSAProfileError("");
    setDocumentsError("");

    try {
      const [userRes, ptsaRes, minutesRes] = await Promise.all([
        ptsaFetch("/settings/profile"),
        ptsaFetch("/settings/ptsa-profile"),
        ptsaFetch("/meetings/minutes"),
      ]);

      if (!userRes.ok) {
        throw new Error(`Account profile request failed (${userRes.status})`);
      }
      const user: UserProfile = await userRes.json();
      setUserProfile({
        ...user,
        first_name: user.first_name || "",
        middle_name: user.middle_name || "",
        last_name: user.last_name || "",
      });
      setOriginalPhone(user.phone_number || "");

      if (ptsaRes.ok) {
        const profile: PTSAProfile = await ptsaRes.json();
        setPTSAProfile({
          ...profile,
          term_start: formatDateInput(profile.term_start),
          term_end: formatDateInput(profile.term_end),
          notification_preferences: {
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            ...profile.notification_preferences,
          },
        });
        setNotificationPrefs({
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          ...profile.notification_preferences,
        });
      } else {
        setPTSAProfileError(`Unable to load PTSA profile (${ptsaRes.status}).`);
      }

      if (minutesRes.ok) {
        setMeetingMinutes(await minutesRes.json());
      } else {
        setDocumentsError(`Unable to load meeting minutes (${minutesRes.status}).`);
      }
    } catch (error) {
      console.error("Error loading PTSA settings:", error);
      setLoadError(t.setLoadError);
    } finally {
      setLoading(false);
    }
  }, [t.setLoadError]);

  useEffect(() => {
    void loadSettingsData();
  }, [loadSettingsData]);

  async function saveUserProfile() {
    if (!userProfile) return;
    const phoneUnchanged = userProfile.phone_number === originalPhone;
    const rules: ValidationRules = {
      first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
      middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
      last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
      email: [v.required("Email"), v.email()],
      phone_number: phoneUnchanged ? [] : [v.phone("Phone number")],
      preferred_language: [v.enum(["en", "am", "or", "ti"], "Preferred language")],
    };
    const { isValid, errors } = validateForm(userProfile, rules);
    if (!isValid) {
      setProfileErrors(errors);
      setSaveError("");
      return;
    }
    setProfileErrors({});

    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const response = await ptsaFetch("/settings/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: userProfile.first_name.trim(),
          middle_name: userProfile.middle_name.trim(),
          last_name: userProfile.last_name.trim(),
          email: userProfile.email.trim(),
          phone_number: userProfile.phone_number?.trim() || null,
          preferred_language: userProfile.preferred_language,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || `Profile update failed (${response.status})`);
      }
      setUserProfile(body);
      setOriginalPhone(body.phone_number || "");
      if (body.preferred_language === "en" || body.preferred_language === "am") {
        setLanguage(body.preferred_language);
      }
      setSaveMessage(t.setProfileUpdated);
    } catch (error) {
      console.error("Error updating profile:", error);
      setSaveError(error instanceof Error ? error.message : t.setProfileUpdateFail);
    } finally {
      setSaving(false);
    }
  }

  async function savePTSAProfile() {
    if (!ptsaProfile) return;
    const rules: ValidationRules = {
      position: [v.maxLength(100, "Position")],
      term_start: [v.date("Term start")],
      term_end: [
        v.date("Term end"),
        v.dateAfter("term_start", "Term end", "Term end date cannot be earlier than term start date."),
      ],
    };
    const { isValid, errors } = validateForm(ptsaProfile, rules);
    if (!isValid) {
      setPTSAErrors(errors);
      setSaveError("");
      return;
    }
    setPTSAErrors({});

    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const response = await ptsaFetch("/settings/ptsa-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          position: ptsaProfile.position,
          term_start: ptsaProfile.term_start || null,
          term_end: ptsaProfile.term_end || null,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || `PTSA profile update failed (${response.status})`);
      }
      setPTSAProfile({
        ...body,
        term_start: formatDateInput(body.term_start),
        term_end: formatDateInput(body.term_end),
      });
      setSaveMessage(t.setPtsaUpdated);
    } catch (error) {
      console.error("Error updating PTSA profile:", error);
      setSaveError(error instanceof Error ? error.message : t.setPtsaUpdateFail);
    } finally {
      setSaving(false);
    }
  }

  async function saveNotificationPreferences() {
    if (!ptsaProfile) return;
    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const response = await ptsaFetch("/settings/ptsa-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notification_preferences: notificationPrefs }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || `Notification preference update failed (${response.status})`);
      }
      setPTSAProfile({
        ...body,
        term_start: formatDateInput(body.term_start),
        term_end: formatDateInput(body.term_end),
        notification_preferences: {
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          ...body.notification_preferences,
        },
      });
      setNotificationPrefs({
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...body.notification_preferences,
      });
      setSaveMessage(t.setNotifSaved);
    } catch (error) {
      console.error("Error saving notification preferences:", error);
      setSaveError(error instanceof Error ? error.message : t.setNotifSaveFail);
    } finally {
      setSaving(false);
    }
  }

  const tabs: Array<{ key: "profile" | "ptsa" | "notifications" | "documents"; label: string }> = [
    { key: "profile", label: t.tabPersonalProfile },
    { key: "ptsa", label: t.tabPtsaProfile },
    { key: "notifications", label: t.tabNotifications },
    { key: "documents", label: t.tabDocuments },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.setTitle}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.setSubtitle}</p>
      </div>

      {loadError && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20 p-4 text-sm text-rose-700 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadSettingsData} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}
      {saveError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20 p-4 text-sm text-rose-700 dark:text-rose-300">
          {saveError}
        </div>
      )}
      {saveMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          {saveMessage}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              setSaveError("");
              setSaveMessage("");
            }}
            className={`px-4 py-2 text-sm font-medium transition ${
              activeTab === tab.key
                ? "border-b-2 border-teal-600 text-teal-600 dark:text-teal-400"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingSettings}</div>
        </div>
      ) : (
        <>
          {activeTab === "profile" && userProfile && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.tabPersonalProfile}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <PersonNameFields
                  value={userProfile}
                  legacyFullName={userProfile.full_name}
                  errors={profileErrors}
                  labels={{ first_name: "First name", middle_name: "Middle name", last_name: "Last name" }}
                  onChange={(patch) => setUserProfile({ ...userProfile, ...patch })}
                  className="sm:col-span-2"
                />
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email}</label>
                  <input
                    type="email"
                    value={userProfile.email}
                    onChange={(e) => setUserProfile({ ...userProfile, email: e.target.value })}
                    className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-200 outline-none ${profileErrors.email ? "border-red-400 focus:border-red-500" : "border-slate-200 dark:border-slate-600 focus:border-teal-500"}`}
                  />
                  {profileErrors.email && <p className="mt-1 text-xs text-red-600">{profileErrors.email}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.phoneNumber}</label>
                  <EthiopianPhoneField id="ptsa-phone" label={t.phoneNumber} value={userProfile.phone_number || ""} onChange={(phone_number) => setUserProfile({ ...userProfile, phone_number })} error={Boolean(profileErrors.phone_number)} />
                  {profileErrors.phone_number && <p className="mt-1 text-xs text-red-600">{profileErrors.phone_number}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.preferredLanguage}</label>
                  <select
                    value={userProfile.preferred_language}
                    onChange={(e) => setUserProfile({ ...userProfile, preferred_language: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  >
                    <option value="en">English</option>
                    <option value="am">Amharic (አማርኛ)</option>
                    <option value="or">Afaan Oromoo</option>
                    <option value="ti">Tigrigna (ትግርኛ)</option>
                  </select>
                </div>
              </div>
              <div className="mt-4">
                <button
                  onClick={saveUserProfile}
                  disabled={saving}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </div>
          )}

          {activeTab === "ptsa" && ptsaProfile && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.ptsaGroupProfile}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.position}</label>
                  <input
                    type="text"
                    value={ptsaProfile.position || ""}
                    onChange={(e) => setPTSAProfile({ ...ptsaProfile, position: e.target.value })}
                    className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-200 outline-none ${ptsaErrors.position ? "border-red-400 focus:border-red-500" : "border-slate-200 dark:border-slate-600 focus:border-teal-500"}`}
                  />
                  {ptsaErrors.position && <p className="mt-1 text-xs text-red-600">{ptsaErrors.position}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.termStart}</label>
                  <input
                    type="date"
                    value={ptsaProfile.term_start ? ptsaProfile.term_start.slice(0, 10) : ""}
                    onChange={(e) => setPTSAProfile({ ...ptsaProfile, term_start: e.target.value })}
                    className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-200 outline-none ${ptsaErrors.term_start ? "border-red-400 focus:border-red-500" : "border-slate-200 dark:border-slate-600 focus:border-teal-500"}`}
                  />
                  {ptsaErrors.term_start && <p className="mt-1 text-xs text-red-600">{ptsaErrors.term_start}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.termEnd}</label>
                  <input
                    type="date"
                    value={ptsaProfile.term_end ? ptsaProfile.term_end.slice(0, 10) : ""}
                    onChange={(e) => setPTSAProfile({ ...ptsaProfile, term_end: e.target.value })}
                    className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-teal-200 outline-none ${ptsaErrors.term_end ? "border-red-400 focus:border-red-500" : "border-slate-200 dark:border-slate-600 focus:border-teal-500"}`}
                  />
                  {ptsaErrors.term_end && <p className="mt-1 text-xs text-red-600">{ptsaErrors.term_end}</p>}
                </div>
              </div>
              <div className="mt-4">
                <button
                  onClick={savePTSAProfile}
                  disabled={saving}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </div>
          )}

          {activeTab === "ptsa" && ptsaProfileError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20 p-4 text-sm text-rose-700 dark:text-rose-300">
              {ptsaProfileError} {t.setPtsaProfileErrorSuffix}
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.notificationPrefs}</h2>
              {!ptsaProfile && (
                <p role="alert" className="mb-4 text-sm text-rose-700 dark:text-rose-300">
                  {t.notifUnavailable}
                </p>
              )}
              <div className="space-y-4">
                {[
                  { key: "email_notifications", label: t.prefEmail, desc: t.prefEmailDesc },
                  { key: "sms_notifications", label: t.prefSms, desc: t.prefSmsDesc },
                  { key: "in_app_notifications", label: t.prefInApp, desc: t.prefInAppDesc },
                  { key: "meeting_reminders", label: t.prefMeetingReminders, desc: t.prefMeetingRemindersDesc },
                  { key: "announcement_alerts", label: t.prefAnnouncementAlerts, desc: t.prefAnnouncementAlertsDesc },
                  { key: "grievance_updates", label: t.prefGrievanceUpdates, desc: t.prefGrievanceUpdatesDesc },
                ].map((pref) => (
                  <div key={pref.key} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200/70 dark:border-slate-700">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white text-sm">{pref.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{pref.desc}</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notificationPrefs[pref.key as keyof NotificationPreferences]}
                        disabled={!ptsaProfile}
                        onChange={(e) =>
                          setNotificationPrefs({
                            ...notificationPrefs,
                            [pref.key]: e.target.checked,
                          })
                        }
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-teal-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600" />
                    </label>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <button
                  onClick={saveNotificationPreferences}
                  disabled={saving || !ptsaProfile}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
                >
                  {saving ? t.saving : t.savePreferences}
                </button>
              </div>
            </div>
          )}

          {activeTab === "documents" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.ptsaMeetingMinutes}</h2>
              {documentsError && (
                <p role="alert" className="mb-4 text-sm text-rose-700 dark:text-rose-300">{documentsError}</p>
              )}
              {meetingMinutes.length === 0 && !documentsError ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.noMinutesAvailable}</p>
              ) : (
                <div className="space-y-3">
                  {meetingMinutes.map((minutes) => (
                    <details key={minutes.minutes_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                      <summary className="cursor-pointer font-medium text-slate-900 dark:text-white">
                        {minutes.meeting_title || `${t.ptsaMeetingFallback} #${minutes.meeting_id}`}
                        <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                          {new Date(minutes.created_at).toLocaleDateString(dateLocale)}
                        </span>
                      </summary>
                      <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{minutes.content}</p>
                      {Array.isArray(minutes.action_items) && minutes.action_items.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">{t.actionItemsTitle}</p>
                          <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 dark:text-slate-300">
                            {minutes.action_items.map((item, idx) => (
                              <li key={idx}>
                                {typeof item === "string"
                                  ? item
                                  : `${item.task || t.actionItemDefault}${item.deadline ? ` (${item.deadline})` : ""}`}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </details>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
