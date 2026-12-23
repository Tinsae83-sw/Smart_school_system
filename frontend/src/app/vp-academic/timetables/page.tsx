"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { vpAcademicApi } from "@/lib/api";
import { v, validateForm, validateField, type Validator } from "@/lib/validation";

type AcademicTerm = {
  term_number: number;
  name: string;
  start_date: string;
  end_date: string;
  exam_start_date?: string | null;
  exam_end_date?: string | null;
  break_periods?: string;
};

type SemesterEvent = {
  event_id?: number;
  event_type: "mid-term" | "test" | "final" | "meeting" | "other";
  title: string;
  description?: string;
  event_date: string;
  start_time: string;
  end_time: string;
  class_name?: string;
  subject_name?: string;
  location?: string;
  term_number?: number;
  term_name?: string;
  is_active: boolean;
};

type ClassSchedule = {
  schedule_id?: number;
  class_id: number;
  subject_id: number;
  teacher_id?: number;
  day_of_week: string;
  period: number;
  room_number?: string;
  start_time: string;
  end_time: string;
  subject?: {
    subject_id: number;
    subject_name: string;
    credit_hour: number;
  };
  teacher?: {
    teacher_id: number;
    user: {
      full_name: string;
    };
  };
};

type SchoolClass = {
  class_id: number;
  class_name: string;
};

type Subject = {
  subject_id: number;
  subject_name: string;
  credit_hour: number;
};

type Teacher = {
  teacher_id: number;
  user: {
    full_name: string;
  };
};

const EVENT_TYPES = [
  { value: "mid-term", label: "Mid-Term Exam", color: "emerald" },
  { value: "test", label: "Test", color: "emerald" },
  { value: "final", label: "Final Exam", color: "emerald" },
  { value: "meeting", label: "Meeting", color: "emerald" },
  { value: "other", label: "Other Event", color: "emerald" },
] as const;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7];
const PERIOD_DURATION = 42; // minutes

const eventValidators: Record<string, Validator[]> = {
  title: [v.required("Event title"), v.minLength(2, "Event title"), v.maxLength(150, "Event title")],
  event_date: [v.required("Event date"), v.date("Event date")],
  start_time: [v.required("Start time")],
  end_time: [
    v.required("End time"),
    (value, values) => {
      const start = String(values.start_time ?? "");
      const end = String(value ?? "");
      if (start && end && end <= start) return "End time must be after start time.";
      return null;
    },
  ],
};

const scheduleValidators: Record<string, Validator[]> = {
  class_id: [v.required("Class")],
  subject_id: [v.required("Subject")],
  teacher_id: [v.required("Teacher")],
  day_of_week: [v.required("Day"), v.enum(DAYS, "Day")],
  period: [v.number({ label: "Period", min: 1, max: 7, integer: true, required: true })],
};

export default function TimetablesPage() {
  const [activeTab, setActiveTab] = useState<"semester" | "schedule" | "conflicts">("semester");
  const [calendarTerms, setCalendarTerms] = useState<AcademicTerm[]>([]);
  const [academicYearName, setAcademicYearName] = useState("");
  const [selectedTermFilter, setSelectedTermFilter] = useState<string>("");
  const [conflicts, setConflicts] = useState<any[]>([]);
  const [substitutes, setSubstitutes] = useState<any[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [eventErrors, setEventErrors] = useState<Record<string, string>>({});
  const [scheduleErrors, setScheduleErrors] = useState<Record<string, string>>({});
  const [events, setEvents] = useState<SemesterEvent[]>([]);
  const [schedules, setSchedules] = useState<ClassSchedule[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<SemesterEvent | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("");
  const [selectedClass, setSelectedClass] = useState<string>("");
  const fetchDataRef = useRef<{ isFetching: boolean }>({ isFetching: false });
  const [formData, setFormData] = useState({
    term_number: 1,
    event_type: "test" as SemesterEvent["event_type"],
    title: "",
    description: "",
    event_date: "",
    start_time: "08:00",
    end_time: "09:00",
    class_name: "",
    subject_name: "",
    location: "",
  });
  const [scheduleFormData, setScheduleFormData] = useState({
    class_id: "",
    subject_id: "",
    teacher_id: "",
    day_of_week: "Monday",
    period: 1,
    room_number: "",
  });

  const fetchData = useCallback(async () => {
    if (fetchDataRef.current.isFetching) return;
    fetchDataRef.current.isFetching = true;
    setLoading(true);
    try {
      const [eventsRes, schedulesRes, classesRes, subjectsRes, teachersRes, calendarRes, conflictsRes, subsRes] = await Promise.all([
        vpAcademicApi.get('/semester-events'),
        vpAcademicApi.get(`/timetable/individual/class/${selectedClass || "all"}`),
        vpAcademicApi.get(`/../admin/classes`),
        vpAcademicApi.get(`/../admin/subjects`),
        vpAcademicApi.get('/teachers'),
        vpAcademicApi.get('/academic-calendar'),
        vpAcademicApi.get('/timetable/conflicts'),
        vpAcademicApi.get('/timetable/substitutes'),
      ]);

      if (eventsRes.ok) {
        const data = await eventsRes.json();
        setEvents(data.events || data || []);
      }
      if (schedulesRes.ok) {
        const data = await schedulesRes.json();
        setSchedules(data || []);
      }
      if (classesRes.ok) {
        const data = await classesRes.json();
        setClasses(data.classes || []);
      }
      if (subjectsRes.ok) {
        const data = await subjectsRes.json();
        setSubjects(data.subjects || data);
      }
      if (teachersRes.ok) {
        const data = await teachersRes.json();
        setTeachers(data || []);
      }
      if (calendarRes.ok) {
        const cal = await calendarRes.json();
        if (cal) {
          setAcademicYearName(cal.year_name || "");
          setCalendarTerms(Array.isArray(cal.terms) ? cal.terms : []);
        }
      }
      if (conflictsRes.ok) {
        const cData = await conflictsRes.json();
        setConflicts(Array.isArray(cData) ? cData : (cData.conflicts || []));
      }
      if (subsRes.ok) {
        const sData = await subsRes.json();
        setSubstitutes(Array.isArray(sData) ? sData : (sData.substitutes || []));
      }
    } catch (error) {
      console.error("Failed to fetch data:", error);
    } finally {
      setLoading(false);
      fetchDataRef.current.isFetching = false;
    }
  }, [selectedClass]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function handleEventBlur(field: string) {
    const message = validateField(formData[field as keyof typeof formData], eventValidators[field], formData as unknown as Record<string, unknown>);
    setEventErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  function handleScheduleBlur(field: string) {
    const message = validateField(scheduleFormData[field as keyof typeof scheduleFormData], scheduleValidators[field], scheduleFormData as unknown as Record<string, unknown>);
    setScheduleErrors((prev) => {
      const next = { ...prev };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (isSubmitting) return;

    const validation = validateForm(formData as unknown as Record<string, unknown>, eventValidators);
    setEventErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    const chosenTerm = calendarTerms.find((t) => Number(t.term_number) === Number(formData.term_number));
    if (chosenTerm?.start_date && chosenTerm?.end_date) {
      if (formData.event_date < chosenTerm.start_date || formData.event_date > chosenTerm.end_date) {
        setFormError(
          `Date must fall inside ${chosenTerm.name} (${chosenTerm.start_date} to ${chosenTerm.end_date}).`
        );
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await vpAcademicApi.post('/semester-events', {
        term_number: formData.term_number,
        event_type: formData.event_type,
        title: formData.title.trim(),
        description: formData.description.trim(),
        event_date: formData.event_date,
        start_time: formData.start_time,
        end_time: formData.end_time,
        class_name: formData.class_name || null,
        subject_name: formData.subject_name || null,
        location: formData.location.trim() || null,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFormError(err.error || "Failed to create semester event.");
        return;
      }
      setShowModal(false);
      setEventErrors({});
      setFormData({
        term_number: 1,
        event_type: "test",
        title: "",
        description: "",
        event_date: "",
        start_time: "08:00",
        end_time: "09:00",
        class_name: "",
        subject_name: "",
        location: "",
      });
      setStatusMessage({ type: "success", message: "Semester event added to the academic calendar." });
      await fetchData();
    } catch (error) {
      console.error("Failed to create event:", error);
      setFormError("Network error while creating event.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (isSubmitting) return;
    const validation = validateForm(scheduleFormData as unknown as Record<string, unknown>, scheduleValidators);
    setScheduleErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    setIsSubmitting(true);
    try {
      const startHour = 8;
      const startMinute = (Number(scheduleFormData.period) - 1) * PERIOD_DURATION;
      const endMinute = startMinute + PERIOD_DURATION;

      const formatTime = (hour: number, minutes: number) => {
        const totalMinutes = hour * 60 + minutes;
        const h = Math.floor(totalMinutes / 60);
        const m = totalMinutes % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
      };

      const res = await vpAcademicApi.put('/timetable/assign-teacher', {
        class_id: parseInt(scheduleFormData.class_id),
        subject_id: parseInt(scheduleFormData.subject_id),
        teacher_id: parseInt(scheduleFormData.teacher_id),
        day_of_week: scheduleFormData.day_of_week,
        period: Number(scheduleFormData.period),
        room_number: scheduleFormData.room_number.trim(),
        start_time: formatTime(startHour, startMinute),
        end_time: formatTime(startHour, endMinute),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFormError(err.error || "Failed to assign class schedule.");
        return;
      }
      setShowModal(false);
      setScheduleErrors({});
      setScheduleFormData({
        class_id: "",
        subject_id: "",
        teacher_id: "",
        day_of_week: "Monday",
        period: 1,
        room_number: "",
      });
      setStatusMessage({ type: "success", message: "Class schedule saved successfully." });
      await fetchData();
    } catch (error) {
      console.error("Failed to create schedule:", error);
      setFormError("Network error while creating schedule.");
    } finally {
      setIsSubmitting(false);
    }
  }

  // Calculate number of periods needed for a subject based on credit hours
  function calculatePeriods(creditHour: number): number {
    return Math.ceil((creditHour * 60) / PERIOD_DURATION);
  }

  function getScheduleForSlot(day: string, period: number) {
    const schedule = schedules.find((s) => s.day_of_week === day && s.period === period);
    return schedule;
  }

  function handleAutoGenerateSchedule() {
    setShowGenerateModal(true);
  }

  async function confirmGenerateSchedule() {
    setShowGenerateModal(false);
    setIsGenerating(true);
    try {
      const res = await vpAcademicApi.post('/timetable/auto-generate', {});
      if (!res.ok) {
        const data = await res.json();
        const errorMessage = data.error || "Failed to generate timetable";
        
        // Show detailed error message
        if (data.details) {
          const details = data.details.map((d: any) => `${d.class} - ${d.subject}`).join('\n');
          alert(`${errorMessage}\n\nMissing teachers for:\n${details}`);
        } else {
          alert(errorMessage);
        }
        throw new Error(errorMessage);
      }
      alert("Timetable generated successfully!");
      await fetchData();
    } catch (error) {
      console.error("Failed to generate timetable:", error);
    } finally {
      setIsGenerating(false);
    }
  }

  function handleDeleteEvent(event: SemesterEvent) {
    setSelectedEvent(event);
    setShowDeleteModal(true);
  }

  async function confirmDeleteEvent() {
    if (!selectedEvent?.event_id) return;
    try {
      const res = await vpAcademicApi.delete(`/semester-events/${selectedEvent.event_id}`);
      if (res.ok) {
        setShowDeleteModal(false);
        setSelectedEvent(null);
        await fetchData();
      }
    } catch (error) {
      console.error("Failed to delete event:", error);
      alert("Failed to delete event.");
    }
  }

  function getEventColor(eventType: string) {
    const eventConfig = EVENT_TYPES.find(e => e.value === eventType);
    return eventConfig?.color || "gray";
  }

  function getEventLabel(eventType: string) {
    const eventConfig = EVENT_TYPES.find(e => e.value === eventType);
    return eventConfig?.label || eventType;
  }

  // Filter events
  const filteredEvents = events.filter(event => {
    const matchesSearch = 
      event.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (event.description && event.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (event.class_name && event.class_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (event.subject_name && event.subject_name.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesType = !filterType || event.event_type === filterType;
    const matchesTerm = !selectedTermFilter || String(event.term_number || 1) === selectedTermFilter;
    
    return matchesSearch && matchesType && matchesTerm;
  });

  async function handleExportTimetable() {
    try {
      const res = await vpAcademicApi.get("/timetable/export");
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: "error", message: data.error || "Failed to export timetable." });
        return;
      }
      const rows = Array.isArray(data) ? data : (data.schedules || schedules);
      const csv = [
        "Day,Period,Start,End,Class,Subject,Teacher,Room",
        ...rows.map((r: any) =>
          [
            r.day_of_week || "",
            r.period || "",
            r.start_time || "",
            r.end_time || "",
            r.school_class?.class_name || r.class_id || "",
            r.subject?.subject_name || r.subject_id || "",
            r.teacher?.user?.full_name || r.teacher_id || "",
            r.room_number || "",
          ]
            .map((v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`)
            .join(",")
        ),
      ].join("\n");
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `master_timetable_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMessage({ type: "success", message: "Timetable exported successfully." });
    } catch {
      setStatusMessage({ type: "error", message: "Failed to export timetable." });
    }
  }

  // Sort events by date
  const sortedEvents = [...filteredEvents].sort((a, b) => 
    new Date(a.event_date).getTime() - new Date(b.event_date).getTime()
  );

  // Calculate stats
  const stats = {
    total: events.length,
    midTerm: events.filter(e => e.event_type === "mid-term").length,
    tests: events.filter(e => e.event_type === "test").length,
    finals: events.filter(e => e.event_type === "final").length,
    meetings: events.filter(e => e.event_type === "meeting").length,
    other: events.filter(e => e.event_type === "other").length,
  };

  const colorClasses: Record<string, { bg: string; text: string; darkBg: string; darkText: string }> = {
    orange: { bg: "bg-orange-100", text: "text-orange-600", darkBg: "dark:bg-orange-900/30", darkText: "dark:text-orange-400" },
    gray: { bg: "bg-gray-100", text: "text-gray-600", darkBg: "dark:bg-gray-900/30", darkText: "dark:text-gray-400" },
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-slate-900 dark:text-white">Timetable &amp; 2-Term Semester Plan</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Plan term events inside the Principal&apos;s academic calendar and manage master class schedules
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportTimetable}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
        >
          Export Timetable (CSV)
        </button>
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

      {/* Principal's 2-Term Academic Calendar Strip */}
      {calendarTerms.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Principal Academic Calendar ({academicYearName}) — Filter by Term
            </p>
            {selectedTermFilter && (
              <button
                type="button"
                onClick={() => setSelectedTermFilter("")}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Show Both Terms
              </button>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {calendarTerms.map((term) => {
              const isSelected = selectedTermFilter === String(term.term_number);
              return (
                <button
                  key={term.term_number}
                  type="button"
                  onClick={() => setSelectedTermFilter(isSelected ? "" : String(term.term_number))}
                  className={`text-left rounded-xl border p-3 transition ${
                    isSelected
                      ? "border-teal-600 bg-teal-50/70 dark:bg-teal-900/30"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 hover:border-teal-400"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{term.name}</span>
                    <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                      {term.start_date} → {term.end_date}
                    </span>
                  </div>
                  {term.break_periods && (
                    <p className="text-[11px] text-slate-500 mt-1">Breaks: {term.break_periods}</p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
        {[
          { key: "semester" as const, label: `Semester Plan (${filteredEvents.length})` },
          { key: "schedule" as const, label: "Class Schedule" },
          { key: "conflicts" as const, label: `Conflicts (${conflicts.length}) & Substitutes (${substitutes.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.key
                ? "bg-white dark:bg-slate-700 text-teal-700 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "conflicts" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
              <h2 className="text-slate-900 dark:text-white">Timetable Conflict Detection</h2>
            </div>
            {conflicts.length === 0 ? (
              <div className="p-8 text-center text-sm text-emerald-700 dark:text-emerald-300">
                No teacher, room, or class conflicts detected in current timetable.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700">
                {conflicts.map((c, idx) => (
                  <div key={idx} className="p-4 text-xs text-rose-700 dark:text-rose-300">
                    <p className="font-semibold">{c.type || "CONFLICT"} — {c.day_of_week} Period {c.period}</p>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">{c.message || JSON.stringify(c)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700">
              <h2 className="text-slate-900 dark:text-white">Substitute Teacher Assignments</h2>
            </div>
            {substitutes.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No substitute teacher assignments logged.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700">
                {substitutes.map((s: any, idx: number) => (
                  <div key={s.substitute_id || idx} className="p-4 text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {s.substitute_teacher?.user?.full_name || "Substitute"} covering {s.original_teacher?.user?.full_name || "Teacher"}
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {s.date ? new Date(s.date).toLocaleDateString() : ""} · {s.status || "ASSIGNED"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : activeTab === "semester" ? (
        <>
          <div className="mb-8">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Semester Plan</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Manage mid-terms, tests, finals, meetings, and other semester events</p>
            </div>
          </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 mb-8">
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Total Events</p>
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">{stats.total}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Mid-Terms</p>
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">{stats.midTerm}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Tests</p>
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">{stats.tests}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Finals</p>
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">{stats.finals}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Meetings</p>
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">{stats.meetings}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">Other</p>
              <p className="text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1">{stats.other}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-4 items-center">
        <div className="flex-1 min-w-[200px]">
          <input
            type="text"
            placeholder="Search events..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
          />
        </div>
        <div className="min-w-[200px]">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
          >
            <option value="">All Event Types</option>
            {EVENT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={() => {
            setFormData({
              term_number: Number(selectedTermFilter) || 1,
              event_type: "test",
              title: "",
              description: "",
              event_date: "",
              start_time: "08:00",
              end_time: "09:00",
              class_name: "",
              subject_name: "",
              location: "",
            });
            setFormError("");
            setEventErrors({});
            setShowModal(true);
          }}
          className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 transition"
        >
          Add Event
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 dark:border-orange-400 border-t-transparent" />
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Semester Events</h2>
          </div>
          <div className="p-6">
            {sortedEvents.length === 0 ? (
              <div className="text-center text-sm text-slate-400 dark:text-slate-500 py-12">
                {searchQuery || filterType ? "No events match your search." : "No events scheduled yet. Add your first event to get started."}
              </div>
            ) : (
              <div className="space-y-4">
                {sortedEvents.map((event) => {
                  const colors = colorClasses[getEventColor(event.event_type)] || colorClasses.gray;
                  return (
                    <div
                      key={event.event_id}
                      className={`rounded-xl border border-slate-200 dark:border-slate-700 p-5 hover:shadow-md transition ${colors.bg} dark:${colors.darkBg}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${colors.bg} ${colors.text} dark:${colors.darkBg} dark:${colors.darkText}`}>
                              {getEventLabel(event.event_type)}
                            </span>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                              Term {event.term_number || 1}
                            </span>
                            <h3 className={`text-base font-semibold ${colors.text} dark:${colors.darkText}`}>{event.title}</h3>
                          </div>
                          {event.description && (
                            <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">{event.description}</p>
                          )}
                          <div className="flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-400">
                            <div className="flex items-center gap-1">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                              <span>{new Date(event.event_date).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              <span>{event.start_time} - {event.end_time}</span>
                            </div>
                            {event.class_name && (
                              <div className="flex items-center gap-1">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                </svg>
                                <span>{event.class_name}</span>
                              </div>
                            )}
                            {event.subject_name && (
                              <div className="flex items-center gap-1">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                                </svg>
                                <span>{event.subject_name}</span>
                              </div>
                            )}
                            {event.location && (
                              <div className="flex items-center gap-1">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                                <span>{event.location}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteEvent(event)}
                          className="rounded-lg bg-red-50 dark:bg-red-900/30 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
        </>
      ) : (
        <>
          <div className="mb-8">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Class Schedule</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Manage class schedules with 7 periods per day (42 minutes each)</p>
            </div>
          </div>

          <div className="mb-6 flex flex-wrap gap-4 items-center">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Filter by Class</label>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
              >
                <option value="">All Classes</option>
                {classes.map((cls) => (
                  <option key={cls.class_id} value={cls.class_id}>
                    {cls.class_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-3 self-end">
              <button
                onClick={handleAutoGenerateSchedule}
                disabled={isGenerating}
                className="rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-orange-200"
              >
                {isGenerating ? "Generating..." : "Auto Generate"}
              </button>
              <button
                onClick={() => {
                  setScheduleFormData({
                    class_id: "",
                    subject_id: "",
                    teacher_id: "",
                    day_of_week: "Monday",
                    period: 1,
                    room_number: "",
                  });
                  setScheduleErrors({});
                  setShowModal(true);
                }}
                className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 transition"
              >
                Add Schedule
              </button>
            </div>
          </div>

          {/* Subject Periods Info */}
          <div className="mb-6 rounded-xl bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-800 p-4">
            <h3 className="text-sm font-semibold text-orange-900 dark:text-orange-300 mb-2">Subject Period Calculation</h3>
            <p className="text-xs text-orange-700 dark:text-orange-400">
              Each period is {PERIOD_DURATION} minutes. Periods are calculated as: (Credit Hours × 60) ÷ {PERIOD_DURATION}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {subjects.slice(0, 5).map((subject) => (
                <div key={subject.subject_id} className="text-xs bg-white dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-orange-200 dark:border-orange-700">
                  <span className="font-medium text-orange-900 dark:text-orange-300">{subject.subject_name}</span>
                  <span className="text-orange-700 dark:text-orange-400 ml-2">
                    {calculatePeriods(subject.credit_hour)} periods ({subject.credit_hour} credits)
                  </span>
                </div>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-orange-600 dark:border-orange-400 border-t-transparent" />
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 text-left text-xs uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      <th className="px-6 py-4 w-24">Period</th>
                      <th className="px-6 py-4">Time</th>
                      {DAYS.map((day) => (
                        <th key={day} className="px-6 py-4">
                          {day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {PERIODS.map((period) => {
                      const startHour = 8;
                      const startMinute = (period - 1) * PERIOD_DURATION;
                      const endMinute = startMinute + PERIOD_DURATION;

                      const formatTime = (hour: number, minutes: number) => {
                        const totalMinutes = hour * 60 + minutes;
                        const h = Math.floor(totalMinutes / 60);
                        const m = totalMinutes % 60;
                        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                      };

                      return (
                        <tr key={period}>
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-700/50">
                            {period}
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-700/50">
                            {formatTime(startHour, startMinute)} - {formatTime(startHour, endMinute)}
                          </td>
                          {DAYS.map((day) => {
                            const schedule = getScheduleForSlot(day, period);
                            return (
                              <td key={`${day}-${period}`} className="px-6 py-3">
                                {schedule ? (
                                  <div className="rounded-xl bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-800 p-3 text-xs">
                                    <p className="font-medium text-orange-900 dark:text-orange-300">{schedule.subject?.subject_name || "N/A"}</p>
                                    <p className="text-orange-700 dark:text-orange-400">{schedule.teacher?.user?.full_name || "TBD"}</p>
                                    <p className="text-orange-600 dark:text-orange-500 mt-1">{schedule.room_number || "TBD"}</p>
                                  </div>
                                ) : (
                                  <div className="rounded-xl bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-800 p-3 text-xs text-orange-400 dark:text-orange-500">
                                    Free
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add Event Modal (Semester) */}
      {showModal && activeTab === "semester" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Add Semester Event</h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {formError && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Academic Term (from Principal Calendar) *</label>
                <select
                  value={formData.term_number}
                  onChange={(e) => setFormData({ ...formData, term_number: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm dark:bg-slate-700 dark:text-white"
                >
                  {(calendarTerms.length > 0
                    ? calendarTerms
                    : [
                        { term_number: 1, name: "Term 1 (Semester 1)", start_date: "", end_date: "" },
                        { term_number: 2, name: "Term 2 (Semester 2)", start_date: "", end_date: "" },
                      ]
                  ).map((term) => (
                    <option key={term.term_number} value={term.term_number}>
                      {term.name} {term.start_date ? `(${term.start_date} – ${term.end_date})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Event Type *</label>
                <select
                  required
                  value={formData.event_type}
                  onChange={(e) => setFormData({ ...formData, event_type: e.target.value as SemesterEvent["event_type"] })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                >
                  {EVENT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  onBlur={() => handleEventBlur("title")}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  placeholder="e.g., Mathematics Mid-Term Exam"
                />
                {eventErrors.title && <p className="mt-1 text-xs text-rose-600">{eventErrors.title}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  rows={3}
                  placeholder="Additional details about the event"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={formData.event_date}
                  onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                  onBlur={() => handleEventBlur("event_date")}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                />
                {eventErrors.event_date && <p className="mt-1 text-xs text-rose-600">{eventErrors.event_date}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={formData.start_time}
                    onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                    onBlur={() => handleEventBlur("start_time")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  />
                  {eventErrors.start_time && <p className="mt-1 text-xs text-rose-600">{eventErrors.start_time}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">End Time *</label>
                  <input
                    type="time"
                    required
                    value={formData.end_time}
                    onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                    onBlur={() => handleEventBlur("end_time")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  />
                  {eventErrors.end_time && <p className="mt-1 text-xs text-rose-600">{eventErrors.end_time}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Class (Optional)</label>
                <select
                  value={formData.class_name}
                  onChange={(e) => setFormData({ ...formData, class_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">Select Class</option>
                  {classes.map((cls) => (
                    <option key={cls.class_id} value={cls.class_name}>
                      {cls.class_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Subject (Optional)</label>
                <select
                  value={formData.subject_name}
                  onChange={(e) => setFormData({ ...formData, subject_name: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">Select Subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.subject_id} value={subject.subject_name}>
                      {subject.subject_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Location (Optional)</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  placeholder="e.g., Room 101, Main Hall"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? "Adding..." : "Add Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Schedule Modal (Class Schedule) */}
      {showModal && activeTab === "schedule" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Add Class Schedule</h2>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Class *</label>
                <select
                  required
                  value={scheduleFormData.class_id}
                  onChange={(e) => setScheduleFormData({ ...scheduleFormData, class_id: e.target.value })}
                  onBlur={() => handleScheduleBlur("class_id")}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">Select Class</option>
                  {classes.map((cls) => (
                    <option key={cls.class_id} value={cls.class_id}>
                      {cls.class_name}
                    </option>
                  ))}
                </select>
                {scheduleErrors.class_id && <p className="mt-1 text-xs text-rose-600">{scheduleErrors.class_id}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Subject *</label>
                <select
                  required
                  value={scheduleFormData.subject_id}
                  onChange={(e) => setScheduleFormData({ ...scheduleFormData, subject_id: e.target.value })}
                  onBlur={() => handleScheduleBlur("subject_id")}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">Select Subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.subject_id} value={subject.subject_id}>
                      {subject.subject_name} ({calculatePeriods(subject.credit_hour)} periods)
                    </option>
                  ))}
                </select>
                {scheduleErrors.subject_id && <p className="mt-1 text-xs text-rose-600">{scheduleErrors.subject_id}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Teacher *</label>
                <select
                  required
                  value={scheduleFormData.teacher_id}
                  onChange={(e) => setScheduleFormData({ ...scheduleFormData, teacher_id: e.target.value })}
                  onBlur={() => handleScheduleBlur("teacher_id")}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                >
                  <option value="">Select Teacher</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.teacher_id} value={teacher.teacher_id}>
                      {teacher.user.full_name}
                    </option>
                  ))}
                </select>
                {scheduleErrors.teacher_id && <p className="mt-1 text-xs text-rose-600">{scheduleErrors.teacher_id}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Day *</label>
                  <select
                    required
                    value={scheduleFormData.day_of_week}
                    onChange={(e) => setScheduleFormData({ ...scheduleFormData, day_of_week: e.target.value })}
                    onBlur={() => handleScheduleBlur("day_of_week")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  >
                    {DAYS.map((day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                  {scheduleErrors.day_of_week && <p className="mt-1 text-xs text-rose-600">{scheduleErrors.day_of_week}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Period *</label>
                  <select
                    required
                    value={scheduleFormData.period}
                    onChange={(e) => setScheduleFormData({ ...scheduleFormData, period: parseInt(e.target.value) })}
                    onBlur={() => handleScheduleBlur("period")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  >
                    {PERIODS.map((period) => (
                      <option key={period} value={period}>
                        Period {period}
                      </option>
                    ))}
                  </select>
                  {scheduleErrors.period && <p className="mt-1 text-xs text-rose-600">{scheduleErrors.period}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Room Number</label>
                <input
                  type="text"
                  value={scheduleFormData.room_number}
                  onChange={(e) => setScheduleFormData({ ...scheduleFormData, room_number: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 dark:bg-slate-700 dark:text-white"
                  placeholder="e.g., Room 101"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? "Adding..." : "Add Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Delete Event</h2>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setSelectedEvent(null);
                }}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mb-6">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="h-12 w-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                    <svg className="w-6 h-6 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                    Are you sure you want to delete this event?
                  </p>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-3 border border-slate-200 dark:border-slate-600">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {selectedEvent.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {new Date(selectedEvent.event_date).toLocaleDateString()} at {selectedEvent.start_time}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setSelectedEvent(null);
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteEvent}
                disabled={isSubmitting}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Delete Event
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto Generate Confirmation Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Auto Generate Schedule</h2>
              <button
                onClick={() => setShowGenerateModal(false)}
                className="rounded-lg p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mb-6">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="h-12 w-12 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                    <svg className="w-6 h-6 text-orange-600 dark:text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                    Are you sure you want to auto-generate the schedule?
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                    This will clear all existing schedules and generate a new timetable based on subject credit hours.
                  </p>
                  <div className="rounded-lg bg-orange-50 dark:bg-orange-900/30 p-3 border border-orange-200 dark:border-orange-800">
                    <p className="text-xs font-medium text-orange-900 dark:text-orange-300 mb-1">Schedule Details:</p>
                    <ul className="text-xs text-orange-700 dark:text-orange-400 space-y-1">
                      <li>• 7 periods per day (42 minutes each)</li>
                      <li>• Monday - Friday</li>
                      <li>• Calculated from credit hours</li>
                      <li>• Automatic teacher & room assignment</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <button
                onClick={() => setShowGenerateModal(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmGenerateSchedule}
                disabled={isGenerating}
                className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGenerating ? "Generating..." : "Generate Schedule"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
