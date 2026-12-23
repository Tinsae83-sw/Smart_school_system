"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { principalApi } from "@/lib/api";
import { isTimeAfter, isValidEmail, isValidPhone } from "@/lib/principalValidation";
import { v, validateField, normalizePhone, type Validator } from "@/lib/validation";

type Announcement = {
  announcement_id: number;
  title: string;
  content: string;
  created_by: string;
  created_at: string;
  target_audience: string;
  status: string;
  announcement_type?: string;
  is_urgent?: boolean;
  expire_date?: string;
};

type UrgentAlert = {
  alert_id: number;
  alert_type: string;
  title: string;
  message: string;
  severity: string;
  target_audience: string;
  delivery_method: string;
  sent_at: string;
  status: string;
};

type SchoolEvent = {
  event_id: number;
  event_name: string;
  event_type: string;
  description?: string;
  event_date: string;
  start_time: string;
  end_time: string;
  location?: string;
  status: string;
};

type SchoolPartnership = {
  partnership_id: number;
  partner_name: string;
  partner_type: string;
  partnership_type: string;
  description: string;
  start_date: string;
  contact_person?: string;
  contact_email?: string;
  contact_phone?: string;
  status: string;
};

type CommunicationLogEntry = {
  log_id: number;
  communication_type: string;
  title: string;
  status: string;
  sent_at: string;
};

export default function CommunicationsPage() {
  const { language } = useLanguage();
  const t = principalTranslations[language];
  const [activeTab, setActiveTab] = useState<"announcements" | "alerts" | "events" | "partnerships" | "log">("announcements");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [alerts, setAlerts] = useState<UrgentAlert[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [partnerships, setPartnerships] = useState<SchoolPartnership[]>([]);
  const [logs, setLogs] = useState<CommunicationLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fetchRef = useRef<{ isFetching: boolean }>({ isFetching: false });

  // Filters for announcements
  const [searchQuery, setSearchQuery] = useState("");
  const [audienceFilter, setAudienceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modals
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);
  const [showPartnershipModal, setShowPartnershipModal] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    content: "",
    target_audience: "ALL",
    expire_date: "",
  });
  const [announcementErrors, setAnnouncementErrors] = useState<Record<string, string>>({});

  const [alertForm, setAlertForm] = useState({
    alert_type: "GENERAL",
    title: "",
    message: "",
    severity: "HIGH",
    target_audience: "ALL",
    delivery_method: "SMS_EMAIL",
  });
  const [alertErrors, setAlertErrors] = useState<Record<string, string>>({});

  const [eventForm, setEventForm] = useState({
    event_name: "",
    event_type: "OPEN_DAY",
    description: "",
    event_date: "",
    start_time: "09:00",
    end_time: "12:00",
    location: "",
  });
  const [eventErrors, setEventErrors] = useState<Record<string, string>>({});

  const [partnershipForm, setPartnershipForm] = useState({
    partner_name: "",
    partner_type: "NGO",
    partnership_type: "ACADEMIC",
    description: "",
    start_date: new Date().toISOString().split("T")[0],
    contact_person: "",
    contact_email: "",
    contact_phone: "",
  });
  const [partnershipErrors, setPartnershipErrors] = useState<Record<string, string>>({});

  // Shared field validators for blur validation.
  const announcementValidators: Record<string, Validator[]> = {
    title: [v.required("Title"), v.minLength(3, "Title"), v.maxLength(200, "Title")],
    content: [v.required("Message"), v.minLength(5, "Message"), v.maxLength(5000, "Message")],
    target_audience: [v.required("Target audience"), v.enum(["ALL", "STUDENTS", "TEACHERS", "PARENTS", "STAFF"], "Target audience")],
    expire_date: [v.date("Expiration date")],
  };
  const alertValidators: Record<string, Validator[]> = {
    title: [v.required("Title"), v.minLength(3, "Title"), v.maxLength(200, "Title")],
    message: [v.required("Message"), v.minLength(5, "Message"), v.maxLength(5000, "Message")],
    severity: [v.required("Severity"), v.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"], "Severity")],
    target_audience: [v.enum(["ALL", "STUDENTS", "TEACHERS", "PARENTS", "STAFF"], "Target audience")],
    delivery_method: [v.enum(["SMS_EMAIL", "EMAIL", "SMS", "IN_APP"], "Delivery method")],
  };
  const eventValidators: Record<string, Validator[]> = {
    event_name: [v.required("Event name"), v.minLength(3, "Event name"), v.maxLength(200, "Event name")],
    event_date: [v.required("Event date"), v.date("Event date")],
    start_time: [v.required("Start time"), v.pattern(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format.")],
    end_time: [v.required("End time"), v.pattern(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format.")],
    location: [v.maxLength(200, "Location")],
    description: [v.maxLength(2000, "Description")],
  };
  const partnershipValidators: Record<string, Validator[]> = {
    partner_name: [v.required("Partner name"), v.minLength(2, "Partner name"), v.maxLength(200, "Partner name")],
    description: [v.required("Description"), v.minLength(5, "Description")],
    start_date: [v.required("Start date"), v.date("Start date")],
    contact_person: [v.name("Contact person"), v.noDigits("Contact person")],
    contact_email: [v.email("Contact email")],
    contact_phone: [v.phone("Contact phone")],
  };

  function blurCheck<T extends Record<string, unknown>>(
    form: T,
    validators: Record<string, Validator[]>,
    setErr: React.Dispatch<React.SetStateAction<Record<string, string>>>,
    field: string,
  ) {
    const rules = validators[field];
    if (!rules) return;
    const message = validateField(form[field], rules, form as unknown as Record<string, unknown>);
    setErr((prev) => ({ ...prev, [field]: message ?? "" }));
  }

  function getAudienceLabel(audience: string) {
    const labels: Record<string, string> = {
      ALL: t.all,
      STUDENTS: t.students,
      TEACHERS: t.teachers,
      PARENTS: t.parents,
      STAFF: t.staff,
    };
    return labels[audience] || audience;
  }

  const fetchAll = useCallback(async () => {
    if (fetchRef.current.isFetching) return;
    fetchRef.current.isFetching = true;
    setLoading(true);
    try {
      const [annRes, alertsRes, eventsRes, partRes, logRes] = await Promise.all([
        principalApi.get("/communications/announcements"),
        principalApi.get("/communications/alerts"),
        principalApi.get("/events"),
        principalApi.get("/partnerships"),
        principalApi.get("/communications/log"),
      ]);
      if (annRes.ok) setAnnouncements(await annRes.json());
      if (alertsRes.ok) setAlerts(await alertsRes.json());
      if (eventsRes.ok) setEvents(await eventsRes.json());
      if (partRes.ok) setPartnerships(await partRes.json());
      if (logRes.ok) setLogs(await logRes.json());
    } catch (error) {
      console.error(error);
      setStatusMessage({
        type: "error",
        message: language === "am" ? "መረጃን መጫን አልተቻለም።" : "Failed to load communications data.",
      });
    } finally {
      setLoading(false);
      fetchRef.current.isFetching = false;
    }
  }, [language]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  async function handleAnnouncementSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (formData.title.trim().length < 3 || formData.title.trim().length > 200) {
      errors.title = "Title must be between 3 and 200 characters.";
    }
    if (formData.content.trim().length < 5) {
      errors.content = "Message must be at least 5 characters.";
    }
    setAnnouncementErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/communications/announcements", {
        ...formData,
        title: formData.title.trim(),
        content: formData.content.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Announcement created successfully." });
        setShowAnnouncementModal(false);
        setFormData({ title: "", content: "", target_audience: "ALL", expire_date: "" });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to create announcement." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to create announcement." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteAnnouncement(announcementId: number) {
    if (!confirm(language === "am" ? "ይህን ማስታወቂያ መሰረዝ ይፈልጋሉ?" : "Are you sure you want to delete this announcement?")) return;
    try {
      const res = await principalApi.delete(`/communications/announcements/${announcementId}`);
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Announcement deleted successfully." });
        setAnnouncements((prev) => prev.filter((a) => a.announcement_id !== announcementId));
      } else {
        setStatusMessage({ type: "error", message: "Failed to delete announcement." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to delete announcement." });
    }
  }

  async function handleAlertSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (alertForm.title.trim().length < 3 || alertForm.title.trim().length > 200) {
      errors.title = "Alert title must be between 3 and 200 characters.";
    }
    if (alertForm.message.trim().length < 5) {
      errors.message = "Alert message must be at least 5 characters.";
    }
    setAlertErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/communications/alerts", {
        ...alertForm,
        title: alertForm.title.trim(),
        message: alertForm.message.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Urgent alert sent successfully." });
        setShowAlertModal(false);
        setAlertForm({
          alert_type: "GENERAL",
          title: "",
          message: "",
          severity: "HIGH",
          target_audience: "ALL",
          delivery_method: "SMS_EMAIL",
        });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to send urgent alert." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to send urgent alert." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleEventSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (eventForm.event_name.trim().length < 3 || eventForm.event_name.trim().length > 200) {
      errors.event_name = "Event name must be between 3 and 200 characters.";
    }
    if (!eventForm.event_date) {
      errors.event_date = "Event date is required.";
    }
    if (!eventForm.start_time) {
      errors.start_time = "Start time is required.";
    }
    if (!eventForm.end_time) {
      errors.end_time = "End time is required.";
    } else if (eventForm.start_time && !isTimeAfter(eventForm.start_time, eventForm.end_time)) {
      errors.end_time = "End time must be after start time.";
    }
    setEventErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/events", {
        ...eventForm,
        event_name: eventForm.event_name.trim(),
        description: eventForm.description.trim(),
        location: eventForm.location.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "School event created successfully." });
        setShowEventModal(false);
        setEventForm({
          event_name: "",
          event_type: "OPEN_DAY",
          description: "",
          event_date: "",
          start_time: "09:00",
          end_time: "12:00",
          location: "",
        });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to create event." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to create event." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePartnershipSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (partnershipForm.partner_name.trim().length < 2 || partnershipForm.partner_name.trim().length > 200) {
      errors.partner_name = "Partner name must be between 2 and 200 characters.";
    }
    if (partnershipForm.description.trim().length < 5) {
      errors.description = "Description must be at least 5 characters.";
    }
    if (!partnershipForm.start_date) {
      errors.start_date = "Start date is required.";
    }
    if (partnershipForm.contact_email.trim() && !isValidEmail(partnershipForm.contact_email)) {
      errors.contact_email = "Enter a valid contact email.";
    }
    if (partnershipForm.contact_phone.trim() && !isValidPhone(partnershipForm.contact_phone)) {
      errors.contact_phone = "Enter a valid phone number.";
    }
    setPartnershipErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/partnerships", {
        ...partnershipForm,
        partner_name: partnershipForm.partner_name.trim(),
        description: partnershipForm.description.trim(),
        contact_person: partnershipForm.contact_person.trim(),
        contact_email: partnershipForm.contact_email.trim(),
        contact_phone: normalizePhone(partnershipForm.contact_phone.trim()) || partnershipForm.contact_phone.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "School partnership created successfully." });
        setShowPartnershipModal(false);
        setPartnershipForm({
          partner_name: "",
          partner_type: "NGO",
          partnership_type: "ACADEMIC",
          description: "",
          start_date: new Date().toISOString().split("T")[0],
          contact_person: "",
          contact_email: "",
          contact_phone: "",
        });
        await fetchAll();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to create partnership." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to create partnership." });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.communications}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Announcements, urgent alerts, school events, and external partnerships
        </p>
      </div>

      {statusMessage && (
        <div
          className={`mb-6 rounded-xl px-4 py-3 text-sm ${
            statusMessage.type === "success"
              ? "bg-orange-50 dark:bg-orange-900/30 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800"
              : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
          }`}
        >
          {statusMessage.message}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 border-b border-slate-200 dark:border-slate-700 overflow-x-auto">
        <nav className="flex gap-8">
          <button
            onClick={() => setActiveTab("announcements")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "announcements"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Announcements ({announcements.length})
          </button>
          <button
            onClick={() => setActiveTab("alerts")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "alerts"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Urgent Alerts ({alerts.length})
          </button>
          <button
            onClick={() => setActiveTab("events")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "events"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Events ({events.length})
          </button>
          <button
            onClick={() => setActiveTab("partnerships")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "partnerships"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Partnerships ({partnerships.length})
          </button>
          <button
            onClick={() => setActiveTab("log")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "log"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Log ({logs.length})
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400 shadow-sm border border-slate-200 dark:border-slate-700">
          {t.loadingPage}
        </div>
      ) : (
        <>
          {activeTab === "announcements" && (
            <>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    placeholder={t.searchAnnouncements}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm"
                  />
                  <select
                    value={audienceFilter}
                    onChange={(e) => setAudienceFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm"
                  >
                    <option value="">{t.allAudiences}</option>
                    <option value="ALL">{t.all}</option>
                    <option value="STUDENTS">{t.students}</option>
                    <option value="TEACHERS">{t.teachers}</option>
                    <option value="PARENTS">{t.parents}</option>
                    <option value="STAFF">{t.staff}</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm"
                  >
                    <option value="">{t.allStatuses}</option>
                    <option value="PUBLISHED">{t.published}</option>
                    <option value="DRAFT">{t.draft}</option>
                    <option value="EXPIRED">{t.expired}</option>
                  </select>
                </div>
                <button
                  onClick={() => {
                    setAnnouncementErrors({});
                    setShowAnnouncementModal(true);
                  }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
                >
                  {t.createAnnouncement}
                </button>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {announcements.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noAnnouncements}</div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">{t.title}</th>
                        <th className="px-6 py-3">{t.message}</th>
                        <th className="px-6 py-3">{t.targetAudience}</th>
                        <th className="px-6 py-3">{t.createdAt}</th>
                        <th className="px-6 py-3">{t.status}</th>
                        <th className="px-6 py-3">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {announcements
                        .filter((a) => {
                          const matchesSearch =
                            searchQuery === "" ||
                            a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            a.content.toLowerCase().includes(searchQuery.toLowerCase());
                          const matchesAudience = audienceFilter === "" || a.target_audience === audienceFilter;
                          const isExpired = a.expire_date && new Date(a.expire_date) < new Date();
                          const actualStatus = isExpired ? "EXPIRED" : a.status;
                          const matchesStatus = statusFilter === "" || actualStatus === statusFilter;
                          return matchesSearch && matchesAudience && matchesStatus;
                        })
                        .map((a) => {
                          const isExpired = a.expire_date && new Date(a.expire_date) < new Date();
                          const displayStatus = isExpired ? "EXPIRED" : a.status;
                          return (
                            <tr key={a.announcement_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                              <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{a.title}</td>
                              <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400 max-w-md truncate">{a.content}</td>
                              <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{getAudienceLabel(a.target_audience)}</td>
                              <td className="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">{new Date(a.created_at).toLocaleDateString()}</td>
                              <td className="px-6 py-4">
                                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                                  displayStatus === "PUBLISHED" ? "bg-orange-50 text-orange-700" : "bg-rose-50 text-rose-700"
                                }`}>
                                  {displayStatus}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <button
                                  onClick={() => handleDeleteAnnouncement(a.announcement_id)}
                                  className="text-sm text-rose-600 hover:text-rose-700"
                                >
                                  {t.delete}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {activeTab === "alerts" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setAlertErrors({});
                    setShowAlertModal(true);
                  }}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
                >
                  Send Urgent Alert
                </button>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {alerts.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No urgent alerts sent.</div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">Type</th>
                        <th className="px-6 py-3">{t.title}</th>
                        <th className="px-6 py-3">Severity</th>
                        <th className="px-6 py-3">Audience</th>
                        <th className="px-6 py-3">Delivery</th>
                        <th className="px-6 py-3">Sent At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {alerts.map((al) => (
                        <tr key={al.alert_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                          <td className="px-6 py-4 text-sm text-slate-500">{al.alert_type.replaceAll("_", " ")}</td>
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{al.title}</td>
                          <td className="px-6 py-4">
                            <span className="inline-flex rounded-full bg-rose-50 text-rose-700 px-2 py-0.5 text-xs font-medium">
                              {al.severity}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-500">{al.target_audience}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{al.delivery_method}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{new Date(al.sent_at).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "events" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setEventErrors({});
                    setShowEventModal(true);
                  }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
                >
                  Create School Event
                </button>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {events.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No school events scheduled.</div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">Event</th>
                        <th className="px-6 py-3">Type</th>
                        <th className="px-6 py-3">Date</th>
                        <th className="px-6 py-3">Location</th>
                        <th className="px-6 py-3">{t.status}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {events.map((ev) => (
                        <tr key={ev.event_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{ev.event_name}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{ev.event_type.replaceAll("_", " ")}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{new Date(ev.event_date).toLocaleDateString()}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{ev.location || "Campus"}</td>
                          <td className="px-6 py-4 text-sm text-orange-600 font-medium">{ev.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "partnerships" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setPartnershipErrors({});
                    setShowPartnershipModal(true);
                  }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
                >
                  Add Partnership
                </button>
              </div>
              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                {partnerships.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No school partnerships recorded.</div>
                ) : (
                  <table className="min-w-full">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="px-6 py-3">Partner</th>
                        <th className="px-6 py-3">Category</th>
                        <th className="px-6 py-3">Focus</th>
                        <th className="px-6 py-3">Contact</th>
                        <th className="px-6 py-3">Start Date</th>
                        <th className="px-6 py-3">{t.status}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {partnerships.map((p) => (
                        <tr key={p.partnership_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                          <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{p.partner_name}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{p.partner_type.replaceAll("_", " ")}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{p.partnership_type}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{p.contact_person || p.contact_email || "—"}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{new Date(p.start_date).toLocaleDateString()}</td>
                          <td className="px-6 py-4 text-sm text-orange-600 font-medium">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "log" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
              {logs.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">No communication logs recorded.</div>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="px-6 py-3">Type</th>
                      <th className="px-6 py-3">{t.title}</th>
                      <th className="px-6 py-3">{t.status}</th>
                      <th className="px-6 py-3">Sent At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {logs.map((l) => (
                      <tr key={l.log_id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                        <td className="px-6 py-4 text-sm text-slate-500">{l.communication_type}</td>
                        <td className="px-6 py-4 text-sm font-medium text-slate-900 dark:text-white">{l.title}</td>
                        <td className="px-6 py-4 text-sm text-orange-600">{l.status}</td>
                        <td className="px-6 py-4 text-sm text-slate-500">{new Date(l.sent_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      )}

      {/* Create Announcement Modal */}
      {showAnnouncementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.createAnnouncement}</h2>
              <button onClick={() => setShowAnnouncementModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleAnnouncementSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t.title}</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => {
                    setFormData({ ...formData, title: e.target.value });
                    if (announcementErrors.title) setAnnouncementErrors({ ...announcementErrors, title: "" });
                  }}
                  onBlur={() => blurCheck(formData, announcementValidators, setAnnouncementErrors, "title")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {announcementErrors.title && <p className="mt-1 text-xs text-rose-600">{announcementErrors.title}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t.message}</label>
                <textarea
                  rows={4}
                  value={formData.content}
                  onChange={(e) => {
                    setFormData({ ...formData, content: e.target.value });
                    if (announcementErrors.content) setAnnouncementErrors({ ...announcementErrors, content: "" });
                  }}
                  onBlur={() => blurCheck(formData, announcementValidators, setAnnouncementErrors, "content")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {announcementErrors.content && <p className="mt-1 text-xs text-rose-600">{announcementErrors.content}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t.targetAudience}</label>
                <select
                  value={formData.target_audience}
                  onChange={(e) => setFormData({ ...formData, target_audience: e.target.value })}
                  onBlur={() => blurCheck(formData, announcementValidators, setAnnouncementErrors, "target_audience")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                >
                  <option value="ALL">{t.all}</option>
                  <option value="STUDENTS">{t.students}</option>
                  <option value="TEACHERS">{t.teachers}</option>
                  <option value="PARENTS">{t.parents}</option>
                  <option value="STAFF">{t.staff}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t.expirationOptional}</label>
                <input
                  type="date"
                  value={formData.expire_date}
                  onChange={(e) => setFormData({ ...formData, expire_date: e.target.value })}
                  onBlur={() => blurCheck(formData, announcementValidators, setAnnouncementErrors, "expire_date")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowAnnouncementModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white">{t.publish}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Urgent Alert Modal */}
      {showAlertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Send Urgent Alert</h2>
              <button onClick={() => setShowAlertModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleAlertSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Alert Type</label>
                  <select
                    value={alertForm.alert_type}
                    onChange={(e) => setAlertForm({ ...alertForm, alert_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="GENERAL">General</option>
                    <option value="SCHOOL_CLOSURE">School Closure</option>
                    <option value="SECURITY">Security</option>
                    <option value="WEATHER">Weather</option>
                    <option value="HEALTH">Health</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Severity</label>
                  <select
                    value={alertForm.severity}
                    onChange={(e) => setAlertForm({ ...alertForm, severity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={alertForm.title}
                  onChange={(e) => {
                    setAlertForm({ ...alertForm, title: e.target.value });
                    if (alertErrors.title) setAlertErrors({ ...alertErrors, title: "" });
                  }}
                  onBlur={() => blurCheck(alertForm, alertValidators, setAlertErrors, "title")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {alertErrors.title && <p className="mt-1 text-xs text-rose-600">{alertErrors.title}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Message</label>
                <textarea
                  rows={3}
                  value={alertForm.message}
                  onChange={(e) => {
                    setAlertForm({ ...alertForm, message: e.target.value });
                    if (alertErrors.message) setAlertErrors({ ...alertErrors, message: "" });
                  }}
                  onBlur={() => blurCheck(alertForm, alertValidators, setAlertErrors, "message")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {alertErrors.message && <p className="mt-1 text-xs text-rose-600">{alertErrors.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Target Audience</label>
                  <select
                    value={alertForm.target_audience}
                    onChange={(e) => setAlertForm({ ...alertForm, target_audience: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="ALL">All</option>
                    <option value="STUDENTS">Students</option>
                    <option value="TEACHERS">Teachers</option>
                    <option value="PARENTS">Parents</option>
                    <option value="STAFF">Staff</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Delivery Method</label>
                  <select
                    value={alertForm.delivery_method}
                    onChange={(e) => setAlertForm({ ...alertForm, delivery_method: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="SMS_EMAIL">SMS &amp; Email</option>
                    <option value="EMAIL">Email</option>
                    <option value="SMS">SMS</option>
                    <option value="IN_APP">In-App</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowAlertModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white">Send Alert</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Event Modal */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Create School Event</h2>
              <button onClick={() => setShowEventModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handleEventSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Event Name</label>
                <input
                  type="text"
                  value={eventForm.event_name}
                  onChange={(e) => {
                    setEventForm({ ...eventForm, event_name: e.target.value });
                    if (eventErrors.event_name) setEventErrors({ ...eventErrors, event_name: "" });
                  }}
                  onBlur={() => blurCheck(eventForm, eventValidators, setEventErrors, "event_name")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {eventErrors.event_name && <p className="mt-1 text-xs text-rose-600">{eventErrors.event_name}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Event Type</label>
                  <select
                    value={eventForm.event_type}
                    onChange={(e) => setEventForm({ ...eventForm, event_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="OPEN_DAY">Open Day</option>
                    <option value="SPORTS">Sports</option>
                    <option value="CULTURAL">Cultural</option>
                    <option value="EXAM">Exam</option>
                    <option value="PARENT_TEACHER">Parent-Teacher</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Event Date</label>
                  <input
                    type="date"
                    value={eventForm.event_date}
                    onChange={(e) => {
                      setEventForm({ ...eventForm, event_date: e.target.value });
                      if (eventErrors.event_date) setEventErrors({ ...eventErrors, event_date: "" });
                    }}
                    onBlur={() => blurCheck(eventForm, eventValidators, setEventErrors, "event_date")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  />
                  {eventErrors.event_date && <p className="mt-1 text-xs text-rose-600">{eventErrors.event_date}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Start Time</label>
                  <input
                    type="time"
                    value={eventForm.start_time}
                    onChange={(e) => {
                      setEventForm({ ...eventForm, start_time: e.target.value });
                      if (eventErrors.start_time) setEventErrors({ ...eventErrors, start_time: "" });
                    }}
                    onBlur={() => blurCheck(eventForm, eventValidators, setEventErrors, "start_time")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  />
                  {eventErrors.start_time && <p className="mt-1 text-xs text-rose-600">{eventErrors.start_time}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">End Time</label>
                  <input
                    type="time"
                    value={eventForm.end_time}
                    onChange={(e) => {
                      setEventForm({ ...eventForm, end_time: e.target.value });
                      if (eventErrors.end_time) setEventErrors({ ...eventErrors, end_time: "" });
                    }}
                    onBlur={() => blurCheck(eventForm, eventValidators, setEventErrors, "end_time")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  />
                  {eventErrors.end_time && <p className="mt-1 text-xs text-rose-600">{eventErrors.end_time}</p>}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Location</label>
                <input
                  type="text"
                  value={eventForm.location}
                  onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={eventForm.description}
                  onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowEventModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Create Event</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partnership Modal */}
      {showPartnershipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Add School Partnership</h2>
              <button onClick={() => setShowPartnershipModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form onSubmit={handlePartnershipSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Partner Name</label>
                <input
                  type="text"
                  value={partnershipForm.partner_name}
                  onChange={(e) => {
                    setPartnershipForm({ ...partnershipForm, partner_name: e.target.value });
                    if (partnershipErrors.partner_name) setPartnershipErrors({ ...partnershipErrors, partner_name: "" });
                  }}
                  onBlur={() => blurCheck(partnershipForm, partnershipValidators, setPartnershipErrors, "partner_name")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {partnershipErrors.partner_name && <p className="mt-1 text-xs text-rose-600">{partnershipErrors.partner_name}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Partner Category</label>
                  <select
                    value={partnershipForm.partner_type}
                    onChange={(e) => setPartnershipForm({ ...partnershipForm, partner_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="NGO">NGO</option>
                    <option value="UNIVERSITY">University</option>
                    <option value="GOVERNMENT">Government</option>
                    <option value="PRIVATE_COMPANY">Private Company</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Partnership Focus</label>
                  <select
                    value={partnershipForm.partnership_type}
                    onChange={(e) => setPartnershipForm({ ...partnershipForm, partnership_type: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  >
                    <option value="ACADEMIC">Academic</option>
                    <option value="FINANCIAL">Financial</option>
                    <option value="TECHNICAL">Technical</option>
                    <option value="COMMUNITY">Community</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  value={partnershipForm.start_date}
                  onChange={(e) => {
                    setPartnershipForm({ ...partnershipForm, start_date: e.target.value });
                    if (partnershipErrors.start_date) setPartnershipErrors({ ...partnershipErrors, start_date: "" });
                  }}
                  onBlur={() => blurCheck(partnershipForm, partnershipValidators, setPartnershipErrors, "start_date")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {partnershipErrors.start_date && <p className="mt-1 text-xs text-rose-600">{partnershipErrors.start_date}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={partnershipForm.description}
                  onChange={(e) => {
                    setPartnershipForm({ ...partnershipForm, description: e.target.value });
                    if (partnershipErrors.description) setPartnershipErrors({ ...partnershipErrors, description: "" });
                  }}
                  onBlur={() => blurCheck(partnershipForm, partnershipValidators, setPartnershipErrors, "description")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                />
                {partnershipErrors.description && <p className="mt-1 text-xs text-rose-600">{partnershipErrors.description}</p>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={partnershipForm.contact_person}
                    onChange={(e) => setPartnershipForm({ ...partnershipForm, contact_person: e.target.value })}
                    onBlur={() => blurCheck(partnershipForm, partnershipValidators, setPartnershipErrors, "contact_person")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={partnershipForm.contact_email}
                    onChange={(e) => {
                      setPartnershipForm({ ...partnershipForm, contact_email: e.target.value });
                      if (partnershipErrors.contact_email) setPartnershipErrors({ ...partnershipErrors, contact_email: "" });
                    }}
                    onBlur={() => blurCheck(partnershipForm, partnershipValidators, setPartnershipErrors, "contact_email")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  />
                  {partnershipErrors.contact_email && <p className="mt-1 text-xs text-rose-600">{partnershipErrors.contact_email}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={partnershipForm.contact_phone}
                    onChange={(e) => {
                      setPartnershipForm({ ...partnershipForm, contact_phone: e.target.value });
                      if (partnershipErrors.contact_phone) setPartnershipErrors({ ...partnershipErrors, contact_phone: "" });
                    }}
                    onBlur={() => blurCheck(partnershipForm, partnershipValidators, setPartnershipErrors, "contact_phone")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm"
                  />
                  {partnershipErrors.contact_phone && <p className="mt-1 text-xs text-rose-600">{partnershipErrors.contact_phone}</p>}
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowPartnershipModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Save Partnership</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
