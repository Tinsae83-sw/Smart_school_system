"use client";

import { useEffect, useMemo, useState } from "react";
import { useParent } from "../ParentContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { parentTranslations } from "@/translations/parent";

interface ChildOption {
  student_id: number;
  full_name: string;
  class_name?: string;
}

interface TeacherOption {
  teacher_id: number;
  user_id: number;
  name: string;
  email?: string | null;
  phone_number?: string | null;
  subjects?: string[];
  class_names?: string[];
}

interface TimeSlot {
  time: string;
  available: boolean;
}

interface ConferenceBookingSummary {
  booking_id: number;
  conference_id: number;
  student_id: number;
  teacher_id: number;
  status: string;
  student?: string | null;
  teacher?: string | null;
  conference_date?: string | null;
  time_slot?: string | null;
}

interface Conference {
  conference_id: number;
  title: string;
  date: string | null;
  conference_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  time_slot: string | null;
  time_slots: TimeSlot[];
  location?: string | null;
  academic_year?: string | null;
  term?: string | null;
  status: string;
  is_upcoming: boolean;
  bookable: boolean;
  teachers_available?: TeacherOption[];
  my_bookings?: ConferenceBookingSummary[];
}

interface Booking extends ConferenceBookingSummary {
  conference_title?: string | null;
  scheduled_date?: string | null;
  location?: string | null;
  academic_year?: string | null;
  term?: string | null;
  notes?: string | null;
  booked_at?: string | null;
}

interface BookingForm {
  conference_id: number;
  student_id: number;
  teacher_id: number;
  time_slot: string;
}

interface RescheduleState {
  booking_id: number;
  conference_id: number;
  time_slot: string;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function isFutureDate(value?: string | null) {
  if (!value) return false;
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return value >= todayKey;
}

function statusClass(status?: string) {
  switch (status) {
    case "CONFIRMED":
      return "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800";
    case "COMPLETED":
      return "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800";
    case "CANCELLED":
      return "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600";
  }
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function firstAvailableSlot(conference?: Conference | null) {
  return conference?.time_slots?.find((slot) => slot.available)?.time || conference?.time_slot || "";
}

export default function ParentConferencesPage() {
  const { authFetch, children, selectedChildId } = useParent();
  const { language } = useLanguage();
  const t = parentTranslations[language === "am" ? "am" : "en"];
  const c = t.conferences;
  const childOptions = children as ChildOption[];

  const [schedule, setSchedule] = useState<Conference[]>([]);
  const [history, setHistory] = useState<Booking[]>([]);
  const [teachersByStudent, setTeachersByStudent] = useState<Record<number, TeacherOption[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [bookingForm, setBookingForm] = useState<BookingForm>({
    conference_id: 0,
    student_id: selectedChildId || 0,
    teacher_id: 0,
    time_slot: "",
  });
  const [reschedule, setReschedule] = useState<RescheduleState | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedChildId && !bookingForm.student_id) {
      setBookingForm((form) => ({ ...form, student_id: selectedChildId }));
    }
  }, [selectedChildId, bookingForm.student_id]);

  const selectedConference = useMemo(
    () => schedule.find((conference) => conference.conference_id === bookingForm.conference_id) || null,
    [schedule, bookingForm.conference_id]
  );

  const availableTeachers = useMemo(() => {
    return teachersByStudent[bookingForm.student_id] || [];
  }, [teachersByStudent, bookingForm.student_id]);

  const rescheduleConference = useMemo(
    () => schedule.find((conference) => conference.conference_id === reschedule?.conference_id) || null,
    [schedule, reschedule]
  );

  async function loadData() {
    setLoading(true);
    setNotice(null);
    try {
      const [scheduleData, historyData] = await Promise.all([
        authFetch("/api/parent/conferences/schedule"),
        authFetch("/api/parent/conferences/history"),
      ]);
      const conferences = (scheduleData?.conferences || []) as Conference[];
      setSchedule(conferences);
      setHistory((historyData?.history || []) as Booking[]);
      setTeachersByStudent((scheduleData?.teachers_by_student || {}) as Record<number, TeacherOption[]>);

      setBookingForm((form) => {
        const firstBookable = conferences.find((conference) => conference.bookable) || null;
        return {
          ...form,
          conference_id: form.conference_id || firstBookable?.conference_id || 0,
          student_id: form.student_id || selectedChildId || childOptions[0]?.student_id || 0,
          time_slot: form.time_slot || firstAvailableSlot(firstBookable),
        };
      });
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error, c.loadFailed) });
    } finally {
      setLoading(false);
    }
  }

  function updateBookingField(field: keyof BookingForm, value: number | string) {
    setBookingForm((form) => {
      const next = { ...form, [field]: value };
      if (field === "conference_id") {
        const conference = schedule.find((item) => item.conference_id === Number(value));
        next.time_slot = firstAvailableSlot(conference);
      }
      if (field === "student_id") {
        next.teacher_id = 0;
      }
      return next;
    });
  }

  async function bookConference() {
    setNotice(null);
    if (!bookingForm.conference_id || !bookingForm.student_id || !bookingForm.teacher_id || !bookingForm.time_slot) {
      setNotice({ type: "error", text: c.selectAllFields });
      return;
    }

    setSubmitting(true);
    try {
      await authFetch("/api/parent/conferences/book", {
        method: "POST",
        body: JSON.stringify({
          conference_id: bookingForm.conference_id,
          student_id: bookingForm.student_id,
          teacher_id: bookingForm.teacher_id,
          time_slot: bookingForm.time_slot,
        }),
      });
      setNotice({ type: "success", text: c.bookedSuccess });
      setBookingForm((form) => ({ ...form, teacher_id: 0, time_slot: firstAvailableSlot(selectedConference) }));
      await loadData();
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error, c.bookFailed) });
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelBooking(bookingId: number) {
    if (!window.confirm(c.cancelConfirm)) return;
    setSubmitting(true);
    setNotice(null);
    try {
      await authFetch(`/api/parent/conferences/${bookingId}`, { method: "DELETE" });
      setNotice({ type: "success", text: c.cancelledSuccess });
      setReschedule(null);
      await loadData();
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error, c.cancelFailed) });
    } finally {
      setSubmitting(false);
    }
  }

  function openReschedule(booking: Booking) {
    const target = schedule.find((conference) => conference.bookable && conference.conference_id !== booking.conference_id) || schedule.find((conference) => conference.bookable) || null;
    setReschedule({
      booking_id: booking.booking_id,
      conference_id: target?.conference_id || 0,
      time_slot: firstAvailableSlot(target),
    });
  }

  async function confirmReschedule() {
    if (!reschedule?.conference_id || !reschedule.time_slot) {
      setNotice({ type: "error", text: c.selectAllFields });
      return;
    }
    const target = schedule.find((conference) => conference.conference_id === reschedule.conference_id);
    setSubmitting(true);
    setNotice(null);
    try {
      await authFetch(`/api/parent/conferences/${reschedule.booking_id}/reschedule`, {
        method: "PUT",
        body: JSON.stringify({
          new_date: target?.date,
          new_time_slot: reschedule.time_slot,
        }),
      });
      setNotice({ type: "success", text: c.rescheduledSuccess });
      setReschedule(null);
      await loadData();
    } catch (error) {
      setNotice({ type: "error", text: errorMessage(error, c.rescheduleFailed) });
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass = "w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500";
  const labelClass = "block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{c.title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{c.subtitle}</p>
      </div>

      {notice && (
        <div className={`rounded-xl border px-4 py-3 text-sm font-medium ${
          notice.type === "success"
            ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-300"
            : "bg-red-50 border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300"
        }`}>
          {notice.text}
        </div>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">{c.bookTitle}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <label className={labelClass}>{c.conference}</label>
            <select className={inputClass} value={bookingForm.conference_id} onChange={(e) => updateBookingField("conference_id", Number(e.target.value))}>
              <option value={0}>{c.selectConference}</option>
              {schedule.filter((conference) => conference.bookable).map((conference) => (
                <option key={conference.conference_id} value={conference.conference_id}>
                  {conference.title} · {formatDate(conference.date)} · {conference.time_slot}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>{c.student}</label>
            <select className={inputClass} value={bookingForm.student_id} onChange={(e) => updateBookingField("student_id", Number(e.target.value))}>
              <option value={0}>{c.selectStudent}</option>
              {childOptions.map((child) => (
                <option key={child.student_id} value={child.student_id}>
                  {child.full_name} · {child.class_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>{c.teacher}</label>
            <select className={inputClass} value={bookingForm.teacher_id} onChange={(e) => updateBookingField("teacher_id", Number(e.target.value))}>
              <option value={0}>{c.selectTeacher}</option>
              {availableTeachers.map((teacher) => (
                <option key={teacher.teacher_id} value={teacher.teacher_id}>
                  {teacher.name}{teacher.subjects?.length ? ` · ${teacher.subjects.join(", ")}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>{c.timeSlot}</label>
            <select className={inputClass} value={bookingForm.time_slot} onChange={(e) => updateBookingField("time_slot", e.target.value)}>
              <option value="">{c.selectSlot}</option>
              {(selectedConference?.time_slots || []).filter((slot) => slot.available).map((slot) => (
                <option key={slot.time} value={slot.time}>{slot.time}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={bookConference}
              disabled={submitting || !selectedConference?.bookable}
              className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60 transition"
            >
              {submitting ? c.booking : c.book}
            </button>
          </div>
        </div>
        {bookingForm.student_id > 0 && availableTeachers.length === 0 && (
          <p className="mt-3 text-sm text-amber-600 dark:text-amber-400">{c.noTeachers}</p>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{c.upcoming}</h2>
          {loading ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-500 dark:text-slate-400">{t.common.loading}</div>
          ) : schedule.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-500 dark:text-slate-400">{c.noConferences}</div>
          ) : (
            schedule.map((conference) => {
              const bookedForSelectedStudent = conference.my_bookings?.some((booking) => booking.student_id === bookingForm.student_id && booking.status === "CONFIRMED");
              return (
                <div key={conference.conference_id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{conference.title}</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {formatDate(conference.date)} · {conference.time_slot} · {conference.location || c.noLocation}
                      </p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                        {conference.academic_year} · {conference.term}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusClass(conference.status)}`}>{conference.status}</span>
                      {bookedForSelectedStudent && <span className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800">{c.booked}</span>}
                    </div>
                  </div>
                  {conference.my_bookings && conference.my_bookings.length > 0 && (
                    <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3 text-sm text-slate-600 dark:text-slate-300">
                      {conference.my_bookings.map((booking) => (
                        <p key={booking.booking_id}>
                          {booking.student} · {booking.teacher} · {booking.status}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{c.myBookings}</h2>
          {history.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-500 dark:text-slate-400">{c.noBookings}</div>
          ) : (
            history.map((booking) => {
              const canManage = booking.status === "CONFIRMED" && isFutureDate(booking.conference_date);
              const isRescheduling = reschedule?.booking_id === booking.booking_id;
              return (
                <div key={booking.booking_id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{booking.conference_title || c.conference}</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {formatDate(booking.conference_date)} · {booking.time_slot} · {booking.location || c.noLocation}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                        {booking.student} · {booking.teacher}
                      </p>
                      {booking.notes && <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">{booking.notes}</p>}
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusClass(booking.status)}`}>{booking.status}</span>
                  </div>

                  {canManage && (
                    <div className="mt-4 space-y-3">
                      {isRescheduling ? (
                        <div className="grid gap-3 rounded-xl bg-slate-50 dark:bg-slate-700/50 p-4 sm:grid-cols-3">
                          <select
                            className={inputClass}
                            value={reschedule?.conference_id || 0}
                            onChange={(e) => setReschedule((current) => {
                              if (!current) return current;
                              const conference = schedule.find((item) => item.conference_id === Number(e.target.value));
                              return { ...current, conference_id: Number(e.target.value), time_slot: firstAvailableSlot(conference) };
                            })}
                          >
                            <option value={0}>{c.selectConference}</option>
                            {schedule.filter((conference) => conference.bookable).map((conference) => (
                              <option key={conference.conference_id} value={conference.conference_id}>
                                {formatDate(conference.date)} · {conference.time_slot}
                              </option>
                            ))}
                          </select>
                          <select className={inputClass} value={reschedule?.time_slot || ""} onChange={(e) => setReschedule((current) => current ? { ...current, time_slot: e.target.value } : current)}>
                            <option value="">{c.selectSlot}</option>
                            {(rescheduleConference?.time_slots || []).filter((slot) => slot.available).map((slot) => (
                              <option key={slot.time} value={slot.time}>{slot.time}</option>
                            ))}
                          </select>
                          <div className="flex gap-2">
                            <button type="button" onClick={confirmReschedule} disabled={submitting} className="flex-1 rounded-xl bg-orange-600 px-3 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60">{c.confirm}</button>
                            <button type="button" onClick={() => setReschedule(null)} className="rounded-xl bg-slate-200 dark:bg-slate-600 px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{c.close}</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => openReschedule(booking)} disabled={submitting} className="rounded-xl bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-800 px-4 py-2 text-sm font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-900/50 disabled:opacity-60">
                            {c.reschedule}
                          </button>
                          <button type="button" onClick={() => cancelBooking(booking.booking_id)} disabled={submitting} className="rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 px-4 py-2 text-sm font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-60">
                            {c.cancel}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
