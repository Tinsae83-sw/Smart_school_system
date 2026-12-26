"use client";

import { useEffect, useState, useCallback, useRef } from "react";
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
import { StudentIdCard, printIdCard } from "@/app/registeral/components/StudentIdCard";
import PersonalInfoReadOnlyNotice from "@/components/PersonalInfoReadOnlyNotice";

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
  const [activatingId, setActivatingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ staff: StaffMember; tab: "senior" | "teachers" } | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<{ staff: StaffMember; tab: "senior" | "teachers" } | null>(null);
  const [idCardTarget, setIdCardTarget] = useState<StaffMember | null>(null);
  const [roleChangeTarget, setRoleChangeTarget] = useState<StaffMember | null>(null);
  const [roleChangeForm, setRoleChangeForm] = useState({
    to_role: "",
    reason: "",
    effective_date: new Date().toISOString().slice(0, 10),
    handover_notes: "",
    target_department: "",
  });
  const [qualificationTarget, setQualificationTarget] = useState<StaffMember | null>(null);
  const [qualificationFile, setQualificationFile] = useState<File | null>(null);
  const [qualificationTitle, setQualificationTitle] = useState("");
  const [qualificationField, setQualificationField] = useState("");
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
        setDepartments(deptsData.map((department: { name: string }) => department.name));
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

  const ROLE_COLORS: Record<string, string> = {
    VP_ACADEMIC: "#1d4ed8",
    VP_ADMINISTRATION: "#7c3aed",
    DEPARTMENT_HEAD: "#047857",
    REGISTRAR: "#b45309",
    FINANCIAL_OFFICER: "#0f766e",
  };

  function allowedRoleTargets(fromRole: string): string[] {
    const map: Record<string, string[]> = {
      TEACHER: ["DEPARTMENT_HEAD", "VP_ACADEMIC", "VP_ADMINISTRATION"],
      DEPARTMENT_HEAD: ["TEACHER", "VP_ACADEMIC", "VP_ADMINISTRATION"],
      VP_ACADEMIC: ["DEPARTMENT_HEAD", "VP_ADMINISTRATION"],
      VP_ADMINISTRATION: ["DEPARTMENT_HEAD", "VP_ACADEMIC"],
      NON_ACADEMIC_STAFF: ["REGISTRAR", "FINANCIAL_OFFICER"],
      REGISTRAR: ["NON_ACADEMIC_STAFF", "FINANCIAL_OFFICER"],
      FINANCIAL_OFFICER: ["NON_ACADEMIC_STAFF", "REGISTRAR"],
    };
    return map[fromRole] || [];
  }

  async function submitRoleChange() {
    if (!roleChangeTarget) return;
    if (!roleChangeForm.reason.trim() || !roleChangeForm.to_role) {
      setStatusMessage({ type: "error", message: "Target role and reason are required." });
      return;
    }
    const response = await fetch(`${PRINCIPAL_API_BASE}/staff/${roleChangeTarget.user_id}/role-change`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken("PRINCIPAL")}`,
      },
      body: JSON.stringify({
        ...roleChangeForm,
        target_department: roleChangeForm.target_department || undefined,
      }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      setStatusMessage({ type: "error", message: body?.error || "Unable to request role change." });
      return;
    }
    setStatusMessage({ type: "success", message: "Role change submitted for handover acknowledgement." });
    setRoleChangeTarget(null);
  }

  async function uploadQualification() {
    if (!qualificationTarget || !qualificationFile || !qualificationTitle.trim()) {
      setStatusMessage({ type: "error", message: "Qualification title and document are required." });
      return;
    }
    const form = new FormData();
    form.append("file", qualificationFile);
    form.append("document_type", "QUALIFICATION");
    form.append("title", qualificationTitle.trim());
    form.append("field_of_study", qualificationField.trim());
    const response = await fetch(`${PRINCIPAL_API_BASE}/staff/${qualificationTarget.user_id}/qualifications`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getToken("PRINCIPAL")}` },
      body: form,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      setStatusMessage({ type: "error", message: body?.error || "Unable to upload qualification." });
      return;
    }
    setStatusMessage({ type: "success", message: "Qualification uploaded and awaiting Principal verification." });
    setQualificationTarget(null);
    setQualificationFile(null);
    setQualificationTitle("");
    setQualificationField("");
  }

  function handleDeactivate(staff: StaffMember) {
    setDeactivateTarget({ staff, tab: activeTab });
  }

  async function confirmDeactivate() {
    if (!deactivateTarget || deactivatingId !== null) return;
    const { staff, tab } = deactivateTarget;
    setDeactivatingId(staff.user_id);

    const endpoint = tab === "senior" ? `/staff/senior/${staff.user_id}` : `/staff/teachers/${staff.user_id}`;

    // Optimistically update local state
    const deactivatedStaff = { ...staff, status: "INACTIVE" };
    if (tab === "senior") {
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
        setDeactivateTarget(null);
      } else {
        // Revert optimistic update on failure
        if (tab === "senior") {
          setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
        } else {
          setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
        }
        setStatusMessage({ type: "error", message: language === "am" ? "ሰራተኛውን ከስራ ማገድ አልተቻለም።" : "Failed to deactivate staff member." });
      }
    } catch (error) {
      // Revert optimistic update on error
      if (tab === "senior") {
        setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
      } else {
        setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
      }
      setStatusMessage({ type: "error", message: language === "am" ? "ሰራተኛውን ከስራ ማገድ አልተቻለም።" : "Failed to deactivate staff member." });
    } finally {
      setDeactivatingId(null);
    }
  }

  async function handleActivate(staff: StaffMember) {
    if (activatingId !== null) return;
    setActivatingId(staff.user_id);

    const endpoint = activeTab === "senior" ? `/staff/senior/${staff.user_id}` : `/staff/teachers/${staff.user_id}`;

    // Optimistically update local state
    const activatedStaff = { ...staff, status: "ACTIVE" };
    if (activeTab === "senior") {
      setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? activatedStaff : s));
    } else {
      setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? activatedStaff : s));
    }

    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}${endpoint}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken('PRINCIPAL')}`,
        },
        body: JSON.stringify({ is_active: true }),
      });

      if (res.ok) {
        setStatusMessage({ type: "success", message: language === "am" ? "ሰራተኛው ተመልሷል።" : "Staff member activated successfully." });
      } else {
        // Revert optimistic update on failure
        if (activeTab === "senior") {
          setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
        } else {
          setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
        }
        const errorData = await res.json().catch(() => null);
        setStatusMessage({ type: "error", message: errorData?.error || (language === "am" ? "ሰራተኛውን ማንቃት አልተቻለም።" : "Failed to activate staff member.") });
      }
    } catch (error) {
      // Revert optimistic update on error
      if (activeTab === "senior") {
        setSeniorStaff(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
      } else {
        setTeachers(prev => prev.map(s => s.user_id === staff.user_id ? staff : s));
      }
      setStatusMessage({ type: "error", message: language === "am" ? "ሰራተኛውን ማንቃት አልተቻለም።" : "Failed to activate staff member." });
    } finally {
      setActivatingId(null);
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

  function handleDelete(staff: StaffMember) {
    setDeleteTarget({ staff, tab: activeTab });
  }

  async function confirmDelete() {
    if (!deleteTarget || deletingId !== null) return;
    const { staff, tab } = deleteTarget;
    setDeletingId(staff.user_id);

    const endpoint = tab === "senior" ? `/staff/senior/${staff.user_id}` : `/staff/teachers/${staff.user_id}`;

    try {
      const res = await fetch(`${PRINCIPAL_API_BASE}${endpoint}?permanent=true`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      });

      if (res.ok) {
        if (tab === "senior") {
          setSeniorStaff(prev => prev.filter(s => s.user_id !== staff.user_id));
        } else {
          setTeachers(prev => prev.filter(s => s.user_id !== staff.user_id));
        }
        setStatusMessage({ type: "success", message: language === "am" ? "ሰራተኛው በቋሚነት ተሰርዟል።" : "Staff member deleted permanently." });
        setDeleteTarget(null);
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
      // Personal identity fields (name, email, phone, gender, ID numbers) are
      // managed exclusively by the System Administrator; only role-specific
      // fields may be changed here.
      if (activeTab === "senior") {
        requestBody = {
          department: formData.department,
        };
      } else {
        // Teacher update
        requestBody = {
          department: formData.department,
          qualification: formData.qualification,
          years_of_experience: formData.years_of_experience,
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
          statusMessage.type === "success" ? "bg-teal-50 dark:bg-teal-900/30 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800" : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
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
              ? "bg-white dark:bg-slate-700 text-teal-600 dark:text-white shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
          }`}
        >
          {t.seniorStaffTab} ({seniorStaff.length})
        </button>
        <button
          onClick={() => setActiveTab("teachers")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            activeTab === "teachers"
              ? "bg-white dark:bg-slate-700 text-teal-600 dark:text-white shadow-xs"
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
              className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-9 pr-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 w-60"
            />
            <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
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
                        className="rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-2.5 py-1 text-xs font-semibold text-teal-600 dark:text-teal-300 hover:bg-slate-50"
                      >
                        {t.edit}
                      </button>
                      {allowedRoleTargets(staff.role).length > 0 && staff.status === "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => {
                            setRoleChangeTarget(staff);
                            setRoleChangeForm({
                              to_role: "",
                              reason: "",
                              effective_date: new Date().toISOString().slice(0, 10),
                              handover_notes: "",
                              target_department: "",
                            });
                          }}
                          className="rounded-lg border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                        >
                          Change role
                        </button>
                      )}
                      {["VP_ACADEMIC", "VP_ADMINISTRATION", "DEPARTMENT_HEAD", "REGISTRAR", "FINANCIAL_OFFICER"].includes(staff.role) && staff.status === "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => setIdCardTarget(staff)}
                          className="rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-300"
                        >
                          ID card
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setQualificationTarget(staff);
                          setQualificationFile(null);
                          setQualificationTitle("");
                          setQualificationField("");
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300"
                      >
                        Qualifications
                      </button>
                      {staff.status === "ACTIVE" ? (
                        <button
                          onClick={() => handleDeactivate(staff)}
                          disabled={deactivatingId === staff.user_id}
                          className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {deactivatingId === staff.user_id ? t.deactivating : t.deactivate}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleActivate(staff)}
                          disabled={activatingId === staff.user_id}
                          className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/30 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {activatingId === staff.user_id
                            ? (language === "am" ? "በማንቃት ላይ…" : "Activating…")
                            : (language === "am" ? "አንቃ" : "Activate")}
                        </button>
                      )}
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

            {editingStaff && <PersonalInfoReadOnlyNotice className="mb-3" />}

            <form onSubmit={handleSubmit} noValidate className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-x-4 sm:gap-y-3">
              <PersonNameFields
                value={formData}
                legacyFullName={editingStaff?.full_name}
                errors={formErrors}
                disabled={Boolean(editingStaff)}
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
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 disabled:opacity-60"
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
                  disabled={Boolean(editingStaff)}
                  readOnly={Boolean(editingStaff)}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (formErrors.email) setFormErrors({ ...formErrors, email: "" });
                  }}
                  onBlur={() => handleFieldBlur("email")}
                  className={`w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400 ${editingStaff ? "opacity-60" : ""}`}
                />
                {formErrors.email && <p className="mt-1 text-xs text-rose-600">{formErrors.email}</p>}
              </div>

              {!editingStaff && (
                <div className="col-span-2 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-900/20 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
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
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    {formErrors.age && <p className="mt-1 text-xs text-rose-600">{formErrors.age}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gender}</label>
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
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
                <EthiopianPhoneField id="principal-staff-phone" label={t.phoneNumber} value={formData.phone_number || ""} disabled={Boolean(editingStaff)} onChange={(phone_number) => { setFormData((prev) => ({ ...prev, phone_number })); setFormErrors((prev) => ({ ...prev, phone_number: "" })); }} error={Boolean(formErrors.phone_number)} />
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400"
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
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400"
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
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400"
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
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400"
                    />
                    {formErrors.years_of_experience && <p className="mt-1 text-xs text-rose-600">{formErrors.years_of_experience}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gender}</label>
                    <select
                      value={formData.gender}
                      disabled={Boolean(editingStaff)}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className={`w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 ${editingStaff ? "opacity-60" : ""}`}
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
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 dark:focus:ring-teal-400"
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

      {/* Deactivate Confirmation Modal */}
      {deactivateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40">
                <svg className="h-6 w-6 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {language === "am" ? "ከስራ ማገድ?" : "Deactivate staff member?"}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {language === "am"
                    ? `${deactivateTarget.staff.full_name}ን ከስራ ማገድ ይፈልጋሉ?`
                    : `Are you sure you want to deactivate ${deactivateTarget.staff.full_name}?`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeactivateTarget(null)}
                disabled={deactivatingId !== null}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300 disabled:opacity-50"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 px-4 py-3">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{t.name}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">{deactivateTarget.staff.full_name}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{t.employeeId}</dt>
                  <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200">{deactivateTarget.staff.employee_id}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{t.role}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">{formatRole(deactivateTarget.staff.role)}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{language === "am" ? "ክፍል" : "Department"}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">{deactivateTarget.staff.department || t.notAvailable}</dd>
                </div>
              </dl>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3">
              <svg className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                {language === "am"
                  ? "ይህ ሰራተኛው ወደ ስርዓቱ እንዳይገባ ያደርገዋል። መለያው እና መዝገቦቹ ይቆያሉ።"
                  : "This will prevent them from accessing the system. Their account and records are kept and can be reactivated later."}
              </p>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeactivateTarget(null)}
                disabled={deactivatingId !== null}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={confirmDeactivate}
                disabled={deactivatingId !== null}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deactivatingId !== null ? (
                  <>
                    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    {language === "am" ? "በማገድ ላይ…" : "Deactivating…"}
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                    </svg>
                    {language === "am" ? "ከስራ አግድ" : "Deactivate"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {roleChangeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <h2 className="text-lg font-bold">Change staff role</h2>
            <p className="mt-1 text-sm text-slate-500">{roleChangeTarget.full_name} — {formatRole(roleChangeTarget.role)}</p>
            <div className="mt-4 space-y-3">
              <label className="block text-sm font-semibold">Target role
                <select value={roleChangeForm.to_role} onChange={(event) => setRoleChangeForm((form) => ({ ...form, to_role: event.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700">
                  <option value="">Select role</option>
                  {allowedRoleTargets(roleChangeTarget.role).map((role) => <option key={role} value={role}>{formatRole(role)}</option>)}
                </select>
              </label>
              {roleChangeForm.to_role === "DEPARTMENT_HEAD" && (
                <label className="block text-sm font-semibold">Target department
                  <select value={roleChangeForm.target_department} onChange={(event) => setRoleChangeForm((form) => ({ ...form, target_department: event.target.value }))}
                    className="mt-1 w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700">
                    <option value="">Select department</option>
                    {departments.map((department) => <option key={department} value={department}>{department}</option>)}
                  </select>
                </label>
              )}
              <label className="block text-sm font-semibold">Reason
                <textarea value={roleChangeForm.reason} onChange={(event) => setRoleChangeForm((form) => ({ ...form, reason: event.target.value }))}
                  className="mt-1 w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700" rows={3} />
              </label>
              <label className="block text-sm font-semibold">Effective date
                <input type="date" value={roleChangeForm.effective_date} readOnly
                  className="mt-1 w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700" />
              </label>
              <label className="block text-sm font-semibold">Handover notes
                <textarea value={roleChangeForm.handover_notes} onChange={(event) => setRoleChangeForm((form) => ({ ...form, handover_notes: event.target.value }))}
                  placeholder="Open items, deadlines, documents and assets"
                  className="mt-1 w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700" rows={3} />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setRoleChangeTarget(null)} className="rounded-xl border px-4 py-2">Cancel</button>
              <button type="button" onClick={submitRoleChange} className="rounded-xl bg-indigo-700 px-4 py-2 font-semibold text-white">Submit handover</button>
            </div>
          </div>
        </div>
      )}

      {qualificationTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <h2 className="text-lg font-bold">Qualification evidence</h2>
            <p className="mt-1 text-sm text-slate-500">{qualificationTarget.full_name}</p>
            <div className="mt-4 space-y-3">
              <input value={qualificationTitle} onChange={(event) => setQualificationTitle(event.target.value)} placeholder="Qualification title"
                className="w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700" />
              <input value={qualificationField} onChange={(event) => setQualificationField(event.target.value)} placeholder="Field of study"
                className="w-full rounded-xl border px-3 py-2 dark:border-slate-600 dark:bg-slate-700" />
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setQualificationFile(event.target.files?.[0] || null)}
                className="w-full text-sm" />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setQualificationTarget(null)} className="rounded-xl border px-4 py-2">Cancel</button>
              <button type="button" onClick={uploadQualification} className="rounded-xl bg-teal-700 px-4 py-2 font-semibold text-white">Upload</button>
            </div>
          </div>
        </div>
      )}

      {idCardTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setIdCardTarget(null)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-800" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex justify-between">
              <h2 className="text-lg font-bold">Staff ID card</h2>
              <button type="button" onClick={() => setIdCardTarget(null)}>Close</button>
            </div>
            <StudentIdCard
              student={{
                student_id: idCardTarget.user_id,
                student_number: idCardTarget.employee_id,
                name: idCardTarget.full_name,
                phone: idCardTarget.phone_number,
              }}
              roleLabel={formatRole(idCardTarget.role)}
              roleColor={ROLE_COLORS[idCardTarget.role]}
              className={idCardTarget.department}
            />
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => printIdCard({
                student_id: idCardTarget.user_id,
                student_number: idCardTarget.employee_id,
                name: idCardTarget.full_name,
                phone: idCardTarget.phone_number,
              }, idCardTarget.department, undefined, language, formatRole(idCardTarget.role))}
                className="rounded-xl bg-teal-700 px-4 py-2 font-semibold text-white">Print / Save PDF</button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/40">
                <svg className="h-6 w-6 text-rose-600 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {language === "am" ? "በቋሚነት ማጥፋት?" : "Permanently delete?"}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {language === "am"
                    ? `${deleteTarget.staff.full_name}ን ከስርዓቱ ማጥፋት ይፈልጋሉ?`
                    : `Are you sure you want to permanently delete ${deleteTarget.staff.full_name}?`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingId !== null}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300 disabled:opacity-50"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/50 px-4 py-3">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{t.name}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">{deleteTarget.staff.full_name}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{t.employeeId}</dt>
                  <dd className="font-mono font-semibold text-slate-800 dark:text-slate-200">{deleteTarget.staff.employee_id}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{t.role}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">{formatRole(deleteTarget.staff.role)}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500 dark:text-slate-400">{language === "am" ? "ክፍል" : "Department"}</dt>
                  <dd className="font-semibold text-slate-800 dark:text-slate-200">{deleteTarget.staff.department || t.notAvailable}</dd>
                </div>
              </dl>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-4 py-3">
              <svg className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                {language === "am"
                  ? "ይህ እርምጃ መቀልበስ አይቻልም። የሰራተኛው መዝገብ እና የመግቢያ መለያው ሙሉ በሙሉ ይሰረዛል።"
                  : "This action cannot be undone. The staff record and their login account will be permanently removed."}
              </p>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingId !== null}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deletingId !== null}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingId !== null ? (
                  <>
                    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    {language === "am" ? "በመሰረዝ ላይ…" : "Deleting…"}
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                    </svg>
                    {language === "am" ? "በቋሚነት ሰርዝ" : "Delete permanently"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
