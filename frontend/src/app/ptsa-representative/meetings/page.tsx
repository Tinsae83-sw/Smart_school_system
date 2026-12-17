"use client";

import { useEffect, useState } from "react";
import { PTSA_API_BASE as API_BASE } from "@/lib/api";
import { getAuthenticatedRole, getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";

function ptsaFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const role = getAuthenticatedRole();
  const token = role ? getToken(role) : null;
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  return fetch(`${API_BASE}${endpoint}`, { ...options, headers });
}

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
  Upcoming: "bg-emerald-50 text-emerald-700",
  Completed: "bg-blue-50 text-blue-700",
  SCHEDULED: "bg-emerald-50 text-emerald-700",
  APPROVED: "bg-teal-50 text-teal-700",
  CANCELLED: "bg-rose-50 text-rose-700",
};

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [minutes, setMinutes] = useState<MeetingMinutes[]>([]);
  const [loading, setLoading] = useState(true);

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

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [meetingsRes, minutesRes] = await Promise.all([
        ptsaFetch(`/meetings/all`),
        ptsaFetch(`/meetings/minutes`),
      ]);
      if (meetingsRes.ok) setMeetings(await meetingsRes.json());
      if (minutesRes.ok) setMinutes(await minutesRes.json());
    } catch (error) {
      console.error("Error loading meeting data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function scheduleMeeting() {
    if (!newMeeting.title || !newMeeting.date || !newMeeting.time) {
      toast.error("Please fill in all required fields.");
      return;
    }
    try {
      const res = await ptsaFetch(`/meetings`, {
        method: "POST",
        body: JSON.stringify({
          ...newMeeting,
          agenda: newMeeting.agenda.split("\n").filter((i) => i.trim()),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Server error ${res.status}`);
      }
      const saved = await res.json();
      setNewMeeting({ title: "", description: "", date: "", time: "", location: "", meeting_type: "IN_PERSON", meeting_link: "", agenda: "" });
      setShowScheduleForm(false);
      toast.success(saved?.meeting_link ? `Meeting scheduled. Online link: ${saved.meeting_link}` : "Meeting scheduled.");
      loadData();
    } catch (error) {
      console.error("Error scheduling meeting:", error);
      const reason = error instanceof Error && error.message ? error.message : "";
      toast.error(reason ? `Failed to schedule meeting: ${reason}` : "Failed to schedule meeting. Please try again.");
    }
  }

  async function uploadMinutes() {
    if (!selectedMeeting || !newMinutes.content) {
      toast.error("Please select a meeting and provide minutes content.");
      return;
    }
    try {
      const res = await ptsaFetch(`/meetings/minutes`, {
        method: "POST",
        body: JSON.stringify({
          meeting_id: selectedMeeting,
          content: newMinutes.content,
          action_items: newMinutes.action_items.split("\n").filter((i) => i.trim()),
        }),
      });
      if (!res.ok) throw new Error("Failed to upload minutes");
      setNewMinutes({ content: "", action_items: "" });
      setShowMinutesForm(false);
      setSelectedMeeting(null);
      loadData();
    } catch (error) {
      console.error("Error uploading minutes:", error);
      toast.error("Failed to upload minutes. Please try again.");
    }
  }

  async function sendInvitations(meetingId: number) {
    try {
      const res = await ptsaFetch(`/meetings/${meetingId}/invite`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body?.error || "Failed to send invitations.");
        return;
      }
      toast.success(body?.message || "Invitations sent successfully!");
    } catch (error) {
      console.error("Error sending invitations:", error);
      toast.error("Failed to send invitations. Please try again.");
    }
  }

  async function deleteMeeting(meetingId: number) {
    if (!confirm("Are you sure you want to delete this meeting? This will also delete its minutes.")) return;
    try {
      const res = await ptsaFetch(`/meetings/${meetingId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete meeting");
      loadData();
    } catch (error) {
      console.error("Error deleting meeting:", error);
      toast.error("Failed to delete meeting. Please try again.");
    }
  }

  async function deleteMinutes(minutesId: number) {
    if (!confirm("Are you sure you want to delete these minutes?")) return;
    try {
      const res = await ptsaFetch(`/meetings/minutes/${minutesId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete minutes");
      loadData();
    } catch (error) {
      console.error("Error deleting minutes:", error);
      toast.error("Failed to delete minutes. Please try again.");
    }
  }

  function openMinutesForm(meetingId: number) {
    setSelectedMeeting(meetingId);
    setShowMinutesForm(true);
  }

  const minutesByMeeting = minutes.reduce<Record<number, MeetingMinutes[]>>((acc, m) => {
    (acc[m.meeting_id] ||= []).push(m);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">PTSA Meetings</h1>
          <p className="text-sm text-slate-500 mt-1">Schedule and manage PTSA meetings</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowScheduleForm((v) => !v)}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
          >
            {showScheduleForm ? "Cancel" : "Schedule Meeting"}
          </button>
        </div>
      </div>

      {showScheduleForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Schedule New Meeting</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Title *</label>
              <input
                type="text"
                value={newMeeting.title}
                onChange={(e) => setNewMeeting({ ...newMeeting, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                placeholder="Meeting title"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                value={newMeeting.date}
                onChange={(e) => setNewMeeting({ ...newMeeting, date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Time *</label>
              <input
                type="time"
                value={newMeeting.time}
                onChange={(e) => setNewMeeting({ ...newMeeting, time: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Meeting type</label>
              <select
                value={newMeeting.meeting_type}
                onChange={(e) => setNewMeeting({ ...newMeeting, meeting_type: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
              >
                <option value="IN_PERSON">In person</option>
                <option value="ONLINE">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {newMeeting.meeting_type === "ONLINE" ? "Location (optional)" : "Location"}
              </label>
              <input
                type="text"
                value={newMeeting.location}
                onChange={(e) => setNewMeeting({ ...newMeeting, location: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                placeholder={newMeeting.meeting_type === "ONLINE" ? "e.g. Online" : "Meeting location"}
              />
            </div>
            {newMeeting.meeting_type === "ONLINE" && (
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Meeting link</label>
                <input
                  type="url"
                  value={newMeeting.meeting_link}
                  onChange={(e) => setNewMeeting({ ...newMeeting, meeting_link: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                  placeholder="Leave empty to create a free online room link"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Leave empty and the system creates a real online room link for you.
                </p>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                value={newMeeting.description}
                onChange={(e) => setNewMeeting({ ...newMeeting, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={2}
                placeholder="Meeting description"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Agenda (one item per line)</label>
              <textarea
                value={newMeeting.agenda}
                onChange={(e) => setNewMeeting({ ...newMeeting, agenda: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={4}
                placeholder="Agenda items..."
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={scheduleMeeting}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
            >
              Schedule Meeting
            </button>
          </div>
        </div>
      )}

      {showMinutesForm && selectedMeeting && (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">
            Upload Minutes — {meetings.find((m) => m.meeting_id === selectedMeeting)?.title}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Minutes Content *</label>
              <textarea
                value={newMinutes.content}
                onChange={(e) => setNewMinutes({ ...newMinutes, content: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={6}
                placeholder="Meeting minutes content..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Action Items (one per line)</label>
              <textarea
                value={newMinutes.action_items}
                onChange={(e) => setNewMinutes({ ...newMinutes, action_items: e.target.value })}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none resize-none"
                rows={3}
                placeholder="Action items..."
              />
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={uploadMinutes}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
            >
              Upload Minutes
            </button>
            <button
              onClick={() => { setShowMinutesForm(false); setSelectedMeeting(null); }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="text-slate-500">Loading meetings...</div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Meetings</h2>
          <div className="space-y-3">
            {meetings.map((meeting) => {
              const meetingMinutes = minutesByMeeting[meeting.meeting_id] || [];
              return (
                <div key={meeting.meeting_id} className="rounded-xl border border-slate-200 p-4 hover:border-teal-300 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <p className="font-medium text-slate-900 text-sm">{meeting.title}</p>
                      {meeting.description && (
                        <p className="text-xs text-slate-500 mt-1">{meeting.description}</p>
                      )}
                      <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400">
                        <span>{new Date(meeting.date).toLocaleDateString()}</span>
                        <span>{meeting.time}</span>
                        {meeting.location && <span>{meeting.location}</span>}
                        <span>{meeting.meeting_type === "ONLINE" ? "Online" : "In person"}</span>
                      </div>
                      {meeting.meeting_type === "ONLINE" && meeting.meeting_link && (
                        <a
                          href={meeting.meeting_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-block text-xs font-medium text-teal-700 underline break-all"
                        >
                          Join online: {meeting.meeting_link}
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[meeting.status] || "bg-slate-50 text-slate-700"}`}>
                        {meeting.status}
                      </span>
                      <button
                        onClick={() => sendInvitations(meeting.meeting_id)}
                        className="rounded-lg bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 hover:bg-teal-100 transition"
                      >
                        Send Invites
                      </button>
                      <button
                        onClick={() => openMinutesForm(meeting.meeting_id)}
                        className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 transition"
                      >
                        Add Minutes
                      </button>
                      <button
                        onClick={() => deleteMeeting(meeting.meeting_id)}
                        className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {meeting.agenda.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <p className="text-xs font-semibold text-slate-900 mb-1">Agenda:</p>
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-600">
                        {meeting.agenda.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {meetingMinutes.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                      {meetingMinutes.map((m) => (
                        <div key={m.minutes_id} className="rounded-lg bg-slate-50 p-3">
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <p className="text-xs font-semibold text-slate-700">
                              Minutes — {new Date(m.created_at).toLocaleDateString()}
                            </p>
                            <button
                              onClick={() => deleteMinutes(m.minutes_id)}
                              className="text-xs text-rose-600 hover:text-rose-800 font-medium"
                            >
                              Delete
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 whitespace-pre-wrap">{m.content}</p>
                          {m.action_items.length > 0 && (
                            <div className="mt-2">
                              <p className="text-xs font-semibold text-slate-700 mb-1">Action Items:</p>
                              <ul className="list-disc list-inside space-y-0.5 text-xs text-slate-600">
                                {m.action_items.map((item, i) => (
                                  <li key={i}>
                                    {typeof item === "string"
                                      ? item
                                      : `${item.task || "Action item"}${item.deadline ? ` — Due ${item.deadline}` : ""}${item.assigned_to ? ` (${item.assigned_to})` : ""}`}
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
              <p className="text-sm text-slate-400">No meetings scheduled.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
