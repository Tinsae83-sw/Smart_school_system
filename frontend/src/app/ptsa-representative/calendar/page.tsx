"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ptsaFetch } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { ptsaTranslations } from "@/translations/ptsa";

type CalendarEvent = {
  event_id: string | number;
  source?: string;
  raw_type?: string;
  title: string;
  description: string;
  event_type: string;
  date_key?: string;
  start_date: string;
  end_date: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string;
  status?: string;
  is_all_day: boolean;
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function eventDateKey(event: CalendarEvent): string {
  if (event.date_key) return event.date_key;
  if (typeof event.start_date === "string" && event.start_date.length >= 10) {
    return event.start_date.slice(0, 10);
  }
  const d = new Date(event.start_date);
  return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function formatUtcDate(dateStr: string, locale: string, options?: Intl.DateTimeFormatOptions): string {
  const key = dateStr.slice(0, 10);
  const parts = key.split("-").map(Number);
  if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(locale, options);
  }
  return new Date(dateStr).toLocaleDateString(locale, options);
}

function eventPillClass(type: string): string {
  if (type === "Exam") return "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300";
  if (type === "Meeting") return "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
  if (type === "Holiday") return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300";
  return "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
}

function eventBadgeClass(type: string): string {
  if (type === "Exam") return "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300";
  if (type === "Meeting") return "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
  if (type === "Holiday") return "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  return "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
}

export default function CalendarPage() {
  const { language } = useLanguage();
  const t = ptsaTranslations[language];
  const dateLocale = language === "am" ? "am-ET" : "en-US";
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [selectedDay, setSelectedDay] = useState<{ date: Date; events: CalendarEvent[] } | null>(null);

  const loadCalendarData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const year = currentMonth.getFullYear();
      const month = currentMonth.getMonth() + 1;
      const [monthRes, upcomingRes] = await Promise.all([
        ptsaFetch(`/calendar?year=${year}&month=${month}`),
        ptsaFetch("/calendar/upcoming"),
      ]);

      if (!monthRes.ok) {
        const body = await monthRes.json().catch(() => ({}));
        setLoadError(body.error || "Unable to load calendar events.");
      } else {
        setEvents(await monthRes.json());
      }

      if (upcomingRes.ok) {
        setUpcomingEvents(await upcomingRes.json());
      }
    } catch (error) {
      console.error("Error loading calendar events:", error);
      setLoadError("Failed to connect to the server.");
    } finally {
      setLoading(false);
    }
  }, [currentMonth]);

  useEffect(() => {
    loadCalendarData();
  }, [loadCalendarData]);

  const filteredEvents = typeFilter === "ALL"
    ? events
    : events.filter((e) => e.event_type === typeFilter);

  const filteredUpcoming = typeFilter === "ALL"
    ? upcomingEvents
    : upcomingEvents.filter((e) => e.event_type === typeFilter);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days: (Date | null)[] = [];
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }
    return days;
  };

  const getEventsForDay = (date: Date | null) => {
    if (!date) return [];
    const key = toDateKey(date);
    return filteredEvents.filter((event) => eventDateKey(event) === key);
  };

  const previousMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  };

  const goToToday = () => {
    setCurrentMonth(new Date());
  };

  function typeLabel(type: string): string {
    if (type === "Exam") return t.eventExam;
    if (type === "Meeting") return t.eventMeeting;
    if (type === "Holiday") return t.eventHoliday;
    return t.eventOther;
  }

  const monthNames = [
    t.monthJanuary, t.monthFebruary, t.monthMarch, t.monthApril, t.monthMay, t.monthJune,
    t.monthJuly, t.monthAugust, t.monthSeptember, t.monthOctober, t.monthNovember, t.monthDecember,
  ];
  const dayNames = [t.daySun, t.dayMon, t.dayTue, t.dayWed, t.dayThu, t.dayFri, t.daySat];

  const days = getDaysInMonth(currentMonth);
  const todayKey = toDateKey(new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.calTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.calSubtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/ptsa-representative/meetings"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
          >
            {t.scheduleMeeting}
          </Link>
          <button
            onClick={goToToday}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition"
          >
            {t.today}
          </button>
        </div>
      </div>

      {loadError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-300">
          <span>{loadError}</span>
          <button onClick={loadCalendarData} className="font-semibold underline">
            {t.retry}
          </button>
        </div>
      )}

      {/* Event Type Filter */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "ALL", label: t.all },
          { key: "Meeting", label: t.eventMeeting },
          { key: "Exam", label: t.eventExam },
          { key: "Holiday", label: t.eventHoliday },
          { key: "Event", label: t.eventOther },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTypeFilter(item.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
              typeFilter === item.key
                ? "bg-teal-600 text-white"
                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={previousMonth}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            aria-label="Previous month"
          >
            <svg className="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            </svg>
          </button>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h2>
          <button
            onClick={nextMonth}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            aria-label="Next month"
          >
            <svg className="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>

        {loading && events.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">{t.loading}</div>
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {dayNames.map((day) => (
              <div key={day} className="text-center text-xs font-semibold text-slate-500 dark:text-slate-400 py-2">
                {day}
              </div>
            ))}
            {days.map((date, index) => {
              const dayEvents = getEventsForDay(date);
              const isToday = date ? toDateKey(date) === todayKey : false;

              return (
                <div
                  key={index}
                  className={`min-h-[86px] p-1.5 rounded-lg border ${
                    date
                      ? "border-slate-100 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-600 cursor-pointer transition"
                      : "border-transparent bg-slate-50/70 dark:bg-slate-900/40"
                  } ${isToday ? "bg-teal-50/80 dark:bg-teal-900/20 border-teal-300 dark:border-teal-700" : ""}`}
                  onClick={() => {
                    if (!date || dayEvents.length === 0) return;
                    if (dayEvents.length === 1) {
                      setSelectedEvent(dayEvents[0]);
                    } else {
                      setSelectedDay({ date, events: dayEvents });
                    }
                  }}
                >
                  {date && (
                    <>
                      <span
                        className={`text-xs font-semibold ${
                          isToday ? "text-teal-700 dark:text-teal-300" : "text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {date.getDate()}
                      </span>
                      {dayEvents.length > 0 && (
                        <div className="mt-1 space-y-1">
                          {dayEvents.slice(0, 2).map((event) => (
                            <div
                              key={event.event_id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEvent(event);
                              }}
                              className={`text-[11px] px-1.5 py-0.5 rounded truncate font-medium ${eventPillClass(event.event_type)}`}
                              title={event.title}
                            >
                              {event.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 && (
                            <div className="text-[11px] font-medium text-teal-700 dark:text-teal-300 px-1">
                              {t.moreEvents.replace("{count}", String(dayEvents.length - 2))}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Day Agenda Modal (when multiple events share one date) */}
      {selectedDay && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-xs"
          onClick={() => setSelectedDay(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 max-w-md w-full shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {selectedDay.date.toLocaleDateString(dateLocale, {
                  weekday: "short",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </h3>
              <button
                onClick={() => setSelectedDay(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                aria-label={t.close}
              >
                <svg className="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {selectedDay.events.map((ev) => (
                <button
                  key={ev.event_id}
                  onClick={() => {
                    setSelectedDay(null);
                    setSelectedEvent(ev);
                  }}
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 p-3 hover:border-teal-400 transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${eventBadgeClass(ev.event_type)}`}>
                      {typeLabel(ev.event_type)}
                    </span>
                    {ev.start_time && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">{ev.start_time}</span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{ev.title}</p>
                  {ev.location && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{ev.location}</p>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Event Details Modal */}
      {selectedEvent && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-xs"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 max-w-md w-full shadow-xl border border-slate-200 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedEvent.title}</h3>
              <button
                onClick={() => setSelectedEvent(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition"
                aria-label={t.close}
              >
                <svg className="w-5 h-5 text-slate-600 dark:text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${eventBadgeClass(selectedEvent.event_type)}`}>
                  {typeLabel(selectedEvent.event_type)}
                </span>
                {selectedEvent.raw_type && (
                  <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {selectedEvent.raw_type.replace(/_/g, " ")}
                  </span>
                )}
              </div>
              {selectedEvent.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300">{selectedEvent.description}</p>
              )}
              <div className="space-y-1 text-sm text-slate-500 dark:text-slate-400">
                <p>
                  <strong className="text-slate-700 dark:text-slate-200">{t.dateLabel}:</strong>{" "}
                  {formatUtcDate(selectedEvent.start_date, dateLocale)}
                </p>
                {selectedEvent.start_time && (
                  <p>
                    <strong className="text-slate-700 dark:text-slate-200">{t.timeLabel}:</strong>{" "}
                    {selectedEvent.start_time}
                    {selectedEvent.end_time ? ` - ${selectedEvent.end_time}` : ""}
                  </p>
                )}
                {selectedEvent.location && (
                  <p>
                    <strong className="text-slate-700 dark:text-slate-200">{t.locationLabel}:</strong>{" "}
                    {selectedEvent.location}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upcoming Events List */}
      <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t.upcomingEvents}</h2>
        <div className="space-y-3">
          {filteredUpcoming.slice(0, 8).map((event) => {
            const key = eventDateKey(event);
            const parts = key.split("-").map(Number);
            const displayDate =
              parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(event.start_date);
            return (
              <div
                key={event.event_id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 hover:border-teal-300 dark:hover:border-teal-600 transition cursor-pointer"
                onClick={() => setSelectedEvent(event)}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 ${eventBadgeClass(event.event_type)}`}>
                    <span className="text-[11px] font-semibold">
                      {displayDate.toLocaleDateString(dateLocale, { month: "short" })}
                    </span>
                    <span className="text-base font-bold leading-tight">{displayDate.getDate()}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white text-sm">{event.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{event.description}</p>
                    {(event.start_time || event.location) && (
                      <p className="text-xs text-slate-400 mt-1">
                        {[event.start_time, event.location].filter(Boolean).join(" • ")}
                      </p>
                    )}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${eventBadgeClass(event.event_type)}`}>
                    {typeLabel(event.event_type)}
                  </span>
                </div>
              </div>
            );
          })}
          {filteredUpcoming.length === 0 && (
            <p className="text-sm text-slate-400">{t.noUpcomingEvents}</p>
          )}
        </div>
      </div>
    </div>
  );
}
