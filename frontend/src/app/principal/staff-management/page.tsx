"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { PRINCIPAL_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  getEmployeeIdPreview,
  isValidEmail,
  isValidPhone,
  validateSeniorStaffAge,
  triggerPrincipalNotificationRefresh,
} from "@/lib/principalValidation";
import { v, validateField, normalizePhone, type Validator } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import PersonNameFields from "@/components/PersonNameFields";

type StaffMember = {
  user_id: number;
  full_name: string;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  role: string;
  employee_id: string;
  department?: string;
  status: string;
  email: string;
  phone_number?: string;
  qualification?: string;
  years_of_experience?: number;
  gender?: string;
  age?: number;
};

type CreateStaffRequest = {
  first_name: string;
  middle_name: string;
  last_name: string;
  role: string;
  employee_id: string;
  email: string;
  password?: string;
  phone_number?: string;
  department?: string;
  qualification?: string;
  years_of_experience?: number;
  gender?: string;
  age?: number;
};

export default function StaffManagementPage() {
  const { language } = useLanguage();
  const t = principalTranslations[language];
  const [seniorStaff, setSeniorStaff] = useState<StaffMember[]>([]);
  const [teachers, setTeachers] = useState<StaffMember[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"senior" | "teachers">("senior");
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deactivatingId, setDeactivatingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const fetchStaffRef = useRef<{ isFetching: boolean }>({ isFetching: false });

  const [formData, setFormData] = useState<CreateStaffRequest>({
    first_name: "",
    middle_name: "",
    last_name: "",
    role: "",
    employee_id: "",
    email: "",
    password: "",
    phone_number: "",
    department: "",
    qualification: "",
    years_of_experience: 0,
    gender: "",
    age: 0,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchStaff = useCallback(async () => {
    // Prevent multiple simultaneous fetches
    if (fetchStaffRef.current.isFetching) {
      return;
    }

    fetchStaffRef.current.isFetching = true;

    // Only show loading state on initial load, not on refreshes
    if (seniorStaff.length === 0 && teachers.length === 0) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const [seniorRes, teachersRes, deptsRes] = await Promise.all([
        fetch(`${PRINCIPAL_API_BASE}/staff/senior`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
        fetch(`${PRINCIPAL_API_BASE}/staff/teachers`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
        fetch(`${PRINCIPAL_API_BASE}/departments`, {
          headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
        }),
      ]);

      if (seniorRes.ok && teachersRes.ok && deptsRes.ok) {
        const [seniorData, teachersData, deptsData] = await Promise.all([
          seniorRes.json(),
          teachersRes.json(),
          deptsRes.json(),
        ]);
        setSeniorStaff(seniorData);
        setTeachers(teachersData);
        setDepartments(deptsData.map((d: any) => d.name));
      }
    } catch (error) {
      console.error(error);
      setStatusMessage({ type: "error", message: language === "am" ? "የሰራተኞች መረጃን መጫን አልተቻለም።" : "Failed to load staff data." });
    } finally {
      setLoading(false);
      setRefreshing(false);
      fetchStaffRef.current.isFetching = false;
    }
  }, [seniorStaff.length, teachers.length]);

  useEffect(() => {
    fetchStaff();
  }, []);

  function handleEdit(staff: StaffMember) {
    setEditingStaff(staff);
    setFormErrors({});
    setFormData({
      first_name: staff.first_name || "",
      middle_name: staff.middle_name || "",
      last_name: staff.last_name || "",
      role: staff.role,
      employee_id: staff.employee_id,
      email: staff.email,
      password: "",
      phone_number: staff.phone_number || "",
      department: staff.department || "",
      qualification: staff.qualification || "",
      years_of_experience: staff.years_of_experience || 0,
      gender: staff.gender || "",
      age: staff.age || 0,
    });
    setShowModal(true);
  }

  async function handleDeactivate(staff: StaffMember) {
    if (!confirm(language === "am"
      ? `${staff.full_name}ን ከስራ ማገድ ይፈልጋሉ? ይህ ወደ ስርዓቱ እንዳይገቡ ያደርጋል።`
      : `Are you sure you want to deactivate ${staff.full_name}? This will prevent them from accessing the system.`)) return;

    setDeactivatingId(staff.user_id);

    const endpoint = activeTab === "senior" ? `/staff/senior/${staff.user_id}` : `/staff/teachers/${staff.user_id}`;

    // Optimistically update local state
    const deactivatedStaff = { ...staff, status: "INACTIVE" };
    if (activeTab === "senior") {
      setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? deactivatedStaff : s));
    } else {
      setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? deactivatedStaff : s));
    }

    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}${endpoint}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      });

      if (res.ok) {
        setStatusMessage({ type: "success", message: language === "am" ? "ሰራተኛው ከስራ ታግዷል።" : "Staff member deactivated successfully." });
      } else {
        // Revert optimistic update on failure
        if (activeTab === "senior") {
          setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
        } else {
          setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
        }
        setStatusMessage({ type: "error", message: language === "am" ? "ሰራተኛውን ከስራ ማገድ አልተቻለም።" : "Failed to deactivate staff member." });
      }
    } catch (error) {
      // Revert optimistic update on error
      if (activeTab === "senior") {
        setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
      } else {
        setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
      }
      setStatusMessage({ type: "error", message: language === "am" ? "ሰራተኛውን ከስራ ማገድ አልተቻለም።" : "Failed to deactivate staff member." });
    } finally {
      setDeactivatingId(null);
    }
  }

  // Per-field validators for blur validation (shared rules).
  const blurValidators: Record<string, Validator[]> = {
    first_name: [v.required("First name"), v.name("First name"), v.maxLength(50, "First name")],
    middle_name: [v.required("Middle name"), v.name("Middle name"), v.maxLength(50, "Middle name")],
    last_name: [v.required("Last name"), v.name("Last name"), v.maxLength(50, "Last name")],
    email: [v.email("Email")],
    phone_number: [v.phone("Phone number")],
  };

  function handleFieldBlur(field: keyof CreateStaffRequest) {
    if (field === "phone_number" && editingStaff && formData.phone_number === (editingStaff.phone_number || "")) return;
    const validators = blurValidators[field as string];
    if (!validators) return;
    const value = formData[field];
    const message = validateField(value, validators, formData as unknown as Record<string, unknown>);
    setFormErrors((prev) => ({ ...prev, [field as string]: message ?? "" }));
  }

  function validateStaffForm(): boolean {
    const errors: Record<string, string> = {};
    const email = formData.email.trim();
    const phone = (formData.phone_number || "").trim();
    const phoneUnchanged = Boolean(editingStaff && phone === (editingStaff.phone_number || ""));

    for (const field of ["first_name", "middle_name", "last_name"] as const) {
      const nameError = validateField(formData[field], blurValidators[field]);
      if (nameError) errors[field] = nameError;
    }
    if (!editingStaff && activeTab === "senior" && !formData.role) {
      errors.role = "Please select a senior staff role.";
    }
    if (!isValidEmail(email)) {
      errors.email = "Please enter a valid email address.";
    }
    if (phone && !phoneUnchanged && !isValidPhone(phone)) {
      errors.phone_number = "Enter a valid phone number (e.g. +251911000000).";
    } else if (phone && !phoneUnchanged) {
      const sharedPhoneErr = validateField(phone, blurValidators.phone_number);
      if (sharedPhoneErr) errors.phone_number = sharedPhoneErr;
    }
    if (activeTab === "senior") {
      if (!editingStaff) {
        const ageErr = validateSeniorStaffAge(formData.age);
        if (ageErr) errors.age = ageErr;
      }
      if ((formData.role === "DEPARTMENT_HEAD" || editingStaff?.role === "DEPARTMENT_HEAD") && !formData.department) {
        errors.department = "Department is required for a Department Head.";
      }
    }
    if (activeTab === "teachers") {
      const exp = Number(formData.years_of_experience || 0);
      if (!Number.isInteger(exp) || exp < 0 || exp > 60) {
        errors.years_of_experience = "Years of experience must be between 0 and 60.";
      }
      const age = Number(formData.age || 0);
      if (age !== 0 && (!Number.isInteger(age) || age < 18 || age > 100)) {
        errors.age = "Age must be between 18 and 100.";
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleDelete(staff: StaffMember) {
    if (!confirm(language === "am"
      ? `${staff.full_name}ን በቋሚነት መሰረዝ ይፈልጋሉ? ይህ እርምጃ መቀልበስ አይቻልም።`
      : `Permanently delete ${staff.full_name}? This action cannot be undone.`)) return;

    setDeletingId(staff.user_id);

    const endpoint = activeTab === "senior" ? `/staff/senior/${staff.user_id}` : `/staff/teachers/${staff.user_id}`;

    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}${endpoint}?permanent=true`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      });

      if (res.ok) {
        if (activeTab === "senior") {
          setSeniorStaff(prev => prev.filter(s => s.user_id !== staff.user_id));
        } else {
          setTeachers(prev => prev.filter(s => s.user_id !== staff.user_id));
        }
        setStatusMessage({ type: "success", message: language === "am" ? "ሰራተኛው በቋሚነት ተሰርዟል።" : "Staff member deleted permanently." });
      } else {
        const errorData = await res.json().catch(() => null);
        setStatusMessage({ type: "error", message: errorData?.error || (language === "am" ? "ሰራተኛውን መሰረዝ አልተቻለም።" : "Failed to delete staff member.") });
      }
    } catch (error) {
      setStatusMessage({ type: "error", message: language === "am" ? "ሰራተኛውን መሰረዝ አልተቻለም።" : "Failed to delete staff member." });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (isSubmitting) return; // Prevent duplicate submissions
    if (!validateStaffForm()) return;
    setIsSubmitting(true);

    const phoneUnchanged = Boolean(editingStaff && formData.phone_number === (editingStaff.phone_number || ""));
    const normalizedPhone = phoneUnchanged
      ? formData.phone_number
      : normalizePhone(formData.phone_number?.trim() || "") || formData.phone_number?.trim() || "";

    const endpoint = activeTab === "senior" ? "/staff/senior" : "/staff/teachers";
    const method = editingStaff ? "PUT" : "POST";
    const url = editingStaff ? `${PRINCIPAL_API_BASE}${endpoint}/${editingStaff.user_id}` : `${PRINCIPAL_API_BASE}${endpoint}`;

    // Prepare request body based on whether it's create or update
    let requestBody;
    if (editingStaff) {
      // For updates, only send fields that can be changed
      if (activeTab === "senior") {
        requestBody = {
          first_name: formData.first_name.trim(),
          middle_name: formData.middle_name.trim(),
          last_name: formData.last_name.trim(),
          email: formData.email.trim(),
          phone_number: normalizedPhone,
          department: formData.department,
        };
      } else {
        // Teacher update
        requestBody = {
          first_name: formData.first_name.trim(),
          middle_name: formData.middle_name.trim(),
          last_name: formData.last_name.trim(),
          email: formData.email.trim(),
          phone_number: normalizedPhone,
          department: formData.department,
          qualification: formData.qualification,
          years_of_experience: formData.years_of_experience,
          gender: formData.gender || undefined,
          age: formData.age || undefined,
        };
      }
    } else {
      // For creation, employee_id & temporary password are auto-generated by the backend and emailed
      if (activeTab === "senior") {
        requestBody = {
          first_name: formData.first_name.trim(),
          middle_name: formData.middle_name.trim(),
          last_name: formData.last_name.trim(),
          role: formData.role,
          email: formData.email.trim(),
          phone_number: normalizedPhone,
          department: formData.department,
          age: Number(formData.age),
          gender: formData.gender || undefined,
        };
      } else {
        // Teacher creation
        requestBody = {
          first_name: formData.first_name.trim(),
          middle_name: formData.middle_name.trim(),
          last_name: formData.last_name.trim(),
          role: "TEACHER",
          email: formData.email.trim(),
          phone_number: normalizedPhone,
          department: formData.department,
          qualification: formData.qualification,
          years_of_experience: formData.years_of_experience,
          gender: formData.gender || undefined,
          age: formData.age || undefined,
        };
      }
    }

    try {
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken('PRINCIPAL')}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (res.ok) {
        const responseData = await res.json();

        // Update local state with the returned data from backend
        if (editingStaff && responseData.staff) {
          if (activeTab === "senior") {
            setSeniorStaff(prev => prev.map(s => s.user_id === editingStaff.user_id ? responseData.staff : s));
          } else {
            setTeachers(prev => prev.map(s => s.user_id === editingStaff.user_id ? responseData.staff : s));
          }
        } else if (!editingStaff) {
          // For new staff, fetch all data to get the complete list
          await fetchStaff();
        }

        const generatedIdNote = !editingStaff && responseData.employee_id ? ` Employee ID: ${responseData.employee_id}.` : "";
        const emailNote = !editingStaff
          ? (responseData.email_sent
              ? ` Login credentials emailed to ${responseData.email}.`
              : ` Credentials generated (${responseData.email_error || "email delivery pending"}).`)
          : "";
        triggerPrincipalNotificationRefresh();
        setStatusMessage({ type: "success", message: language === "am"
          ? `ሰራተኛው ${editingStaff ? "ታድሷል" : "ተፈጥሯል"}።${generatedIdNote}`
          : `Staff member ${editingStaff ? "updated" : "created"} successfully.${generatedIdNote}${emailNote}` });
        setShowModal(false);
        setEditingStaff(null);
        setFormErrors({});
        setFormData({
          first_name: "",
          middle_name: "",
          last_name: "",
          role: "",
          employee_id: "",
          email: "",
          password: "",
          phone_number: "",
          department: "",
          qualification: "",
          years_of_experience: 0,
          gender: "",
          age: 0,
        });
      } else {
        const errorData = await res.json();
        setStatusMessage({ type: "error", message: errorData.error || (language === "am"
          ? `ሰራተኛውን ${editingStaff ? "ማዘመን" : "መፍጠር"} አልተቻለም።`
          : `Failed to ${editingStaff ? "update" : "create"} staff member.`) });
      }
    } catch (error) {
      setStatusMessage({ type: "error", message: language === "am"
        ? `ሰራተኛውን ${editingStaff ? "ማዘመን" : "መፍጠር"} አልተቻለም።`
        : `Failed to ${editingStaff ? "update" : "create"} staff member.` });
    } finally {
      setIsSubmitting(false);
    }
  }

  const currentStaff = activeTab === "senior" ? seniorStaff : teachers;

  // Filter staff based on search query and department
  const filteredStaff = currentStaff.filter((staff) => {
    const matchesSearch =
      searchQuery === "" ||
      staff.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      staff.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      staff.employee_id.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesDepartment =
      departmentFilter === "" ||
      staff.department === departmentFilter ||
      (staff.department === null && departmentFilter === "Unassigned");

    return matchesSearch && matchesDepartment;
  });

  function formatRole(role: string): string {
    const roleMap: Record<string, string> = {
      'VP_ACADEMIC': t.vicePrincipalAcademic,
      'VP_ADMINISTRATION': t.vicePrincipalAdministration,
      'VP_ADMIN': t.vicePrincipalAdministration,
      'DEPARTMENT_HEAD': t.departmentHead,
      'REGISTRAR': t.registrar,
      'FINANCIAL_OFFICER': t.financialOfficer,
      'NON_ACADEMIC_STAFF': t.nonAcademicStaff,
      'TEACHER': t.teacher,
    };
    return roleMap[role] || role;
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.staffManagement}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.staffSubtitle}</p>
      </div>

      {statusMessage && (
        <div className={`mb-6 rounded-xl px-4 py-3 text-sm ${
          statusMessage.type === "success" ? "bg-orange-50 dark:bg-orange-900/30 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800" : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
        }`}>
          {statusMessage.message}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-5 inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200 dark:border-slate-700">
        <button
          onClick={() => setActiveTab("senior")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            activeTab === "senior"
              ? "bg-white dark:bg-slate-700 text-orange-600 dark:text-white shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          }`}
        >
          {t.seniorStaffTab} ({seniorStaff.length})
        </button>
        <button
          onClick={() => setActiveTab("teachers")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            activeTab === "teachers"
              ? "bg-white dark:bg-slate-700 text-orange-600 dark:text-white shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          }`}
        >
          {t.teachersTab} ({teachers.length})
        </button>
      </div>

      {/* Actions */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <input
              type="text"
              placeholder={t.searchStaff}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-9 pr-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 w-60"
            />
            <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            <option value="">{t.allDepartments}</option>
            <option value="Unassigned">{t.unassigned}</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
          {(searchQuery || departmentFilter) && (
            <button
              onClick={() => {
                setSearchQuery("");
                setDepartmentFilter("");
              }}
              className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            >
              {t.clearFilters}
            </button>
          )}
          {refreshing && (
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              {t.syncingDatabase}
            </span>
          )}
        </div>
        <button
          onClick={() => {
            setEditingStaff(null);
            setFormErrors({});
            setFormData({
              first_name: "",
              middle_name: "",
              last_name: "",
              role: activeTab === "teachers" ? "TEACHER" : "",
              employee_id: "",
              email: "",
              password: "",
              phone_number: "",
              department: "",
              qualification: "",
              years_of_experience: 0,
              gender: "",
              age: 0,
            });
            setShowModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#EB9347] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D9823B] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {activeTab === "senior" ? t.addSeniorStaff : t.addTeacher}
        </button>
      </div>

      {/* Staff Table */}
      <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.loadingPage}</div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {searchQuery || departmentFilter ? t.noStaffMatch : t.noStaff}
          </div>
        ) : (
          <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-slate-50 dark:bg-slate-700/70">
              <tr className="text-left">
                <th className="px-5">{t.name}</th>
                <th className="px-5">{t.employeeId}</th>
                <th className="px-5">{t.role}</th>
                <th className="px-5">{language === "am" ? "ዲፓርትመንት" : "Department"}</th>
                <th className="px-5">{t.email}</th>
                <th className="px-5">{t.status}</th>
                <th className="px-5 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {filteredStaff.map((staff) => (
                <tr key={staff.user_id}>
                  <td className="px-5 text-sm font-semibold text-slate-900 dark:text-white">{staff.full_name}</td>
                  <td className="px-5 text-xs font-mono text-slate-600 dark:text-slate-300">{staff.employee_id}</td>
                  <td className="px-5 text-xs text-slate-600 dark:text-slate-300">{formatRole(staff.role)}</td>
                  <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{staff.department || t.notAvailable}</td>
                  <td className="px-5 text-xs text-slate-500 dark:text-slate-400">{staff.email}</td>
                  <td className="px-5">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      staff.status === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800"
                        : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800"
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${staff.status === "ACTIVE" ? "bg-emerald-500" : "bg-rose-500"}`} />
                      {staff.status === "ACTIVE" ? t.active : t.inactive}
                    </span>
                  </td>
                  <td className="px-5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleEdit(staff)}
                        className="rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-2.5 py-1 text-xs font-semibold text-orange-600 dark:text-orange-300 hover:bg-slate-50"
                      >
                        {t.edit}
                      </button>
                      <button
                        onClick={() => handleDeactivate(staff)}
                        disabled={deactivatingId === staff.user_id}
                        className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {deactivatingId === staff.user_id ? t.deactivating : t.deactivate}
                      </button>
                      <button
                        onClick={() => handleDelete(staff)}
                        disabled={deletingId === staff.user_id}
                        className="text-sm text-red-600 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {deletingId === staff.user_id ? "..." : t.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-3 sm:p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingStaff ? t.editStaff : (activeTab === "senior" ? t.addSeniorStaff : t.addTeacher)}
              </h2>
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditingStaff(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-x-4 sm:gap-y-3">
              <PersonNameFields
                value={formData}
                legacyFullName={editingStaff?.full_name}
                errors={formErrors}
                onChange={(patch) => {
                  setFormData((prev) => ({ ...prev, ...patch }));
                  setFormErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, ""])) }));
                }}
                className="col-span-2"
                labels={{ first_name: "First name", middle_name: "Middle name", last_name: "Last name" }}
              />

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.role} <span className="text-red-500">*</span></label>
                <select
                  required
                  disabled={Boolean(editingStaff)}
                  value={activeTab === "teachers" ? "TEACHER" : formData.role}
                  onChange={(e) => {
                    setFormData({ ...formData, role: e.target.value });
                    if (formErrors.role) setFormErrors({ ...formErrors, role: "" });
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 disabled:opacity-60"
                >
                  {activeTab === "senior" ? (
                    <>
                      <option value="">{t.selectRole}</option>
                      <option value="VP_ACADEMIC">{t.vicePrincipalAcademic}</option>
                      <option value="VP_ADMINISTRATION">{t.vicePrincipalAdministration}</option>
                      <option value="DEPARTMENT_HEAD">{t.departmentHead}</option>
                      <option value="REGISTRAR">{t.registrar}</option>
                      <option value="FINANCIAL_OFFICER">{t.financialOfficer}</option>
                      <option value="NON_ACADEMIC_STAFF">{t.nonAcademicStaff}</option>
                    </>
                  ) : (
                    <option value="TEACHER">{t.teacher}</option>
                  )}
                </select>
                {formErrors.role && <p className="mt-1 text-xs text-rose-600">{formErrors.role}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.employeeId}</label>
                <input
                  type="text"
                  readOnly
                  value={
                    editingStaff
                      ? formData.employee_id
                      : `Auto-generated (${getEmployeeIdPreview(activeTab === "teachers" ? "TEACHER" : formData.role)})`
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 px-3 py-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-not-allowed"
                />
                {!editingStaff && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Automatically generated with registration year, role ID, and sequence number.
                  </p>
                )}
              </div>

              <div className="col-span-2">
                <label className="block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email} <span className="text-red-500">*</span></label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (formErrors.email) setFormErrors({ ...formErrors, email: "" });
                  }}
                  onBlur={() => handleFieldBlur("email")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                />
                {formErrors.email && <p className="mt-1 text-xs text-rose-600">{formErrors.email}</p>}
              </div>

              {!editingStaff && (
                <div className="col-span-2 rounded-lg border border-orange-200 dark:border-orange-800 bg-orange-50/70 dark:bg-orange-900/20 px-3 py-2 text-xs text-orange-800 dark:text-orange-200">
                  A strong temporary password will be auto-generated and sent together with the login username &amp; Employee ID to this email address.
                </div>
              )}

              {activeTab === "senior" && !editingStaff && (
                <div className="col-span-2 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Age (&gt; 20) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={21}
                      max={100}
                      required
                      placeholder="e.g. 28"
                      value={formData.age || ""}
                      onChange={(e) => {
                        setFormData({ ...formData, age: parseInt(e.target.value) || 0 });
                        if (formErrors.age) setFormErrors({ ...formErrors, age: "" });
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    {formErrors.age && <p className="mt-1 text-xs text-rose-600">{formErrors.age}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gender}</label>
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="">{t.selectGender}</option>
                      <option value="MALE">{t.male}</option>
                      <option value="FEMALE">{t.female}</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.phoneNumber}</label>
                <EthiopianPhoneField id="principal-staff-phone" label={t.phoneNumber} value={formData.phone_number || ""} onChange={(phone_number) => { setFormData((prev) => ({ ...prev, phone_number })); setFormErrors((prev) => ({ ...prev, phone_number: "" })); }} error={Boolean(formErrors.phone_number)} />
                {formErrors.phone_number && <p className="mt-1 text-xs text-rose-600">{formErrors.phone_number}</p>}
              </div>

              {activeTab === "senior" && (formData.role === "DEPARTMENT_HEAD" || formData.role === "NON_ACADEMIC_STAFF") && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {formData.role === "DEPARTMENT_HEAD" ? t.selectDepartment : (language === "am" ? "ክፍል (አማራጭ)" : "Department (optional)")}{" "}
                    {formData.role === "DEPARTMENT_HEAD" && <span className="text-red-500">*</span>}
                  </label>
                  <select
                    required={formData.role === "DEPARTMENT_HEAD"}
                    value={formData.department}
                    onChange={(e) => {
                      setFormData({ ...formData, department: e.target.value });
                      if (formErrors.department) setFormErrors({ ...formErrors, department: "" });
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  >
                    <option value="">{t.selectDepartment}</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                  {formErrors.department ? (
                    <p className="mt-1 text-xs text-rose-600">{formErrors.department}</p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {formData.role === "DEPARTMENT_HEAD"
                        ? t.departmentHeadAssignment
                        : (language === "am" ? "ክፍል ለመመደብ ይምረጡ።" : "Select a department to assign, or leave blank.")}
                    </p>
                  )}
                </div>
              )}

              {activeTab === "senior" && (formData.role === "VP_ACADEMIC" || formData.role === "VP_ADMINISTRATION") && (
                <div className="col-span-2 bg-slate-50 dark:bg-slate-700/50 rounded-lg p-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    <svg className="w-4 h-4 inline-block mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Note: Vice Principals oversee all departments and are not assigned to a specific department.
                  </p>
                </div>
              )}

              {activeTab === "teachers" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.departments}</label>
                    <select
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                    >
                      <option value="">{t.selectDepartment}</option>
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.qualification}</label>
                    <select
                      value={formData.qualification}
                      onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                    >
                      <option value="">{t.selectQualification}</option>
                      <option value="BACHELOR">{t.bachelorsDegree}</option>
                      <option value="MASTER">{t.mastersDegree}</option>
                      <option value="PHD">{t.phd}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.yearsExperience}</label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={formData.years_of_experience}
                      onChange={(e) => {
                        setFormData({ ...formData, years_of_experience: parseInt(e.target.value) || 0 });
                        if (formErrors.years_of_experience) setFormErrors({ ...formErrors, years_of_experience: "" });
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                    />
                    {formErrors.years_of_experience && <p className="mt-1 text-xs text-rose-600">{formErrors.years_of_experience}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gender}</label>
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="">{t.selectGender}</option>
                      <option value="MALE">{t.male}</option>
                      <option value="FEMALE">{t.female}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.age}</label>
                    <input
                      type="number"
                      min="18"
                      max="100"
                      value={formData.age}
                      onChange={(e) => {
                        setFormData({ ...formData, age: parseInt(e.target.value) || 0 });
                        if (formErrors.age) setFormErrors({ ...formErrors, age: "" });
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                    />
                    {formErrors.age && <p className="mt-1 text-xs text-rose-600">{formErrors.age}</p>}
                  </div>
                </>
              )}

              <div className="col-span-2 flex flex-col-reverse sm:flex-row justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingStaff(null);
                  }}
                  className="w-full sm:w-auto rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto rounded-xl bg-[#EB9347] px-5 py-2 text-xs font-semibold text-white hover:bg-[#D9823B] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (editingStaff ? t.updating : t.creating) : (editingStaff ? t.update : t.create)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
