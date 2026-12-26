"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { vpAdminApi } from "@/lib/api";
import { useLanguage } from "@/contexts/LanguageContext";
import { vpAdministrationTranslations } from "@/translations/vp-administration";
import { v, validateForm, validateField, normalizePhone, type Validator } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";
import PersonalInfoReadOnlyNotice from "@/components/PersonalInfoReadOnlyNotice";

type StaffMember = {
  staff_id: number;
  user_id: number;
  employee_id: string;
  full_name: string;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  email: string;
  phone_number?: string;
  role: string;
  hire_date?: string;
  is_active: boolean;
  security?: {
    shift: string;
    patrol_route?: string | null;
    assigned_area?: string | null;
    security_active: boolean;
  } | null;
};

type AttendanceRecord = {
  attendance_id: number;
  staff_id: number;
  full_name: string;
  date: string;
  status: string;
  check_in_time?: string;
  check_out_time?: string;
};

type LeaveRequest = {
  leave_id: number;
  staff_id: number;
  full_name: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: string;
};

export default function StaffPage() {
  const { language } = useLanguage();
  const t = vpAdministrationTranslations[language];
  const [activeTab, setActiveTab] = useState<"staff" | "attendance" | "leave">("staff");
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const fetchDataRef = useRef<{ isFetching: boolean }>({ isFetching: false });
  const [formData, setFormData] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    role: "LIBRARIAN",
    hire_date: "",
    password: "",
    shift: "MORNING",
    patrol_route: "",
    assigned_area: "",
  });

  const roles = ["LIBRARIAN", "LAB_TECHNICIAN", "CLEANER", "SECURITY", "SECRETARY", "DRIVER"];
  const securityShifts = ["MORNING", "AFTERNOON", "NIGHT", "ROTATING"];
  const leaveTypes = ["ANNUAL", "SICK", "EMERGENCY", "MATERNITY", "PATERNITY"];
  const attendanceStatuses = ["PRESENT", "ABSENT", "LATE", "HALF_DAY"];
  const leaveStatuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  function staffValidators(): Record<string, Validator[]> {
    return {
      first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
      middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
      last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
      email: [v.required("Email"), v.email("Email"), v.maxLength(150, "Email")],
      phone_number: [v.phone("Phone number")],
      role: [v.required("Role"), v.enum(roles, "Role")],
      hire_date: [v.date("Hire date")],
      password: [v.password("Password")],
      shift: formData.role === "SECURITY" ? [v.required("Shift"), v.enum(securityShifts, "Shift")] : [],
    };
  }

  function handleFieldBlur(name: string) {
    const validators = staffValidators()[name];
    if (!validators) return;
    const message = validateField(formData[name as keyof typeof formData], validators, formData as unknown as Record<string, unknown>);
    setFieldErrors(prev => {
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  function getStatusLabel(status: string | null | undefined) {
    if (typeof status !== "string" || status.length === 0) return "-";

    const labels: Record<string, string> = {
      PRESENT: t.present,
      ABSENT: t.absent,
      LATE: t.late,
      HALF_DAY: t.halfDay,
      APPROVED: t.approved,
      PENDING: t.pending,
      REJECTED: t.rejected,
      CANCELLED: t.cancelled,
    };
    return labels[status] || status.replace(/_/g, " ");
  }

  function getLeaveTypeLabel(leaveType: string | null | undefined) {
    if (typeof leaveType !== "string" || leaveType.length === 0) return "-";

    const labels: Record<string, string> = {
      ANNUAL: t.annual,
      SICK: t.sick,
      EMERGENCY: t.emergency,
      MATERNITY: t.maternity,
      PATERNITY: t.paternity,
    };
    return labels[leaveType] || leaveType.replace(/_/g, " ");
  }

  function getRoleLabel(role: string | null | undefined) {
    if (typeof role !== "string" || role.length === 0) return "-";

    return role === "LIBRARIAN" ? t.librarian : role.replace(/_/g, " ");
  }

  const fetchData = useCallback(async () => {
    if (fetchDataRef.current.isFetching) return;
    fetchDataRef.current.isFetching = true;
    setLoading(true);
    try {
      const [staffRes, attRes, leaveRes] = await Promise.all([
        vpAdminApi.get('/non-academic-staff'),
        vpAdminApi.get('/staff-attendance'),
        vpAdminApi.get('/staff-leave-requests'),
      ]);

      if (staffRes.ok) setStaff(await staffRes.json());
      if (attRes.ok) setAttendance(await attRes.json());
      if (leaveRes.ok) setLeaveRequests(await leaveRes.json());
    } catch (error) {
      console.error("Failed to fetch staff data:", error);
    } finally {
      setLoading(false);
      fetchDataRef.current.isFetching = false;
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredStaff = staff.filter(member => {
    const matchesSearch = searchQuery === "" ||
      member.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.employee_id.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === "" ||
      (statusFilter === "active" && member.is_active) ||
      (statusFilter === "inactive" && !member.is_active);

    return matchesSearch && matchesStatus;
  });

  const filteredAttendance = attendance.filter(record => {
    const matchesSearch = searchQuery === "" ||
      record.full_name.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === "" || record.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const filteredLeaveRequests = leaveRequests.filter(request => {
    const matchesSearch = searchQuery === "" ||
      request.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      request.leave_type.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === "" || request.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setFieldErrors(prev => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError("");
    const rules = staffValidators();
    const phoneUnchanged = Boolean(editingStaff && formData.phone_number === (editingStaff.phone_number || ""));
    if (phoneUnchanged) delete rules.phone_number;
    const validation = validateForm(formData as unknown as Record<string, unknown>, rules);
    setFieldErrors(validation.errors);
    if (!validation.isValid) {
      setFormError(Object.values(validation.errors)[0]);
      return;
    }
    setIsSubmitting(true);

    try {
      const url = editingStaff 
        ? `/non-academic-staff/${editingStaff.staff_id}`
        : '/non-academic-staff';
      const method = editingStaff ? "put" : "post";
      
      const isSecurity = formData.role === "SECURITY";
      const payload = editingStaff
        ? {
            role: formData.role,
            hire_date: formData.hire_date || null,
            ...(isSecurity && {
              shift: formData.shift,
              patrol_route: formData.patrol_route || null,
              assigned_area: formData.assigned_area || null,
            }),
          }
        : {
            ...formData,
            first_name: formData.first_name.trim(),
            middle_name: formData.middle_name.trim(),
            last_name: formData.last_name.trim(),
            email: formData.email.trim().toLowerCase(),
            phone_number: normalizePhone(formData.phone_number.trim()) || formData.phone_number.trim() || null,
            hire_date: formData.hire_date || null,
            password: formData.password.trim() || undefined,
            ...(isSecurity
              ? {
                  shift: formData.shift,
                  patrol_route: formData.patrol_route || null,
                  assigned_area: formData.assigned_area || null,
                }
              : {}),
          };

      const res = await vpAdminApi[method](url, payload);
      const responseData = await res.json().catch(() => ({}));

      if (res.ok) {
        if (!editingStaff && responseData.temporary_password) {
          alert(`${t.temporaryPasswordNotice || "A temporary password was generated"}:\n\n${responseData.temporary_password}\n\n${t.temporaryPasswordShare || "Share it with the staff member. They must change it on first login."}`);
        }
        closeModal();
        await fetchData();
      } else {
        setFormError(responseData.error || responseData.message || "Failed to save staff member.");
      }
    } catch (error) {
      console.error("Failed to save staff:", error);
      setFormError("Failed to save staff member. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleStatus(staffId: number, currentStatus: boolean) {
    try {
      const res = await vpAdminApi.post(`/non-academic-staff/${staffId}/toggle-status`, { is_active: !currentStatus });
      if (res.ok) {
        await fetchData();
      }
    } catch (error) {
      console.error("Failed to toggle staff status:", error);
    }
  }

  async function handleDeleteStaff() {
    if (!deletingStaff) return;
    setIsDeleting(true);
    try {
      const res = await vpAdminApi.delete(`/non-academic-staff/${deletingStaff.staff_id}`);
      if (res.ok || res.status === 204) {
        setDeletingStaff(null);
        await fetchData();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || "Failed to delete staff member.");
      }
    } catch (error) {
      console.error("Failed to delete staff:", error);
      alert("Failed to delete staff member. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleLeaveAction(leaveId: number, action: "approve" | "reject") {
    try {
      const res = await vpAdminApi.post(`/staff-leave-requests/${leaveId}/${action}`, {});
      if (res.ok) {
        await fetchData();
      }
    } catch (error) {
      console.error(`Failed to ${action} leave request:`, error);
    }
  }

  function openEditModal(staffMember: StaffMember) {
    setEditingStaff(staffMember);
    setFieldErrors({});
    setFormError("");
    setFormData({
      first_name: staffMember.first_name || "",
      middle_name: staffMember.middle_name || "",
      last_name: staffMember.last_name || "",
      email: staffMember.email,
      phone_number: staffMember.phone_number || "",
      role: staffMember.role,
      hire_date: staffMember.hire_date || "",
      password: "",
      shift: staffMember.security?.shift || "MORNING",
      patrol_route: staffMember.security?.patrol_route || "",
      assigned_area: staffMember.security?.assigned_area || "",
    });
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingStaff(null);
    setFieldErrors({});
    setFormError("");
    setFormData({
      first_name: "",
      middle_name: "",
      last_name: "",
      email: "",
      phone_number: "",
      role: "LIBRARIAN",
      hire_date: "",
      password: "",
      shift: "MORNING",
      patrol_route: "",
      assigned_area: "",
    });
  }

  function getStatusColor(status: string) {
    switch (status) {
      case "PRESENT": return "bg-teal-100 text-teal-700 border-teal-200";
      case "ABSENT": return "bg-rose-100 text-rose-700 border-rose-200";
      case "LATE": return "bg-amber-100 text-amber-700 border-amber-200";
      case "HALF_DAY": return "bg-teal-100 text-teal-700 border-teal-200";
      case "APPROVED": return "bg-teal-100 text-teal-700 border-teal-200";
      case "PENDING": return "bg-amber-100 text-amber-700 border-amber-200";
      case "REJECTED": return "bg-rose-100 text-rose-700 border-rose-200";
      case "CANCELLED": return "bg-gray-100 text-gray-700 border-gray-200";
      default: return "bg-gray-100 text-gray-700 border-gray-200";
    }
  }

  function clearFilters() {
    setSearchQuery("");
    setStatusFilter("");
  }

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t.staffManagementTitle}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.staffManagementSubtitle}</p>
        </div>
        {activeTab === "staff" && (
          <button
            onClick={() => { setFieldErrors({}); setFormError(""); setShowModal(true); }}
            className="rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-700 transition w-full sm:w-auto shadow-lg shadow-teal-200"
          >
            {t.addStaffMember}
          </button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.totalStaff}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{staff.length}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="h-6 w-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v2c0 .656-.126 1.283-.356 1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283-.356-1.857m0 0a5.002 5.002 0 019.28 0 5.002 5.002 0 019.28 0M7 20v-2M12 12l9-4-9-4" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.active}</p>
              <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{staff.filter(s => s.is_active).length}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="h-6 w-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.pendingLeave}</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{leaveRequests.filter(l => l.status === 'PENDING').length}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <svg className="h-6 w-6 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4l3 3m0 0l3-3M8 7v10m0 0l6-2m-6 2h6" />
              </svg>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.attendanceToday}</p>
              <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{attendance.filter(a => a.date === new Date().toISOString().split('T')[0]).length}</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
              <svg className="h-6 w-6 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2zm-6 9l2 2 4-4" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-6 border-b border-slate-200 dark:border-slate-700">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab("staff")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "staff"
                ? "border-b-2 border-teal-600 text-teal-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t.staffMembers} ({staff.length})
          </button>
          <button
            onClick={() => setActiveTab("attendance")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "attendance"
                ? "border-b-2 border-teal-600 text-teal-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t.attendance} ({attendance.length})
          </button>
          <button
            onClick={() => setActiveTab("leave")}
            className={`pb-3 text-sm font-medium transition ${
              activeTab === "leave"
                ? "border-b-2 border-teal-600 text-teal-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t.leaveRequests} ({leaveRequests.length})
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-slate-500 dark:text-slate-400">{t.loading}</div>
        </div>
      ) : (
        <>
          {activeTab === "staff" && (
            <>
              {/* Filters */}
              <div className="mb-6 flex flex-wrap gap-4">
                <div className="flex-1 min-w-[200px]">
                  <input
                    type="text"
                    placeholder={t.searchStaff}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">{t.allStatuses}</option>
                  <option value="active">{t.active}</option>
                  <option value="inactive">{t.inactive}</option>
                </select>
                {(searchQuery || statusFilter) && (
                  <button
                    onClick={clearFilters}
                    className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    {t.clear}
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50">
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.employeeId}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.name}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.email}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.phone}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.role}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.status}</th>
                        <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {filteredStaff.map((member) => (
                        <tr key={member.staff_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition">
                          <td className="px-6 py-4">
                            <span className="font-mono text-sm font-medium text-slate-900 dark:text-white">{member.employee_id}</span>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">{member.full_name}</p>
                            {member.hire_date && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.hired}: {member.hire_date}</p>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400">{member.email}</p>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400">{member.phone_number || "-"}</p>
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                              {getRoleLabel(member.role)}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-medium ${member.is_active ? "bg-teal-100 text-teal-700 border-teal-200" : "bg-rose-100 text-rose-700 border-rose-200"}`}>
                              {member.is_active ? t.active : t.inactive}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => openEditModal(member)}
                                className="rounded-lg bg-teal-50 dark:bg-teal-900/30 px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition"
                              >
                                {t.edit}
                              </button>
                              <button
                                onClick={() => handleToggleStatus(member.staff_id, member.is_active)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${member.is_active ? "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50" : "bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50"}`}
                              >
                                {member.is_active ? t.deactivate : t.activate}
                              </button>
                              <button
                                onClick={() => setDeletingStaff(member)}
                                className="rounded-lg bg-rose-50 dark:bg-rose-900/30 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition"
                              >
                                {t.delete}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {filteredStaff.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-6 py-12 text-center text-sm text-slate-400 dark:text-slate-500">
                            {staff.length === 0 ? t.noStaffFound : t.noStaffMatch}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === "attendance" && (
            <>
              {/* Filters */}
              <div className="mb-6 flex flex-wrap gap-4">
                <div className="flex-1 min-w-[200px]">
                  <input
                    type="text"
                    placeholder={t.searchAttendance}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">{t.allStatuses}</option>
                  {attendanceStatuses.map(status => (
                    <option key={status} value={status}>{getStatusLabel(status)}</option>
                  ))}
                </select>
                {(searchQuery || statusFilter) && (
                  <button
                    onClick={clearFilters}
                    className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    {t.clear}
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50">
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.date}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.staffName}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.status}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.checkIn}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.checkOut}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {filteredAttendance.map((record) => (
                        <tr key={record.attendance_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition">
                          <td className="px-6 py-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400">{record.date}</p>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">{record.full_name}</p>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-medium ${getStatusColor(record.status)}`}>
                              {getStatusLabel(record.status)}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400">{record.check_in_time || "-"}</p>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400">{record.check_out_time || "-"}</p>
                          </td>
                        </tr>
                      ))}
                      {filteredAttendance.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400 dark:text-slate-500">
                            {attendance.length === 0 ? t.noAttendanceFound : t.noAttendanceMatch}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === "leave" && (
            <>
              {/* Filters */}
              <div className="mb-6 flex flex-wrap gap-4">
                <div className="flex-1 min-w-[200px]">
                  <input
                    type="text"
                    placeholder={t.searchLeaveRequests}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">{t.allStatuses}</option>
                  {leaveStatuses.map(status => (
                    <option key={status} value={status}>{getStatusLabel(status)}</option>
                  ))}
                </select>
                {(searchQuery || statusFilter) && (
                  <button
                    onClick={clearFilters}
                    className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    {t.clear}
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50">
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.staffName}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.leaveType}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.duration}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.reason}</th>
                        <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.status}</th>
                        <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                      {filteredLeaveRequests.map((request) => (
                        <tr key={request.leave_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition">
                          <td className="px-6 py-4">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">{request.full_name}</p>
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                              {getLeaveTypeLabel(request.leave_type)}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div>
                              <p className="text-sm text-slate-600 dark:text-slate-400">{request.start_date} {t.to} {request.end_date}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">{request.total_days} {t.days}</p>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-[200px] truncate">{request.reason}</p>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-medium ${getStatusColor(request.status)}`}>
                              {getStatusLabel(request.status)}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            {request.status === "PENDING" && (
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleLeaveAction(request.leave_id, "approve")}
                                  className="rounded-lg bg-teal-50 dark:bg-teal-900/30 px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition"
                                >
                                  {t.approve}
                                </button>
                                <button
                                  onClick={() => handleLeaveAction(request.leave_id, "reject")}
                                  className="rounded-lg bg-red-50 dark:bg-red-900/30 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition"
                                >
                                  {t.reject}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredLeaveRequests.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400 dark:text-slate-500">
                            {leaveRequests.length === 0 ? t.noLeaveFound : t.noLeaveMatch}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-2xl max-h-[100dvh] sm:max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-800 p-4 sm:p-6 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {editingStaff ? t.editStaffMember : t.addNewStaffMember}
              </h2>
              <button
                onClick={closeModal}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              onBlur={(e) => {
                const name = (e.target as unknown as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).name;
                if (name) handleFieldBlur(name);
              }}
              className="space-y-4"
            >
              {formError && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">{formError}</div>
              )}
              {editingStaff && <PersonalInfoReadOnlyNotice />}
              <div className="grid gap-4 sm:grid-cols-2">
                <PersonNameFields
                  value={formData}
                  legacyFullName={editingStaff?.full_name}
                  errors={fieldErrors}
                  disabled={Boolean(editingStaff)}
                  onChange={(patch) => {
                    setFormData((prev) => ({ ...prev, ...patch }));
                    setFieldErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, ""])) }));
                  }}
                  className="sm:col-span-2"
                />
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email} *</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    required
                    disabled={Boolean(editingStaff)}
                    readOnly={Boolean(editingStaff)}
                    className={`w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white ${editingStaff ? "opacity-60" : ""}`}
                  />
                  {fieldErrors.email && <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.phone}</label>
                  <EthiopianPhoneField id="vp-admin-staff-phone" label={t.phone} value={formData.phone_number} disabled={Boolean(editingStaff)} onChange={(phone_number) => setFormData((prev) => ({ ...prev, phone_number }))} error={Boolean(fieldErrors.phone_number)} />
                  {fieldErrors.phone_number && <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone_number}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.role} *</label>
                  <select
                    name="role"
                    value={formData.role}
                    onChange={handleInputChange}
                    required
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                  >
                    <option value="">{t.selectRole}</option>
                    {roles.map(role => (
                      <option key={role} value={role}>{getRoleLabel(role)}</option>
                    ))}
                  </select>
                  {fieldErrors.role && <p className="mt-1 text-xs text-rose-600">{fieldErrors.role}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.hireDate}</label>
                <input
                  type="date"
                  name="hire_date"
                  value={formData.hire_date}
                  onChange={handleInputChange}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                />
                {fieldErrors.hire_date && <p className="mt-1 text-xs text-rose-600">{fieldErrors.hire_date}</p>}
              </div>

              {formData.role === "SECURITY" && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t.securityDetails || "Security Details"}</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.shift || "Shift"} *</label>
                      <select
                        name="shift"
                        value={formData.shift}
                        onChange={handleInputChange}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                      >
                        {securityShifts.map(shift => (
                          <option key={shift} value={shift}>{shift.charAt(0) + shift.slice(1).toLowerCase().replace(/_/g, " ")}</option>
                        ))}
                      </select>
                      {fieldErrors.shift && <p className="mt-1 text-xs text-rose-600">{fieldErrors.shift}</p>}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.assignedArea || "Assigned Area"}</label>
                      <input
                        type="text"
                        name="assigned_area"
                        value={formData.assigned_area}
                        onChange={handleInputChange}
                        placeholder={t.assignedAreaPlaceholder || "e.g., Main Gate, Dormitory Block A"}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.patrolRoute || "Patrol Route"}</label>
                    <textarea
                      name="patrol_route"
                      value={formData.patrol_route}
                      onChange={handleInputChange}
                      rows={2}
                      placeholder={t.patrolRoutePlaceholder || "Describe the patrol route or area coverage..."}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {!editingStaff && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.password} ({t.optional || "optional"})</label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    autoComplete="new-password"
                    placeholder={t.passwordPlaceholder || "Leave blank to generate a temporary password"}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500 dark:bg-slate-700 dark:text-white"
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.passwordHint || "If left blank, a temporary password will be generated and shown after saving."}</p>
                  {fieldErrors.password && <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? t.saving : (editingStaff ? t.updateStaff : t.addStaff)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/40">
                <svg className="h-6 w-6 text-rose-600 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.deleteStaffTitle}</h2>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t.deleteStaffMessage} <span className="font-semibold text-slate-900 dark:text-white">{deletingStaff.full_name}</span> ({deletingStaff.employee_id})?
            </p>
            <p className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              {t.deleteStaffWarning}
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setDeletingStaff(null)}
                disabled={isDeleting}
                className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleDeleteStaff}
                disabled={isDeleting}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isDeleting ? t.deleting : t.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
