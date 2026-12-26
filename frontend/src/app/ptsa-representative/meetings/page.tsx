"use client";

import { useCallback, useEffect, useState } from "react";
import { ptsaFetch } from "@/lib/api";
import { toast } from "@/components/Toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Meeting = {
  meeting_id: number;
  title: string;
  description: string;
  date: string;
  time: string;
  location: string;
  meeting_type: string;
  meeting_link: string | null;
  agenda: string[];
  status: string;
  created_at: string;
};

type MeetingMinutes = {
  minutes_id: number;
  meeting_id: number;
  content: string;
  action_items: Array<string | { task?: string; deadline?: string; assigned_to?: string }>;
  created_at: string;
};

const STATUS_STYLES: Record<string, string> = {
  Upcoming: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  Completed: "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  Cancelled: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  SCHEDULED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  APPROVED: "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  CANCELLED: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
};

const ONLINE_LINK_MARKER = "Online meeting link: ";

function buildOnlineLink(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `https://meet.jit.si/SmartSchoolPTSA-${Date.now().toString(36)}-${hex}`;
}

// The old server sends the time string straight to a date-time column.
// A full date-time string works there and on the new server.
function toServerTime(time: string): string {
  const [rawHours = "0", rawMinutes = "0"] = time.split(":");
  const hours = rawHours.padStart(2, "0");
  const minutes = rawMinutes.padStart(2, "0");
  return `1970-01-01T${hours}:${minutes}:00.000Z`;
}

function displayTime(time: string): string {
  const match = String(time || "").match(/T(\d{2}:\d{2})/);
  return match ? match[1] : String(time || "");
}

// The old server has no meeting_type and meeting_link fields.
// The online link is kept at the end of the description so it works on both servers.
function normalizeMeeting(raw: Meeting): Meeting {
  const description = String(raw.description || "");
  const markerIndex = description.indexOf(ONLINE_LINK_MARKER);
  const markerLink = markerIndex === -1
    ? ""
    : (description.slice(markerIndex + ONLINE_LINK_MARKER.length).trim().split(/\s/)[0] || "");
  const cleanDescription = markerIndex === -1 ? description : description.slice(0, markerIndex).trim();
  const meetingType = raw.meeting_type || (markerLink ? "ONLINE" : "IN_PERSON");
  return {
    ...raw,
    description: cleanDescription,
    time: displayTime(raw.time),
    meeting_type: meetingType,
    meeting_link: raw.meeting_link || markerLink || null,
    agenda: Array.isArray(raw.agenda) ? raw.agenda : [],
  };
}

export default function MeetingsPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [minutes, setMinutes] = useState<MeetingMinutes[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [uploadingMinutes, setUploadingMinutes] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: "meeting" | "minutes"; id: number } | null>(null);

  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [showMinutesForm, setShowMinutesForm] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<number | null>(null);
  const [newMeeting, setNewMeeting] = useState({
    title: "",
    description: "",
    date: "",
    time: "",
    location: "",
    meeting_type: "IN_PERSON",
    meeting_link: "",
    agenda: "",
  });
  const [newMinutes, setNewMinutes] = useState({ content: "", action_items: "" });
  const [meetingErrors, setMeetingErrors] = useState<Record<string, string>>({});
  const [minutesErrors, setMinutesErrors] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [meetingsRes, minutesRes] = await Promise.all([
        ptsaFetch("/meetings/all"),
        ptsaFetch("/meetings/minutes"),
      ]);
      if (!meetingsRes.ok || !minutesRes.ok) {
        setLoadError("Unable to load some meeting records.");
      }
      if (meetingsRes.ok) {
        const list = await meetingsRes.json();
        setMeetings((Array.isArray(list) ? list : []).map(normalizeMeeting));
      }
      if (minutesRes.ok) setMinutes(await minutesRes.json());
    } catch (error) {
      console.error("Error loading meeting data:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function scheduleMeeting() {
    const rules: ValidationRules = {
      title: [v.required("Title"), v.maxLength(200, "Title")],
      description: [v.maxLength(1000, "Description")],
      date: [v.required("Date"), v.date("Date")],
      time: [v.required("Time")],
      location: [v.maxLength(200, "Location")],
      meeting_type: [v.enum(["IN_PERSON", "ONLINE"], "Meeting type")],
      meeting_link: [
        v.maxLength(500, "Meeting link"),
        (value) => {
          const s = typeof value === "string" ? value.trim() : "";
          if (!s) return null;
          try {
            new URL(s);
            return null;
          } catch {
            return "Enter a valid URL.";
          }
        },
      ],
      agenda: [v.maxLength(2000, "Agenda")],
    };
    const { isValid, errors } = validateForm(newMeeting, rules);
    if (!isValid) {
      setMeetingErrors(errors);
      toast.error(t.fillRequired);
      return;
    }
    setMeetingErrors({});
    setScheduling(true);
    try {
      const meetingType = newMeeting.meeting_type === "ONLINE" ? "ONLINE" : "IN_PERSON";
      const onlineLink = meetingType === "ONLINE"
        ? (newMeeting.meeting_link.trim() || buildOnlineLink())
        : "";
      const cleanDescription = newMeeting.description.trim();
      const description = meetingType === "ONLINE"
        ? `${cleanDescription}${cleanDescription ? "\n" : ""}${ONLINE_LINK_MARKER}${onlineLink}`
        : cleanDescription;
      const res = await ptsaFetch("/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newMeeting,
          title: newMeeting.title.trim(),
          description,
          time: toServerTime(newMeeting.time),
          location: meetingType === "ONLINE"
            ? (newMeeting.location.trim() || "Online")
            : newMeeting.location.trim(),
          meeting_type: meetingType,
          meeting_link: onlineLink || null,
          agenda: newMeeting.agenda.split("\n").map((i) => i.trim()).filter(Boolean),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error || `Server error ${res.status}`);
      }
      setNewMeeting({
        title: "",
        description: "",
        date: "",
        time: "",
        location: "",
        meeting_type: "IN_PERSON",
        meeting_link: "",
        agenda: "",
      });
      setMeetingErrors({});
      setShowScheduleForm(false);
      const savedLink = body?.meeting_link || onlineLink;
      toast.success(
        savedLink
          ? t.meetingScheduledLink.replace("{link}", savedLink)
          : t.meetingScheduled
      );
      await loadData();
    } catch (error) {
      console.error("Error scheduling meeting:", error);
      const reason = error instanceof Error && error.message ? error.message : "";
      toast.error(reason ? `${t.meetingScheduleFail}: ${reason}` : t.meetingScheduleFail);
    } finally {
      setScheduling(false);
    }
  }

  async function uploadMinutes() {
    const rules: ValidationRules = {
      meeting_id: [
        (value) => (typeof value === "number" && value > 0 ? null : "Please select a meeting first."),
      ],
      content: [v.required("Minutes content"), v.maxLength(5000, "Minutes content")],
      action_items: [v.maxLength(3000, "Action items")],
    };
    const { isValid, errors } = validateForm(
      { meeting_id: selectedMeeting ?? 0, content: newMinutes.content, action_items: newMinutes.action_items },
      rules
    );
    if (!isValid) {
      setMinutesErrors(errors);
      toast.error(t.minutesRequired);
      return;
    }
    setMinutesErrors({});
    setUploadingMinutes(true);
    try {
      const res = await ptsaFetch("/meetings/minutes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meeting_id: selectedMeeting,
          content: newMinutes.content.trim(),
          action_items: newMinutes.action_items.split("\n").map((i) => i.trim()).filter(Boolean),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || t.minutesUploadFail);
      setNewMinutes({ content: "", action_items: "" });
      setMinutesErrors({});
      setShowMinutesForm(false);
      setSelectedMeeting(null);
      toast.success("Meeting minutes saved.");
      await loadData();
    } catch (error) {
      console.error("Error uploading minutes:", error);
      toast.error(error instanceof Error ? error.message : t.minutesUploadFail);
    } finally {
      setUploadingMinutes(false);
    }
  }

  async function sendInvitations(meetingId: number) {
    setBusyId(meetingId);
    try {
      const res = await ptsaFetch(`/meetings/${meetingId}/invite`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body?.error || t.invitationsFail);
        return;
      }
      if (typeof body?.recipients !== "number") {
        toast.error(t.invitationsOldServer);
        return;
      }
      toast.success(body?.message || t.invitationsSent);
    } catch (error) {
      console.error("Error sending invitations:", error);
      toast.error(t.invitationsSendFail);
    } finally {
      setBusyId(null);
    }
  }

  async function updateStatus(meetingId: number, status: "COMPLETED" | "CANCELLED" | "SCHEDULED") {
    setBusyId(meetingId);
    try {
      const res = await ptsaFetch(`/meetings/${meetingId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body?.error || t.requestFailed);
        return;
      }
      await loadData();
      toast.success("Meeting status updated.");
    } catch {
      toast.error(t.requestFailed);
    } finally {
      setBusyId(null);
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return;
    const { type, id } = confirmDelete;
    try {
      const endpoint = type === "meeting" ? `/meetings/${id}` : `/meetings/minutes/${id}`;
      const res = await ptsaFetch(endpoint, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error || (type === "meeting" ? t.deleteMeetingFail : t.deleteMinutesFail));
      }
      setConfirmDelete(null);
      await loadData();
      toast.success(type === "meeting" ? "Meeting deleted." : "Minutes deleted.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : type === "meeting"
          ? t.deleteMeetingFail
          : t.deleteMinutesFail
      );
    }
  }

  function openMinutesForm(meetingId: number, existing?: MeetingMinutes) {
    setSelectedMeeting(meetingId);
    if (existing) {
      setNewMinutes({
        content: existing.content || "",
        action_items: (existing.action_items || [])
          .map((i) => (typeof i === "string" ? i : i.task || ""))
          .filter(Boolean)
          .join("\n"),
      });
    } else {
      setNewMinutes({ content: "", action_items: "" });
    }
    setShowMinutesForm(true);
  }

  const minutesByMeeting = minutes.reduce<Record<number, MeetingMinutes[]>>((acc, m) => {
    (acc[m.meeting_id] ||= []).push(m);
    return acc;
  }, {});

  function meetingStatusLabel(status: string): string {
    if (status === "Upcoming" || status === "SCHEDULED") return t.statusUpcoming;
    if (status === "Completed" || status === "COMPLETED") return t.statusCompleted;
    if (status === "Cancelled" || status === "CANCELLED") return t.statusCancelled;
    return status;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.meetTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.meetSubtitle}</p>
        </div>
        <button
          onClick={() => setShowScheduleForm((v) => !v)}
          className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
        >
          {showScheduleForm ? t.cancel : t.scheduleMeeting}
        </button>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-900/20 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadData} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {showScheduleForm && (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.newMeetingTitle}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.titleRequired}</label>
              <input
                type="text"
                value={newMeeting.title}
                onChange={(e) => setNewMeeting({ ...newMeeting, title: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${meetingErrors.title ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                placeholder={t.meetingTitlePlaceholder}
              />
              {meetingErrors.title && <p className="mt-1 text-xs text-red-600">{meetingErrors.title}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.dateLabel} *</label>
              <input
                type="date"
                value={newMeeting.date}
                onChange={(e) => setNewMeeting({ ...newMeeting, date: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${meetingErrors.date ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
              />
              {meetingErrors.date && <p className="mt-1 text-xs text-red-600">{meetingErrors.date}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.timeLabel} *</label>
              <input
                type="time"
                value={newMeeting.time}
                onChange={(e) => setNewMeeting({ ...newMeeting, time: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${meetingErrors.time ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
              />
              {meetingErrors.time && <p className="mt-1 text-xs text-red-600">{meetingErrors.time}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.meetingTypeLabel}</label>
              <select
                value={newMeeting.meeting_type}
                onChange={(e) => setNewMeeting({ ...newMeeting, meeting_type: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                <option value="IN_PERSON">{t.inPerson}</option>
                <option value="ONLINE">{t.online}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                {newMeeting.meeting_type === "ONLINE" ? t.locationOptional : t.locationLabel}
              </label>
              <input
                type="text"
                value={newMeeting.location}
                onChange={(e) => setNewMeeting({ ...newMeeting, location: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                placeholder={newMeeting.meeting_type === "ONLINE" ? t.online : t.meetingLocationPlaceholder}
              />
            </div>
            {newMeeting.meeting_type === "ONLINE" && (
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.meetingLinkLabel}</label>
                <input
                  type="url"
                  value={newMeeting.meeting_link}
                  onChange={(e) => setNewMeeting({ ...newMeeting, meeting_link: e.target.value })}
                  className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none ${meetingErrors.meeting_link ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                  placeholder={t.linkPlaceholder}
                />
                {meetingErrors.meeting_link && <p className="mt-1 text-xs text-red-600">{meetingErrors.meeting_link}</p>}
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.linkHint}</p>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.description}</label>
              <textarea
                value={newMeeting.description}
                onChange={(e) => setNewMeeting({ ...newMeeting, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={2}
                placeholder={t.meetingDescPlaceholder}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.agendaLabel}</label>
              <textarea
                value={newMeeting.agenda}
                onChange={(e) => setNewMeeting({ ...newMeeting, agenda: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={4}
                placeholder={t.agendaItemsPlaceholder}
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={scheduleMeeting}
              disabled={scheduling}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {scheduling ? t.saving : t.scheduleMeeting}
            </button>
          </div>
        </div>
      )}

      {showMinutesForm && selectedMeeting && (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
            {t.uploadMinutesTitle} — {meetings.find((m) => m.meeting_id === selectedMeeting)?.title}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.minutesContentLabel}</label>
              <textarea
                value={newMinutes.content}
                onChange={(e) => setNewMinutes({ ...newMinutes, content: e.target.value })}
                className={`w-full rounded-xl border bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:ring-2 outline-none resize-none ${minutesErrors.content ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-slate-200 dark:border-slate-600 focus:border-teal-500 focus:ring-teal-200"}`}
                rows={6}
                placeholder={t.minutesPlaceholder}
              />
              {minutesErrors.content && <p className="mt-1 text-xs text-red-600">{minutesErrors.content}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.actionItemsLabel}</label>
              <textarea
                value={newMinutes.action_items}
                onChange={(e) => setNewMinutes({ ...newMinutes, action_items: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={3}
                placeholder={t.actionItemsPlaceholder}
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={uploadMinutes}
              disabled={uploadingMinutes}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50 transition"
            >
              {uploadingMinutes ? t.saving : t.uploadMinutes}
            </button>
            <button
              onClick={() => {
                setShowMinutesForm(false);
                setSelectedMeeting(null);
              }}
              disabled={uploadingMinutes}
              className="rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-600 transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500 dark:text-slate-400">{t.loadingMeetings}</div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.meetingsListTitle}</h2>
          <div className="space-y-3">
            {meetings.map((meeting) => {
              const meetingMinutes = minutesByMeeting[meeting.meeting_id] || [];
              return (
                <div key={meeting.meeting_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{meeting.title}</p>
                      {meeting.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{meeting.description}</p>
                      )}
                      <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400">
                        <span>{new Date(meeting.date).toLocaleDateString(dateLocale)}</span>
                        <span>{meeting.time}</span>
                        {meeting.location && <span>{meeting.location}</span>}
                        <span>{meeting.meeting_type === "ONLINE" ? t.online : t.inPerson}</span>
                      </div>
                      {meeting.meeting_type === "ONLINE" && meeting.meeting_link && (
                        <a
                          href={meeting.meeting_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-block text-xs font-medium text-teal-700 dark:text-teal-400 underline break-all"
                        >
                          {t.joinOnline}: {meeting.meeting_link}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[meeting.status] || "bg-slate-100 text-slate-700"}`}>
                        {meetingStatusLabel(meeting.status)}
                      </span>
                      <button
                        disabled={busyId === meeting.meeting_id}
                        onClick={() => sendInvitations(meeting.meeting_id)}
                        className="rounded-lg bg-teal-50 dark:bg-teal-900/30 px-3 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100 disabled:opacity-50 transition"
                      >
                        {t.sendInvites}
                      </button>
                      <button
                        onClick={() => openMinutesForm(meeting.meeting_id, meetingMinutes[0])}
                        className="rounded-lg bg-teal-50 dark:bg-teal-900/30 px-3 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100 transition"
                      >
                        {meetingMinutes.length > 0 ? "Edit Minutes" : t.addMinutes}
                      </button>
                      {meeting.status === "Upcoming" && (
                        <button
                          disabled={busyId === meeting.meeting_id}
                          onClick={() => updateStatus(meeting.meeting_id, "COMPLETED")}
                          className="rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 disabled:opacity-50 transition"
                        >
                          Mark Completed
                        </button>
                      )}
                      <button
                        disabled={busyId === meeting.meeting_id}
                        onClick={() => setConfirmDelete({ type: "meeting", id: meeting.meeting_id })}
                        className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-3 py-1 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 transition"
                      >
                        {t.delete}
                      </button>
                    </div>
                  </div>

                  {meeting.agenda.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white mb-1">{t.agendaTitle}</p>
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {meeting.agenda.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {meetingMinutes.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 space-y-2">
                      {meetingMinutes.map((m) => (
                        <div key={m.minutes_id} className="rounded-lg bg-slate-50 dark:bg-slate-900/50 p-3">
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              {t.minutesTitle} — {new Date(m.created_at).toLocaleDateString(dateLocale)}
                            </p>
                            <button
                              onClick={() => setConfirmDelete({ type: "minutes", id: m.minutes_id })}
                              className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-800 font-medium"
                            >
                              {t.delete}
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{m.content}</p>
                          {m.action_items.length > 0 && (
                            <div className="mt-2">
                              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">{t.actionItemsTitle}</p>
                              <ul className="list-disc list-inside space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                                {m.action_items.map((item, i) => (
                                  <li key={i}>
                                    {typeof item === "string"
                                      ? item
                                      : `${item.task || t.actionItemDefault}${item.deadline ? ` — ${t.dueLabel} ${item.deadline}` : ""}${item.assigned_to ? ` (${item.assigned_to})` : ""}`}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {meetings.length === 0 && (
              <p className="text-sm text-slate-400">{t.noMeetings}</p>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {confirmDelete.type === "meeting" ? "Delete meeting?" : "Delete minutes?"}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {confirmDelete.type === "meeting" ? t.deleteMeetingConfirm : t.deleteMinutesConfirm}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t.cancel}
              </button>
              <button
                onClick={executeDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
