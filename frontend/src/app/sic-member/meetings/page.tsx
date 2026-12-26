"use client";

import { useEffect, useState } from "react";
import { sicFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { sicMemberTranslations } from "@/translations/sic-member";
import { v, validateForm, type ValidationRules } from "@/lib/validation";

type Meeting = {
  meeting_id: number;
  title: string;
  description: string | null;
  scheduled_date: string;
  scheduled_time: string;
  location: string | null;
  meeting_type: string;
  status: string;
  created_at: string;
  attendees: Array<{
    user: {
      full_name: string;
      email: string;
    };
  }>;
  agenda_items: Array<{
    agenda_id: number;
    title: string;
    description: string | null;
    priority: string;
  }>;
};

type PtsaMeeting = {
  meeting_id: number;
  title: string;
  date: string;
  time: string;
  meeting_type: string;
  meeting_link: string | null;
  status: string;
};

type AgendaItem = {
  agenda_id: number;
  meeting_id: number;
  title: string;
  description: string | null;
  priority: string;
  order: number;
};

type MeetingMinutes = {
  minutes_id: number;
  meeting_id: number;
  content: string;
  action_items: string;
  created_at: string;
};

export default function MeetingsPage() {
  const { language } = useLanguage();
  const t = sicMemberTranslations[language === "am" ? "am" : "en"];
  const mt = t.meetings;
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([]);
  const [minutes, setMinutes] = useState<MeetingMinutes | null>(null);
  const [loading, setLoading] = useState(true);
  const [ptsaMeetings, setPtsaMeetings] = useState<PtsaMeeting[]>([]);
  const [showAgendaForm, setShowAgendaForm] = useState(false);
  
  const [newAgendaItem, setNewAgendaItem] = useState({
    meeting_id: 0,
    title: "",
    description: "",
    priority: "MEDIUM"
  });
  const [agendaErrors, setAgendaErrors] = useState<Record<string, string>>({});

  async function fetchMeetings() {
    setLoading(true);
    try {
      const res = await sicFetch(`/meetings`);
      if (res.ok) {
        const data = await res.json();
        setMeetings(data);
      }
    } catch (error) {
      console.error("Error fetching meetings:", error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchMeetingDetails(meetingId: number) {
    try {
      const [agendaRes, minutesRes] = await Promise.all([
        sicFetch(`/meetings/${meetingId}/agenda`),
        sicFetch(`/meetings/${meetingId}/minutes`)
      ]);

      if (agendaRes.ok) {
        const agendaData = await agendaRes.json();
        setAgendaItems(agendaData);
      }

      if (minutesRes.ok) {
        const minutesData = await minutesRes.json();
        setMinutes(minutesData);
      } else {
        setMinutes(null);
      }
    } catch (error) {
      console.error("Error fetching meeting details:", error);
    }
  }

  async function fetchPtsaMeetings() {
    try {
      const res = await sicFetch(`/ptsa-meetings`);
      if (res.ok) {
        const data = await res.json();
        setPtsaMeetings(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error("Error fetching PTSA meetings:", error);
    }
  }

  useEffect(() => {
    fetchMeetings();
    fetchPtsaMeetings();
  }, []);

  function handleMeetingSelect(meeting: Meeting) {
    setSelectedMeeting(meeting);
    fetchMeetingDetails(meeting.meeting_id);
    setNewAgendaItem(prev => ({ ...prev, meeting_id: meeting.meeting_id }));
  }

  async function submitAgendaItem(e: React.FormEvent) {
    e.preventDefault();
    const rules: ValidationRules = {
      meeting_id: [
        (value) => (typeof value === "number" && value > 0 ? null : "Please select a meeting first."),
      ],
      title: [v.required("Title"), v.maxLength(200, "Title")],
      description: [v.maxLength(1000, "Description")],
      priority: [v.enum(["LOW", "MEDIUM", "HIGH"], "Priority")],
    };
    const { isValid, errors } = validateForm(newAgendaItem, rules);
    if (!isValid) {
      setAgendaErrors(errors);
      return;
    }
    setAgendaErrors({});
    try {
      const res = await sicFetch(`/meetings/agenda-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAgendaItem)
      });
      if (res.ok) {
        setShowAgendaForm(false);
        setAgendaErrors({});
        setNewAgendaItem({
          meeting_id: selectedMeeting?.meeting_id || 0,
          title: "",
          description: "",
          priority: "MEDIUM"
        });
        if (selectedMeeting) {
          fetchMeetingDetails(selectedMeeting.meeting_id);
        }
      }
    } catch (error) {
      console.error("Error submitting agenda item:", error);
    }
  }

  async function voteOnResolution(resolutionId: number, vote: 'for' | 'against' | 'abstain') {
    try {
      const res = await sicFetch(`/meetings/resolutions/${resolutionId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vote })
      });
      if (res.ok) {
        alert(mt.voteRecorded);
      }
    } catch (error) {
      console.error("Error voting on resolution:", error);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-500 dark:text-slate-400">{mt.loading}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{mt.title}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-300">{mt.subtitle}</p>
      </div>

      {ptsaMeetings.length > 0 && (
        <div className="mb-6 rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">PTSA meeting invitations</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Meetings sent to you by the PTSA representative.</p>
          <div className="space-y-3">
            {ptsaMeetings.map((m) => (
              <div key={m.meeting_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white text-sm">{m.title}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {new Date(m.date).toLocaleDateString()} at {m.time}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">
                      {m.meeting_type === "ONLINE" ? "Online" : "In person"}
                    </p>
                  </div>
                  {m.meeting_type === "ONLINE" && m.meeting_link && (
                    <a
                      href={m.meeting_link}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition"
                    >
                      Join online
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        {/* Meetings List */}
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{mt.allMeetings}</h2>
            {meetings.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">{mt.noMeetings}</p>
            ) : (
              <div className="space-y-3">
                {meetings.map((meeting) => (
                  <div
                    key={meeting.meeting_id}
                    onClick={() => handleMeetingSelect(meeting)}
                    className={`rounded-xl border p-4 cursor-pointer transition ${
                      selectedMeeting?.meeting_id === meeting.meeting_id
                        ? "border-rose-500 dark:border-rose-500 bg-rose-50 dark:bg-rose-900/30"
                        : "border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-600"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white text-sm">{meeting.title}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {mt.atTime.replace("{date}", new Date(meeting.scheduled_date).toLocaleDateString()).replace("{time}", meeting.scheduled_time)}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500">{meeting.location || t.common.tbd}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        meeting.status === 'COMPLETED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                        meeting.status === 'CANCELLED' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                        'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                      }`}>
                        {(t.common.statusNames as Record<string, string>)[String(meeting.status).toUpperCase()] || meeting.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Meeting Details */}
        <div className="space-y-4">
          {selectedMeeting ? (
            <>
              <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{selectedMeeting.title}</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{selectedMeeting.description || t.common.noDescription}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
                      {mt.atTime.replace("{date}", new Date(selectedMeeting.scheduled_date).toLocaleDateString()).replace("{time}", selectedMeeting.scheduled_time)}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{selectedMeeting.location || t.common.tbd}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${
                    selectedMeeting.status === 'COMPLETED' ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                    selectedMeeting.status === 'CANCELLED' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                    'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                  }`}>
                    {(t.common.statusNames as Record<string, string>)[String(selectedMeeting.status).toUpperCase()] || selectedMeeting.status}
                  </span>
                </div>

                <div className="mt-4">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{mt.attendees}: {selectedMeeting.attendees.length}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedMeeting.attendees.slice(0, 5).map((attendee, index) => (
                      <span key={index} className="rounded-full bg-slate-100 dark:bg-slate-700 px-2 py-1 text-xs text-slate-600 dark:text-slate-300">
                        {attendee.user.full_name}
                      </span>
                    ))}
                    {selectedMeeting.attendees.length > 5 && (
                      <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2 py-1 text-xs text-slate-600 dark:text-slate-300">
                        {t.common.more.replace("{count}", String(selectedMeeting.attendees.length - 5))}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Agenda Items */}
              <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{mt.agendaItems}</h3>
                  <button
                    onClick={() => setShowAgendaForm(!showAgendaForm)}
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 transition"
                  >
                    {mt.addItem}
                  </button>
                </div>

                {showAgendaForm && (
                  <form onSubmit={submitAgendaItem} className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 p-4">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">{mt.submitAgendaItem}</h4>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.title}</label>
                        <input
                          type="text"
                          value={newAgendaItem.title}
                          onChange={(e) => setNewAgendaItem(prev => ({ ...prev, title: e.target.value }))}
                          className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${agendaErrors.title ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                          required
                        />
                        {agendaErrors.title && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{agendaErrors.title}</p>}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.description}</label>
                        <textarea
                          value={newAgendaItem.description}
                          onChange={(e) => setNewAgendaItem(prev => ({ ...prev, description: e.target.value }))}
                          className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${agendaErrors.description ? "border-red-500 focus:ring-red-500 dark:border-red-500" : "border-slate-300 dark:border-slate-600 focus:ring-rose-500"} dark:bg-slate-700 dark:text-white`}
                          rows={2}
                        />
                        {agendaErrors.description && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{agendaErrors.description}</p>}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.common.priority}</label>
                        <select
                          value={newAgendaItem.priority}
                          onChange={(e) => setNewAgendaItem(prev => ({ ...prev, priority: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 dark:bg-slate-700 dark:text-white"
                        >
                          <option value="LOW">{t.common.priorityNames.LOW}</option>
                          <option value="MEDIUM">{t.common.priorityNames.MEDIUM}</option>
                          <option value="HIGH">{t.common.priorityNames.HIGH}</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <button type="submit" className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                          {t.common.submit}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAgendaForm(false)}
                          className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {agendaItems.length === 0 ? (
                  <p className="text-sm text-slate-400 dark:text-slate-500">{mt.noAgendaItems}</p>
                ) : (
                  <div className="space-y-3">
                    {agendaItems.map((item) => (
                      <div key={item.agenda_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-slate-900 dark:text-white text-sm">{item.title}</p>
                            {item.description && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.description}</p>}
                          </div>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                            item.priority === 'HIGH' ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                            item.priority === 'MEDIUM' ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
                            'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                          }`}>
                            {(t.common.priorityNames as Record<string, string>)[String(item.priority).toUpperCase()] || item.priority}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Meeting Minutes */}
              <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{mt.meetingMinutes}</h3>
                {!minutes ? (
                  <p className="text-sm text-slate-400 dark:text-slate-500">{mt.noMinutes}</p>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{mt.content}</p>
                      <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{minutes.content}</p>
                    </div>
                    {minutes.action_items && (
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{mt.actionItems}</p>
                        <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{minutes.action_items}</p>
                      </div>
                    )}
                    <p className="text-xs text-slate-400 dark:text-slate-500">{mt.recordedAt.replace("{date}", new Date(minutes.created_at).toLocaleString())}</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 shadow-sm border border-slate-200 dark:border-slate-700 text-center">
              <svg className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
              </svg>
              <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">{mt.selectMeetingTitle}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">{mt.selectMeetingMessage}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
