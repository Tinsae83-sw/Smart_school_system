"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DEPARTMENT_HEAD_API_BASE as API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";

type DepartmentSettings = {
  settings_id?: number;
  department?: string;
  goals?: string[];
  grading_scale?: Record<string, { min?: number; max?: number } | number>;
  academic_calendar?: {
    current_term?: string;
    deadlines?: { [key: string]: string };
  };
  notification_preferences?: {
    preferences?: Record<string, boolean>;
    methods?: {
      email?: boolean;
      in_app?: boolean;
      sms?: boolean;
    };
  };
  created_at?: string;
  updated_at?: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<DepartmentSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"general" | "grading" | "calendar" | "notifications">("general");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);

  async function fetchSettings() {
    setLoading(true);
    setStatusMessage(null);
    try {
      const token = getToken("DEPARTMENT_HEAD");
      if (!token) {
        router.push("/login");
        return;
      }

      const res = await fetch(`${API_BASE}/settings`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data);
      } else if (res.status === 401 || res.status === 403) {
        router.push("/login");
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage({ type: "error", message: err.error || "Failed to load department settings." });
      }
    } catch (error) {
      console.error("Error fetching settings:", error);
      setStatusMessage({ type: "error", message: "Network error. Please check backend connection." });
    } finally {
      setLoading(false);
    }
  }

  async function saveSettings() {
    if (!settings) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const token = getToken("DEPARTMENT_HEAD");
      if (!token) {
        router.push("/login");
        return;
      }

      const payload: Partial<DepartmentSettings> = {
        goals: Array.isArray(settings.goals) ? settings.goals : [],
        grading_scale: settings.grading_scale || {},
        academic_calendar: settings.academic_calendar || {},
        notification_preferences: settings.notification_preferences || {}
      };

      const res = await fetch(`${API_BASE}/settings`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setSettings(data.settings);
        }
        setStatusMessage({ type: "success", message: "Settings saved successfully" });
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage({ type: "error", message: err.error || "Failed to save department settings." });
      }
    } catch (error) {
      console.error("Error saving settings:", error);
      setStatusMessage({ type: "error", message: "Network error. Please check backend connection." });
    } finally {
      setSaving(false);
    }
  }

  function handleGoalsChange(value: string) {
    setSettings(prev => ({
      ...prev!,
      goals: value.split("\n").filter(g => g.trim())
    }));
  }

  function handleGradeChange(grade: string, value: string) {
    const numVal = parseInt(value, 10);
    if (isNaN(numVal)) return;

    setSettings(prev => {
      const prevScale = prev?.grading_scale || {};
      const currentItem = prevScale[grade];
      const currentObj = typeof currentItem === 'object' && currentItem !== null
        ? currentItem
        : { min: typeof currentItem === 'number' ? currentItem : 0 };

      const newScale = { ...prevScale };
      newScale[grade] = {
        ...currentObj,
        min: numVal
      };

      return {
        ...prev!,
        grading_scale: newScale
      };
    });
  }

  function handleTermChange(term: string) {
    setSettings(prev => ({
      ...prev!,
      academic_calendar: {
        ...(prev?.academic_calendar || {}),
        current_term: term
      }
    }));
  }

  function handleDeadlineChange(label: string, date: string) {
    setSettings(prev => ({
      ...prev!,
      academic_calendar: {
        ...(prev?.academic_calendar || {}),
        deadlines: {
          ...((prev?.academic_calendar?.deadlines as Record<string, string>) || {}),
          [label]: date
        }
      }
    }));
  }

  function handleNotificationPrefChange(id: string, checked: boolean) {
    setSettings(prev => {
      const prevPrefs = prev?.notification_preferences || {};
      const prevPList = prevPrefs.preferences || {};
      return {
        ...prev!,
        notification_preferences: {
          ...prevPrefs,
          preferences: {
            ...prevPList,
            [id]: checked
          }
        }
      };
    });
  }

  function handleNotificationMethodChange(method: "email" | "in_app" | "sms", checked: boolean) {
    setSettings(prev => {
      const prevPrefs = prev?.notification_preferences || {};
      const prevMethods = prevPrefs.methods || {};
      return {
        ...prev!,
        notification_preferences: {
          ...prevPrefs,
          methods: {
            ...prevMethods,
            [method]: checked
          }
        }
      };
    });
  }

  useEffect(() => {
    fetchSettings();
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Department Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Configure department preferences and goals</p>
      </div>

      {statusMessage && (
        <div className={`mb-6 rounded-xl px-4 py-3 text-sm ${
          statusMessage.type === "success"
            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
            : "bg-rose-50 text-rose-800 border border-rose-200"
        }`}>
          {statusMessage.message}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 border-t-transparent" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          {/* Sidebar */}
          <div className="space-y-1">
            {[
              { id: "general", label: "General", icon: "⚙️" },
              { id: "grading", label: "Grading Scale", icon: "📊" },
              { id: "calendar", label: "Academic Calendar", icon: "📅" },
              { id: "notifications", label: "Notifications", icon: "🔔" }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? "bg-orange-50 text-orange-700"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span>{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
            {activeTab === "general" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">General Settings</h2>
                  <p className="mt-1 text-sm text-slate-500">Configure department goals and profile</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Department Name</label>
                  <input
                    type="text"
                    value={settings?.department || ""}
                    disabled
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                  />
                  <p className="mt-1 text-xs text-slate-400">Department name cannot be changed</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Department Goals</label>
                  <textarea
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                    rows={4}
                    placeholder="Enter department goals (one per line)"
                    value={Array.isArray(settings?.goals) ? settings?.goals?.join("\n") || "" : ""}
                    onChange={(e) => handleGoalsChange(e.target.value)}
                  />
                </div>
              </div>
            )}

            {activeTab === "grading" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Grading Scale</h2>
                  <p className="mt-1 text-sm text-slate-500">Configure grading thresholds for your department</p>
                </div>

                <div className="space-y-4">
                  {[
                    { grade: "A", label: "Excellent", defaultMin: 90 },
                    { grade: "B", label: "Good", defaultMin: 80 },
                    { grade: "C", label: "Satisfactory", defaultMin: 70 },
                    { grade: "D", label: "Needs Improvement", defaultMin: 60 },
                    { grade: "F", label: "Fail", defaultMin: 0 }
                  ].map((item) => {
                    const scaleItem = settings?.grading_scale?.[item.grade];
                    const minValue = typeof scaleItem === 'object' && scaleItem !== null
                      ? scaleItem.min
                      : (typeof scaleItem === 'number' ? scaleItem : item.defaultMin);

                    return (
                      <div key={item.grade} className="flex items-center gap-4">
                        <div className="w-16">
                          <span className="inline-flex items-center justify-center rounded-lg bg-slate-100 px-3 py-2 font-bold text-slate-900">
                            {item.grade}
                          </span>
                        </div>
                        <div className="flex-1">
                          <label className="block text-sm font-medium text-slate-700">{item.label}</label>
                          <div className="mt-1 flex items-center gap-2">
                            <input
                              type="number"
                              className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                              value={minValue ?? item.defaultMin}
                              onChange={(e) => handleGradeChange(item.grade, e.target.value)}
                            />
                            <span className="text-sm text-slate-500">- 100%</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === "calendar" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Academic Calendar</h2>
                  <p className="mt-1 text-sm text-slate-500">Set important dates and deadlines for your department</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Current Term</label>
                    <select
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                      value={settings?.academic_calendar?.current_term || "semester1"}
                      onChange={(e) => handleTermChange(e.target.value)}
                    >
                      <option value="semester1">Semester 1</option>
                      <option value="semester2">Semester 2</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Important Deadlines</label>
                    <div className="mt-2 space-y-2">
                      {[
                        { label: "Lesson Plan Submission", dateKey: "lesson_plan_submission" },
                        { label: "Midterm Exam", dateKey: "midterm_exam" },
                        { label: "Final Exam", dateKey: "final_exam" },
                        { label: "Grade Submission", dateKey: "grade_submission" }
                      ].map((deadline) => {
                        const deadlines = (settings?.academic_calendar?.deadlines as Record<string, string>) || {};
                        const savedDate = deadlines[deadline.dateKey] || deadlines[deadline.label] || "";

                        return (
                          <div key={deadline.dateKey} className="flex items-center gap-3">
                            <input
                              type="text"
                              defaultValue={deadline.label}
                              disabled
                              className="w-48 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                            />
                            <input
                              type="date"
                              value={savedDate}
                              onChange={(e) => handleDeadlineChange(deadline.dateKey, e.target.value)}
                              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "notifications" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Notification Preferences</h2>
                  <p className="mt-1 text-sm text-slate-500">Choose which alerts you want to receive</p>
                </div>

                <div className="space-y-4">
                  {[
                    { id: "lesson_plans", label: "Lesson Plan Submissions", description: "Get notified when teachers submit lesson plans" },
                    { id: "exam_approvals", label: "Exam Approvals", description: "Get notified when exams need approval" },
                    { id: "resource_requests", label: "Resource Requests", description: "Get notified about resource request status" },
                    { id: "teacher_leave", label: "Teacher Leave Requests", description: "Get notified when teachers request leave" },
                    { id: "intervention_alerts", label: "Intervention Alerts", description: "Get notified about student intervention needs" },
                    { id: "meeting_reminders", label: "Meeting Reminders", description: "Get reminded about upcoming department meetings" }
                  ].map((pref) => {
                    const prefs = settings?.notification_preferences?.preferences || {};
                    const isChecked = prefs[pref.id] !== undefined ? Boolean(prefs[pref.id]) : true;

                    return (
                      <div key={pref.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
                        <input
                          type="checkbox"
                          id={pref.id}
                          checked={isChecked}
                          onChange={(e) => handleNotificationPrefChange(pref.id, e.target.checked)}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                        />
                        <div className="flex-1">
                          <label htmlFor={pref.id} className="block text-sm font-medium text-slate-900 cursor-pointer">
                            {pref.label}
                          </label>
                          <p className="mt-1 text-xs text-slate-500">{pref.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Notification Method</label>
                  <div className="mt-2 flex gap-4">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings?.notification_preferences?.methods?.email !== false}
                        onChange={(e) => handleNotificationMethodChange("email", e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-orange-600"
                      />
                      <span className="text-sm text-slate-700">Email</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings?.notification_preferences?.methods?.in_app !== false}
                        onChange={(e) => handleNotificationMethodChange("in_app", e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-orange-600"
                      />
                      <span className="text-sm text-slate-700">In-App</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(settings?.notification_preferences?.methods?.sms)}
                        onChange={(e) => handleNotificationMethodChange("sms", e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-orange-600"
                      />
                      <span className="text-sm text-slate-700">SMS</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-6 border-t border-slate-200">
              <button
                onClick={saveSettings}
                disabled={saving}
                className="rounded-xl bg-orange-600 px-6 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
