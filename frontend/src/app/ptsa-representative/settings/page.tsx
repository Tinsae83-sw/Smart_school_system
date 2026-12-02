"use client";

import { useEffect, useState } from "react";
import { PTSA_API_BASE as API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";

type UserProfile = {
  user_id: number;
  full_name: string;
  email: string;
  phone_number: string | null;
  profile_picture_url?: string;
  preferred_language: string;
};

type PTSAProfile = {
  ptsa_rep_id: number;
  position: string;
  term_start: string | null;
  term_end: string | null;
  notification_preferences: NotificationPreferences;
};

type NotificationPreferences = {
  email_notifications: boolean;
  sms_notifications: boolean;
  in_app_notifications: boolean;
  meeting_reminders: boolean;
  announcement_alerts: boolean;
  grievance_updates: boolean;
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
  action_items: string[];
  created_at: string;
};

function formatDateInput(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

function getSettingsHeaders(includeJson = false): Record<string, string> {
  const token = getToken("PTSA_REPRESENTATIVE");
  return {
    ...(includeJson && { "Content-Type": "application/json" }),
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

export default function SettingsPage() {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [ptsaProfile, setPTSAProfile] = useState<PTSAProfile | null>(null);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [meetingMinutes, setMeetingMinutes] = useState<MeetingMinutes[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [loadError, setLoadError] = useState("");
  const [ptsaProfileError, setPTSAProfileError] = useState("");
  const [documentsError, setDocumentsError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadSettingsData() {
      setLoading(true);
      setLoadError("");
      setPTSAProfileError("");
      setDocumentsError("");

      try {
        const [userRes, ptsaRes, minutesRes] = await Promise.all([
          fetch(`${API_BASE}/settings/profile`, { headers: getSettingsHeaders() }),
          fetch(`${API_BASE}/settings/ptsa-profile`, { headers: getSettingsHeaders() }),
          fetch(`${API_BASE}/meetings/minutes`, { headers: getSettingsHeaders() }),
        ]);

        if (!userRes.ok) {
          throw new Error(`Account profile request failed (${userRes.status})`);
        }
        const user: UserProfile = await userRes.json();
        if (cancelled) return;
        setUserProfile(user);

        if (ptsaRes.ok) {
          const profile: PTSAProfile = await ptsaRes.json();
          if (!cancelled) {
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
          }
        } else if (!cancelled) {
          setPTSAProfileError(`Unable to load PTSA profile (${ptsaRes.status}).`);
        }

        if (minutesRes.ok) {
          const minutes: MeetingMinutes[] = await minutesRes.json();
          if (!cancelled) setMeetingMinutes(minutes);
        } else if (!cancelled) {
          setDocumentsError(`Unable to load meeting minutes (${minutesRes.status}).`);
        }
      } catch (error) {
        console.error("Error loading PTSA settings:", error);
        if (!cancelled) setLoadError("Unable to load your settings from the database. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadSettingsData();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveUserProfile() {
    if (!userProfile) return;
    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const response = await fetch(`${API_BASE}/settings/profile`, {
        method: "PUT",
        headers: getSettingsHeaders(true),
        body: JSON.stringify(userProfile),
      });
      if (!response.ok) throw new Error(`Profile update failed (${response.status})`);
      setUserProfile(await response.json());
      setSaveMessage("Profile updated successfully.");
    } catch (error) {
      console.error("Error updating profile:", error);
      setSaveError("Failed to update profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function savePTSAProfile() {
    if (!ptsaProfile) return;
    setSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const response = await fetch(`${API_BASE}/settings/ptsa-profile`, {
        method: "PUT",
        headers: getSettingsHeaders(true),
        body: JSON.stringify(ptsaProfile),
      });
      if (!response.ok) throw new Error(`PTSA profile update failed (${response.status})`);
      const profile: PTSAProfile = await response.json();
      setPTSAProfile({
        ...profile,
        term_start: formatDateInput(profile.term_start),
        term_end: formatDateInput(profile.term_end),
      });
      setSaveMessage("PTSA profile updated successfully.");
    } catch (error) {
      console.error("Error updating PTSA profile:", error);
      setSaveError("Failed to update PTSA profile. Please try again.");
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
      const response = await fetch(`${API_BASE}/settings/ptsa-profile`, {
        method: "PUT",
        headers: getSettingsHeaders(true),
        body: JSON.stringify({ notification_preferences: notificationPrefs }),
      });
      if (!response.ok) throw new Error(`Notification preference update failed (${response.status})`);
      const profile: PTSAProfile = await response.json();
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
      setSaveMessage("Notification preferences saved to your account.");
    } catch (error) {
      console.error("Error saving notification preferences:", error);
      setSaveError("Failed to save notification preferences. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings & Profile</h1>
        <p className="text-sm text-slate-500 mt-1">Manage your account and PTSA settings</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {saveError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {saveError}
        </div>
      )}
      {saveMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {saveMessage}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("profile")}
          className={`px-4 py-2 text-sm font-medium transition ${
            activeTab === "profile"
              ? "border-b-2 border-teal-600 text-teal-600"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Personal Profile
        </button>
        <button
          onClick={() => setActiveTab("ptsa")}
          className={`px-4 py-2 text-sm font-medium transition ${
            activeTab === "ptsa"
              ? "border-b-2 border-teal-600 text-teal-600"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          PTSA Profile
        </button>
        <button
          onClick={() => setActiveTab("notifications")}
          className={`px-4 py-2 text-sm font-medium transition ${
            activeTab === "notifications"
              ? "border-b-2 border-teal-600 text-teal-600"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Notifications
        </button>
        <button
          onClick={() => setActiveTab("documents")}
          className={`px-4 py-2 text-sm font-medium transition ${
            activeTab === "documents"
              ? "border-b-2 border-teal-600 text-teal-600"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Documents
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500">Loading settings...</div>
        </div>
      ) : (
        <>
          {activeTab === "profile" && userProfile && (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Personal Profile</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={userProfile.full_name}
                    onChange={(e) => setUserProfile({...userProfile, full_name: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={userProfile.email}
                    onChange={(e) => setUserProfile({...userProfile, email: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={userProfile.phone_number || ""}
                    onChange={(e) => setUserProfile({...userProfile, phone_number: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Preferred Language</label>
                  <select
                    value={userProfile.preferred_language}
                    onChange={(e) => setUserProfile({...userProfile, preferred_language: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  >
                    <option value="en">English</option>
                    <option value="am">Amharic</option>
                    <option value="or">Oromo</option>
                    <option value="ti">Tigrinya</option>
                  </select>
                </div>
              </div>
              <div className="mt-4">
                <button
                  onClick={saveUserProfile}
                  disabled={saving}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "ptsa" && ptsaProfile && (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">PTSA Group Profile</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Position</label>
                  <input
                    type="text"
                    value={ptsaProfile.position || ""}
                    onChange={(e) => setPTSAProfile({...ptsaProfile, position: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Term Start</label>
                  <input
                    type="date"
                    value={ptsaProfile.term_start ? new Date(ptsaProfile.term_start).toISOString().split('T')[0] : ""}
                    onChange={(e) => setPTSAProfile({...ptsaProfile, term_start: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Term End</label>
                  <input
                    type="date"
                    value={ptsaProfile.term_end ? new Date(ptsaProfile.term_end).toISOString().split('T')[0] : ""}
                    onChange={(e) => setPTSAProfile({...ptsaProfile, term_end: e.target.value})}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  />
                </div>
              </div>
              <div className="mt-4">
                <button
                  onClick={savePTSAProfile}
                  disabled={saving}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "ptsa" && ptsaProfileError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {ptsaProfileError} Contact the school administrator if your PTSA representative record is missing.
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Notification Preferences</h2>
              {!ptsaProfile && (
                <p role="alert" className="mb-4 text-sm text-red-700">
                  Notification preferences are unavailable because your PTSA profile could not be loaded.
                </p>
              )}
              <div className="space-y-4">
                {[
                  { key: "email_notifications", label: "Email Notifications" },
                  { key: "sms_notifications", label: "SMS Notifications" },
                  { key: "in_app_notifications", label: "In-App Notifications" },
                  { key: "meeting_reminders", label: "Meeting Reminders" },
                  { key: "announcement_alerts", label: "Announcement Alerts" },
                  { key: "grievance_updates", label: "Grievance Updates" },
                ].map((pref) => (
                  <div key={pref.key} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl">
                    <div>
                      <p className="font-medium text-slate-900 text-sm">{pref.label}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {pref.key === "email_notifications" && "Receive notifications via email"}
                        {pref.key === "sms_notifications" && "Receive notifications via SMS"}
                        {pref.key === "in_app_notifications" && "Receive notifications in the app"}
                        {pref.key === "meeting_reminders" && "Get reminded about upcoming PTSA meetings"}
                        {pref.key === "announcement_alerts" && "Get alerts for new school announcements"}
                        {pref.key === "grievance_updates" && "Get updates on grievance resolutions"}
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notificationPrefs[pref.key as keyof NotificationPreferences]}
                        disabled={!ptsaProfile}
                        onChange={(e) => setNotificationPrefs({
                          ...notificationPrefs,
                          [pref.key]: e.target.checked
                        })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-teal-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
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
                  {saving ? "Saving..." : "Save Preferences"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "documents" && (
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">PTSA Meeting Minutes</h2>
              {documentsError && (
                <p role="alert" className="mb-4 text-sm text-red-700">{documentsError}</p>
              )}
              {meetingMinutes.length === 0 && !documentsError ? (
                <p className="text-sm text-slate-500">No meeting minutes are available.</p>
              ) : (
                <div className="space-y-3">
                  {meetingMinutes.map((minutes) => (
                    <details key={minutes.minutes_id} className="rounded-xl border border-slate-200 p-4">
                      <summary className="cursor-pointer font-medium text-slate-900">
                        {minutes.meeting_title || `PTSA Meeting ${minutes.meeting_id}`}
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          {new Date(minutes.created_at).toLocaleDateString()}
                        </span>
                      </summary>
                      <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{minutes.content}</p>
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
