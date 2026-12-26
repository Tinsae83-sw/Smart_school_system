"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { principalTranslations } from "@/translations/principal";
import { API_BASE, PRINCIPAL_API_BASE, principalApi } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { isDateAfter } from "@/lib/principalValidation";
import { v, validateField, normalizePhone, type Validator } from "@/lib/validation";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";

type SchoolSettings = {
  school_id: number;
  school_name: string;
  address: string;
  phone: string;
  email: string;
  principal_name: string;
  academic_year: string;
  current_term: string;
  school_type: string;
  grades_offered: string;
  established_year: number;
  student_capacity: number;
  mission_statement?: string;
  vision_statement?: string;
};

type AcademicTerm = {
  term_number: number;
  name: string;
  start_date: string;
  end_date: string;
  exam_start_date?: string | null;
  exam_end_date?: string | null;
  break_periods?: string;
};

type AcademicCalendar = {
  calendar_id: number;
  academic_year: string;
  term_start_date: string;
  term_end_date: string;
  exam_period_start: string;
  exam_period_end: string;
  break_periods: string;
  terms?: AcademicTerm[];
  status: string;
};

type AcademicPolicy = {
  policy_id: number;
  policy_name: string;
  policy_type: string;
  content: string;
  effective_date: string;
};

type AcademicYearItem = {
  year_id: number;
  year_name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
};

type GradingScaleItem = {
  scale_id: number;
  scale_name: string;
  grade_level: number;
  min_pass_score: number | string;
};

type SchoolFeeItem = {
  fee_id: number;
  fee_name: string;
  fee_type: string;
  grade_level: number;
  amount: number | string;
  academic_year: string;
};

type RegistrationWindow = {
  is_open: boolean;
  opens_at: string | null;
  closes_at: string | null;
  is_closed: boolean;
  timezone: string;
};

const cardClass = "rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800";

function isConsecutiveAcademicYearName(value: string) {
  const match = value.trim().match(/^(\d{4})-(\d{4})$/);
  return Boolean(match && Number(match[2]) === Number(match[1]) + 1);
}

function canonicalAcademicYearName(value: string) {
  return value.trim().replace(/^(\d{4})\/(\d{4})$/, "$1-$2");
}

export default function SchoolSettingsPage() {
  const { language } = useLanguage();
  const t = principalTranslations[language];
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [calendar, setCalendar] = useState<AcademicCalendar | null>(null);
  const [policies, setPolicies] = useState<AcademicPolicy[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearItem[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScaleItem[]>([]);
  const [schoolFees, setSchoolFees] = useState<SchoolFeeItem[]>([]);
  const [registrationWindow, setRegistrationWindow] = useState<RegistrationWindow | null>(null);
  const [registrationForm, setRegistrationForm] = useState({ opens_at: "", closes_at: "" });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"general" | "academic" | "years" | "grading" | "fees" | "policies" | "registration" | "security">("general");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [showYearModal, setShowYearModal] = useState(false);
  const [showScaleModal, setShowScaleModal] = useState(false);
  const [showFeeModal, setShowFeeModal] = useState(false);

  const [formData, setFormData] = useState<Partial<SchoolSettings>>({});
  const [calendarFormData, setCalendarFormData] = useState<Partial<AcademicCalendar>>({});
  const [policyFormData, setPolicyFormData] = useState<Partial<AcademicPolicy>>({});
  const [yearForm, setYearForm] = useState({ year_name: "", start_date: "", end_date: "" });
  const [scaleForm, setScaleForm] = useState({ scale_name: "", grade_level: "0", min_pass_score: "50" });
  const [feeForm, setFeeForm] = useState({ fee_name: "", fee_type: "TUITION", grade_level: "0", amount: "", academic_year: "2025-2026", description: "" });
  const [settingsErrors, setSettingsErrors] = useState<Record<string, string>>({});
  const [calendarErrors, setCalendarErrors] = useState<Record<string, string>>({});
  const [policyErrors, setPolicyErrors] = useState<Record<string, string>>({});
  const [extraErrors, setExtraErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Shared field validators (used for blur checks and merged into submit validation).
  const settingsFieldValidators: Record<string, Validator[]> = {
    school_name: [v.required("School name"), v.minLength(2, "School name"), v.maxLength(200, "School name")],
    principal_name: [v.required("Principal name"), v.minLength(2, "Principal name"), v.name("Principal name"), v.noDigits("Principal name"), v.maxLength(100, "Principal name")],
    address: [v.required("Address"), v.minLength(3, "Address"), v.maxLength(300, "Address")],
    phone: [v.required("Phone"), v.phone("Phone")],
    email: [v.required("Email"), v.email("Email")],
    school_type: [v.required("School type"), v.enum(["Secondary", "High School", "Preparatory"], "School type")],
    grades_offered: [v.required("Grades offered"), v.maxLength(100, "Grades offered")],
    student_capacity: [v.required("Student capacity"), v.number({ label: "Student capacity", integer: true, min: 1, max: 100000 })],
    academic_year: [v.required("Academic year"), v.maxLength(50, "Academic year")],
    current_term: [v.required("Current term"), v.enum(["First Semester", "Second Semester"], "Current term")],
    mission_statement: [v.maxLength(2000, "Mission statement")],
    vision_statement: [v.maxLength(2000, "Vision statement")],
  };

  const calendarFieldValidators: Record<string, Validator[]> = {
    academic_year: [
      v.required("Academic year"),
      (value) => {
        const name = String(value || "").trim();
        return isConsecutiveAcademicYearName(name) || name === calendar?.academic_year
          ? null
          : language === "am"
            ? "የትምህርት ዓመቱ ተከታታይ የግሪጎሪያን ዓመታትን በYYYY-YYYY ቅርጸት መጠቀም አለበት።"
            : "Academic year must use consecutive Gregorian years in YYYY-YYYY format.";
      }
    ],
  };

  const policyFieldValidators: Record<string, Validator[]> = {
    policy_name: [v.required("Policy name"), v.minLength(3, "Policy name"), v.maxLength(200, "Policy name")],
    policy_type: [v.required("Policy type"), v.enum(["ATTENDANCE", "GRADING", "DISCIPLINE", "UNIFORM", "ACADEMIC", "BEHAVIOR", "OTHER"], "Policy type")],
    content: [v.required("Policy content"), v.minLength(10, "Policy content"), v.maxLength(10000, "Policy content")],
    effective_date: [v.required("Effective date"), v.date("Effective date")],
  };

  const yearFieldValidators: Record<string, Validator[]> = {
    year_name: [
      v.required("Academic year"),
      (value) => isConsecutiveAcademicYearName(String(value || ""))
        ? null
        : language === "am"
          ? "የትምህርት ዓመቱ ተከታታይ የግሪጎሪያን ዓመታትን በYYYY-YYYY ቅርጸት መጠቀም አለበት።"
          : "Academic year must use consecutive Gregorian years in YYYY-YYYY format."
    ],
    start_date: [v.required("Start date"), v.date("Start date")],
    end_date: [v.required("End date"), v.date("End date"), v.dateAfter("start_date", "End date", "End date must be after start date.")],
  };

  const scaleFieldValidators: Record<string, Validator[]> = {
    scale_name: [v.required("Scale name"), v.minLength(2, "Scale name"), v.maxLength(100, "Scale name")],
    grade_level: [v.required("Grade level"), v.number({ label: "Grade level", integer: true, min: 0, max: 12 })],
    min_pass_score: [v.required("Minimum pass score"), v.number({ label: "Minimum pass score", min: 0, max: 100 })],
  };

  const passwordFieldValidators: Record<string, Validator[]> = {
    current_password: [v.currentPassword("Current password")],
    new_password: [v.required("New password"), v.password("New password")],
    confirm_password: [v.required("Confirm new password"), v.matches("new_password", "Passwords do not match.")],
  };

  const feeFieldValidators: Record<string, Validator[]> = {
    fee_name: [v.required("Fee name"), v.minLength(2, "Fee name"), v.maxLength(200, "Fee name")],
    fee_type: [v.required("Fee type"), v.enum(["TUITION", "REGISTRATION", "LAB", "LIBRARY", "EXTRACURRICULAR", "OTHER"], "Fee type")],
    grade_level: [v.required("Grade level"), v.number({ label: "Grade level", integer: true, min: 0, max: 12 })],
    amount: [v.required("Fee amount"), v.positive("Fee amount")],
    academic_year: [v.required("Academic year"), v.pattern(/^\d{4}(-\d{4})?$/, "Enter a valid academic year (e.g. 2025-2026).")],
    description: [v.maxLength(500, "Description")],
  };

  function blurField<T extends Record<string, unknown>>(
    form: T,
    validators: Record<string, Validator[]>,
    setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
    field: string,
  ) {
    const rules = validators[field];
    if (!rules) return;
    const message = validateField(form[field], rules, form as unknown as Record<string, unknown>);
    setErrors((prev) => ({ ...prev, [field]: message ?? "" }));
  }
  const fetchSettingsRef = useRef<{ isFetching: boolean }>({ isFetching: false });

  const fetchSettings = useCallback(async () => {
    if (fetchSettingsRef.current.isFetching) return;
    fetchSettingsRef.current.isFetching = true;
    setLoading(true);

    try {
      const [settingsRes, calendarRes, policiesRes, yearsRes, scalesRes, feesRes, registrationRes] = await Promise.all([
        principalApi.get("/settings"),
        principalApi.get("/academic-calendar"),
        principalApi.get("/settings/policies"),
        principalApi.get("/settings/academic-year"),
        principalApi.get("/settings/grading-scale"),
        principalApi.get("/settings/fees"),
        principalApi.get("/settings/registration-window"),
      ]);

      if (settingsRes.ok) setSettings(await settingsRes.json());
      if (calendarRes.ok) setCalendar(await calendarRes.json());
      if (policiesRes.ok) setPolicies(await policiesRes.json());
      if (yearsRes.ok) setAcademicYears(await yearsRes.json());
      if (scalesRes.ok) setGradingScales(await scalesRes.json());
      if (feesRes.ok) setSchoolFees(await feesRes.json());
      if (registrationRes.ok) {
        const window = await registrationRes.json();
        setRegistrationWindow(window);
        setRegistrationForm({
          opens_at: window.opens_at ? String(window.opens_at).slice(0, 16) : "",
          closes_at: window.closes_at ? String(window.closes_at).slice(0, 16) : "",
        });
      }
    } catch (error) {
      console.error(error);
      setStatusMessage({ type: "error", message: language === "am" ? "የትምህርት ቤት ቅንብሮችን መጫን አልተቻለም።" : "Failed to load school settings." });
    } finally {
      setLoading(false);
      fetchSettingsRef.current.isFetching = false;
    }
  }, [language]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  function handleEdit() {
    if (settings) {
      setFormData(settings);
      setShowModal(true);
    }
  }

  function buildDefaultTerms(cal: AcademicCalendar | null): AcademicTerm[] {
    const raw = Array.isArray(cal?.terms) ? cal!.terms! : [];
    const t1 = raw.find((item) => Number(item.term_number) === 1) || raw[0];
    const t2 = raw.find((item) => Number(item.term_number) === 2) || raw[1];
    return [
      {
        term_number: 1,
        name: t1?.name || "Term 1 (Semester 1)",
        start_date: (t1?.start_date || cal?.term_start_date || "").split("T")[0],
        end_date: (t1?.end_date || "").split("T")[0],
        exam_start_date: (t1?.exam_start_date || "").split("T")[0],
        exam_end_date: (t1?.exam_end_date || "").split("T")[0],
        break_periods: t1?.break_periods || "",
      },
      {
        term_number: 2,
        name: t2?.name || "Term 2 (Semester 2)",
        start_date: (t2?.start_date || "").split("T")[0],
        end_date: (t2?.end_date || cal?.term_end_date || "").split("T")[0],
        exam_start_date: (t2?.exam_start_date || cal?.exam_period_start || "").split("T")[0],
        exam_end_date: (t2?.exam_end_date || cal?.exam_period_end || "").split("T")[0],
        break_periods: t2?.break_periods || "",
      },
    ];
  }

  function handleEditCalendar() {
    if (calendar) {
      setCalendarErrors({});
      setCalendarFormData({
        ...calendar,
        terms: buildDefaultTerms(calendar),
      });
      setShowCalendarModal(true);
    }
  }

  function handleAddPolicy() {
    setPolicyFormData({});
    setShowPolicyModal(true);
  }

  function handleEditPolicy(policy: AcademicPolicy) {
    setPolicyFormData(policy);
    setShowPolicyModal(true);
  }

  function handleDeletePolicy(policyId: number) {
    if (confirm(language === "am" ? "ይህን ፖሊሲ መሰረዝ ይፈልጋሉ?" : "Are you sure you want to delete this policy?")) {
      fetch(`${PRINCIPAL_API_BASE}/settings/policies/${policyId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken('PRINCIPAL')}` },
      })
        .then((res) => {
          if (res.ok) {
            setStatusMessage({ type: "success", message: language === "am" ? "ፖሊሲው ተሰርዟል።" : "Policy deleted successfully." });
            fetchSettings();
          } else {
            setStatusMessage({ type: "error", message: language === "am" ? "ፖሊሲውን መሰረዝ አልተቻለም።" : "Failed to delete policy." });
          }
        })
        .catch(() => setStatusMessage({ type: "error", message: language === "am" ? "ፖሊሲውን መሰረዝ አልተቻለም።" : "Failed to delete policy." }));
    }
  }

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    for (const [field, rules] of Object.entries(settingsFieldValidators)) {
      if (field === "phone" && settings && formData.phone === settings.phone) continue;
      const msg = validateField(
        (formData as unknown as Record<string, unknown>)[field],
        rules,
        formData as unknown as Record<string, unknown>,
      );
      if (msg) errors[field] = msg;
    }
    setSettingsErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);

    // Optimistic update
    if (settings) {
      setSettings({ ...settings, ...formData } as SchoolSettings);
    }

    fetch(`${PRINCIPAL_API_BASE}/settings`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken('PRINCIPAL')}`,
      },
      body: JSON.stringify({
        ...formData,
        phone: settings && formData.phone === settings.phone
          ? formData.phone
          : normalizePhone(formData.phone || "") || formData.phone,
        email: (formData.email || "").trim().toLowerCase(),
      }),
    })
      .then(async (res) => {
        if (res.ok) {
          setStatusMessage({ type: "success", message: language === "am" ? "የትምህርት ቤቱ ቅንብሮች ተዘምነዋል።" : "School settings updated successfully." });
          setShowModal(false);
          await fetchSettings();
        } else {
          const errorData = await res.json();
          setStatusMessage({ type: "error", message: errorData.error || (language === "am" ? "የትምህርት ቤቱን ቅንብሮች ማዘመን አልተቻለም።" : "Failed to update school settings.") });
          await fetchSettings(); // Revert on error
        }
      })
      .catch(async (error) => {
        setStatusMessage({ type: "error", message: language === "am" ? "የትምህርት ቤቱን ቅንብሮች ማዘመን አልተቻለም።" : "Failed to update school settings." });
        await fetchSettings(); // Revert on error
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  }

  function handleSaveCalendar(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const terms = buildDefaultTerms(calendarFormData as AcademicCalendar);
    const [term1, term2] = terms;

    if (!calendarFormData.academic_year || !calendarFormData.academic_year.trim()) {
      errors.academic_year = "Academic year is required.";
    }
    if (!term1.start_date) errors.t1_start = "Term 1 start date is required.";
    if (!term1.end_date) errors.t1_end = "Term 1 end date is required.";
    else if (term1.start_date && !isDateAfter(term1.start_date, term1.end_date)) {
      errors.t1_end = "Term 1 end date must be after Term 1 start date.";
    }
    if (term1.exam_start_date && term1.exam_end_date && !isDateAfter(term1.exam_start_date, term1.exam_end_date, true)) {
      errors.t1_exam = "Term 1 exam end cannot be before exam start.";
    }

    if (!term2.start_date) errors.t2_start = "Term 2 start date is required.";
    else if (term1.end_date && !isDateAfter(term1.end_date, term2.start_date, true)) {
      errors.t2_start = "Term 2 start date cannot be earlier than Term 1 end date.";
    }
    if (!term2.end_date) errors.t2_end = "Term 2 end date is required.";
    else if (term2.start_date && !isDateAfter(term2.start_date, term2.end_date)) {
      errors.t2_end = "Term 2 end date must be after Term 2 start date.";
    }
    if (term2.exam_start_date && term2.exam_end_date && !isDateAfter(term2.exam_start_date, term2.exam_end_date, true)) {
      errors.t2_exam = "Term 2 exam end cannot be before exam start.";
    }
    const updatedYearName = String(calendarFormData.academic_year || "").trim();
    const yearBeingUpdated = calendarFormData.calendar_id ?? calendar?.calendar_id;
    const otherYears = academicYears.filter((year) => year.year_id !== yearBeingUpdated);
    if (updatedYearName && otherYears.some((year) => canonicalAcademicYearName(year.year_name) === canonicalAcademicYearName(updatedYearName))) {
      errors.academic_year = language === "am" ? "ይህ የትምህርት ዓመት አስቀድሞ አለ።" : "This academic year already exists.";
    }
    if (term1.start_date && term2.end_date) {
      const start = new Date(`${term1.start_date}T00:00:00Z`).getTime();
      const end = new Date(`${term2.end_date}T00:00:00Z`).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end) &&
          otherYears.some((year) => start <= new Date(year.end_date).getTime() && end >= new Date(year.start_date).getTime())) {
        errors.t1_start = language === "am"
          ? "የቀን ክልሉ ከሌላ የትምህርት ዓመት ጋር ይደራረባል።"
          : "These dates overlap another academic year.";
      }
    }
    // Merge shared validators for fields not covered above.
    for (const [field, rules] of Object.entries(calendarFieldValidators)) {
      if (!errors[field]) {
        const msg = validateField(
          (calendarFormData as unknown as Record<string, unknown>)[field],
          rules,
          calendarFormData as unknown as Record<string, unknown>,
        );
        if (msg) errors[field] = msg;
      }
    }

    setCalendarErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);

    const payload = {
      academic_year: calendarFormData.academic_year?.trim(),
      term_start_date: term1.start_date,
      term_end_date: term2.end_date,
      exam_period_start: term2.exam_start_date || term2.end_date,
      exam_period_end: term2.exam_end_date || term2.end_date,
      break_periods: calendarFormData.break_periods || `${term1.break_periods || ""} ${term2.break_periods || ""}`.trim(),
      terms,
    };

    fetch(`${PRINCIPAL_API_BASE}/academic-calendar`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken('PRINCIPAL')}`,
      },
      body: JSON.stringify(payload),
    })
      .then(async (res) => {
        if (res.ok) {
          setStatusMessage({ type: "success", message: language === "am" ? "የትምህርት ዘመን ቀን መቁጠሪያው ተዘምኗል።" : "2-Term Academic calendar updated successfully." });
          setShowCalendarModal(false);
          await fetchSettings();
        } else {
          const errorData = await res.json();
          setStatusMessage({ type: "error", message: errorData.error || (language === "am" ? "የትምህርት ዘመን ቀን መቁጠሪያውን ማዘመን አልተቻለም።" : "Failed to update academic calendar.") });
          await fetchSettings();
        }
      })
      .catch(async () => {
        setStatusMessage({ type: "error", message: language === "am" ? "የትምህርት ዘመን ቀን መቁጠሪያውን ማዘመን አልተቻለም።" : "Failed to update academic calendar." });
        await fetchSettings();
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  }

  function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!policyFormData.policy_name || policyFormData.policy_name.trim().length < 3) {
      errors.policy_name = "Policy name must be at least 3 characters.";
    }
    if (!policyFormData.policy_type) {
      errors.policy_type = "Policy type is required.";
    }
    if (!policyFormData.content || policyFormData.content.trim().length < 10) {
      errors.content = "Policy content must be at least 10 characters.";
    }
    if (!policyFormData.effective_date) {
      errors.effective_date = "Effective date is required.";
    }
    // Merge shared validators (enum checks, length limits, date format).
    for (const [field, rules] of Object.entries(policyFieldValidators)) {
      if (!errors[field]) {
        const msg = validateField(
          (policyFormData as unknown as Record<string, unknown>)[field],
          rules,
          policyFormData as unknown as Record<string, unknown>,
        );
        if (msg) errors[field] = msg;
      }
    }
    setPolicyErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);

    const url = policyFormData.policy_id
      ? `${PRINCIPAL_API_BASE}/settings/policies/${policyFormData.policy_id}`
      : `${PRINCIPAL_API_BASE}/settings/policies`;

    const method = policyFormData.policy_id ? "PUT" : "POST";

    // Optimistic update
    if (policyFormData.policy_id) {
      setPolicies(policies.map(p => p.policy_id === policyFormData.policy_id ? { ...p, ...policyFormData } as AcademicPolicy : p));
    } else {
      setPolicies([...policies, { ...policyFormData, policy_id: Date.now() } as AcademicPolicy]);
    }

    fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken('PRINCIPAL')}`,
      },
      body: JSON.stringify(policyFormData),
    })
      .then(async (res) => {
        if (res.ok) {
          setStatusMessage({ type: "success", message: language === "am" ? "ፖሊሲው ተቀምጧል።" : "Policy saved successfully." });
          setShowPolicyModal(false);
          await fetchSettings();
        } else {
          const errorData = await res.json();
          setStatusMessage({ type: "error", message: errorData.error || (language === "am" ? "ፖሊሲውን ማስቀመጥ አልተቻለም።" : "Failed to save policy.") });
          await fetchSettings(); // Revert on error
        }
      })
      .catch(async (error) => {
        setStatusMessage({ type: "error", message: language === "am" ? "ፖሊሲውን ማስቀመጥ አልተቻለም።" : "Failed to save policy." });
        await fetchSettings(); // Revert on error
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  }

  async function handleSaveAcademicYear(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    const yearName = yearForm.year_name.trim();
    if (!isConsecutiveAcademicYearName(yearName)) {
      errors.year_name = language === "am"
        ? "የትምህርት ዓመቱ ተከታታይ የግሪጎሪያን ዓመታትን በYYYY-YYYY ቅርጸት መጠቀም አለበት።"
        : "Academic year must use consecutive Gregorian years in YYYY-YYYY format.";
    }
    if (!yearForm.start_date) errors.start_date = "Start date is required.";
    if (!yearForm.end_date) errors.end_date = "End date is required.";
    else if (yearForm.start_date && !isDateAfter(yearForm.start_date, yearForm.end_date)) {
      errors.end_date = "End date must be after start date.";
    }
    if (yearName && isConsecutiveAcademicYearName(yearName)) {
      if (academicYears.some((year) => canonicalAcademicYearName(year.year_name) === yearName)) {
        errors.year_name = language === "am" ? "ይህ የትምህርት ዓመት አስቀድሞ አለ።" : "This academic year already exists.";
      }
      if (yearForm.start_date && yearForm.end_date) {
        const start = new Date(`${yearForm.start_date}T00:00:00Z`).getTime();
        const end = new Date(`${yearForm.end_date}T00:00:00Z`).getTime();
        if (!Number.isNaN(start) && !Number.isNaN(end) &&
            academicYears.some((year) => start <= new Date(year.end_date).getTime() && end >= new Date(year.start_date).getTime())) {
          errors.start_date = language === "am"
            ? "የቀን ክልሉ ከሌላ የትምህርት ዓመት ጋር ይደራረባል።"
            : "These dates overlap another academic year.";
        }
      }
    }
    // Merge shared validators.
    for (const [field, rules] of Object.entries(yearFieldValidators)) {
      if (!errors[field]) {
        const msg = validateField(yearForm[field as keyof typeof yearForm], rules, yearForm as unknown as Record<string, unknown>);
        if (msg) errors[field] = msg;
      }
    }
    setExtraErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/settings/academic-year", {
        year_name: yearForm.year_name.trim(),
        start_date: yearForm.start_date,
        end_date: yearForm.end_date,
        terms: [],
        breaks: [],
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Academic year configured successfully." });
        setShowYearModal(false);
        setYearForm({ year_name: "", start_date: "", end_date: "" });
        await fetchSettings();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to create academic year." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to create academic year." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSaveGradingScale(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (scaleForm.scale_name.trim().length < 2) errors.scale_name = "Scale name must be at least 2 characters.";
    const gl = Number(scaleForm.grade_level);
    if (!Number.isInteger(gl) || gl < 0 || gl > 12) errors.grade_level = "Grade level must be 0 (all) or 1–12.";
    const passScore = Number(scaleForm.min_pass_score);
    if (!Number.isFinite(passScore) || passScore < 0 || passScore > 100) errors.min_pass_score = "Minimum pass score must be 0–100.";
    // Merge shared validators.
    for (const [field, rules] of Object.entries(scaleFieldValidators)) {
      if (!errors[field]) {
        const msg = validateField(scaleForm[field as keyof typeof scaleForm], rules, scaleForm as unknown as Record<string, unknown>);
        if (msg) errors[field] = msg;
      }
    }
    setExtraErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/settings/grading-scale", {
        scale_name: scaleForm.scale_name.trim(),
        grade_level: gl,
        min_pass_score: passScore,
        grading_criteria: [
          { min: 90, max: 100, letter: "A", description: "Excellent" },
          { min: 80, max: 89, letter: "B", description: "Very Good" },
          { min: 70, max: 79, letter: "C", description: "Good" },
          { min: 50, max: 69, letter: "D", description: "Satisfactory" },
          { min: 0, max: 49, letter: "F", description: "Fail" },
        ],
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "Grading scale saved successfully." });
        setShowScaleModal(false);
        setScaleForm({ scale_name: "", grade_level: "0", min_pass_score: "50" });
        await fetchSettings();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to save grading scale." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to save grading scale." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSaveFee(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (feeForm.fee_name.trim().length < 2) errors.fee_name = "Fee name must be at least 2 characters.";
    const gl = Number(feeForm.grade_level);
    if (!Number.isInteger(gl) || gl < 0 || gl > 12) errors.grade_level = "Grade level must be 0 (all) or 1–12.";
    const amt = Number(feeForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) errors.amount = "Fee amount must be greater than 0.";
    if (!feeForm.academic_year.trim()) errors.academic_year = "Academic year is required.";
    // Merge shared validators (fee_type enum, amount, academic year format).
    for (const [field, rules] of Object.entries(feeFieldValidators)) {
      if (!errors[field]) {
        const msg = validateField(feeForm[field as keyof typeof feeForm], rules, feeForm as unknown as Record<string, unknown>);
        if (msg) errors[field] = msg;
      }
    }
    setExtraErrors(errors);
    if (Object.keys(errors).length > 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await principalApi.post("/settings/fees", {
        fee_name: feeForm.fee_name.trim(),
        fee_type: feeForm.fee_type,
        grade_level: gl,
        amount: amt,
        academic_year: feeForm.academic_year.trim(),
        description: feeForm.description.trim(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: "School fee saved successfully." });
        setShowFeeModal(false);
        setFeeForm({ fee_name: "", fee_type: "TUITION", grade_level: "0", amount: "", academic_year: "2025-2026", description: "" });
        await fetchSettings();
      } else {
        setStatusMessage({ type: "error", message: data.error || "Failed to save school fee." });
      }
    } catch {
      setStatusMessage({ type: "error", message: "Failed to save school fee." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    for (const [field, rules] of Object.entries(passwordFieldValidators)) {
      const msg = validateField(
        passwordForm[field as keyof typeof passwordForm],
        rules,
        passwordForm as unknown as Record<string, unknown>,
      );
      if (msg) errors[field] = msg;
    }
    if (passwordForm.new_password && passwordForm.new_password === passwordForm.current_password) {
      errors.new_password = "New password must be different from the current password.";
    }
    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0 || passwordSaving) return;

    setPasswordSaving(true);
    try {
      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken('PRINCIPAL')}`,
        },
        body: JSON.stringify({
          currentPassword: passwordForm.current_password,
          newPassword: passwordForm.new_password,
          confirmPassword: passwordForm.confirm_password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setStatusMessage({ type: "success", message: language === "am" ? "የይለፍ ቃልዎ ተቀይሯል።" : "Password changed successfully." });
        setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
        setPasswordErrors({});
      } else {
        setStatusMessage({ type: "error", message: data.error || (language === "am" ? "የይለፍ ቃልን መቀየር አልተቻለም።" : "Failed to change password.") });
      }
    } catch {
      setStatusMessage({ type: "error", message: language === "am" ? "የይለፍ ቃልን መቀየር አልተቻለም።" : "Failed to change password." });
    } finally {
      setPasswordSaving(false);
    }
  }

  function getStatusLabel(status: string) {
    if (language === "en") return status;
    return status === "ACTIVE" ? "ንቁ" : status.replaceAll("_", " ");
  }

  function getSchoolTypeLabel(schoolType: string) {
    if (language === "en") return schoolType;
    const labels: Record<string, string> = {
      Secondary: t.secondarySchool,
      "High School": t.highSchool,
      Preparatory: t.preparatorySchool,
    };
    return labels[schoolType] || schoolType;
  }

  function getTermLabel(term: string) {
    if (language === "en") return term;
    const labels: Record<string, string> = {
      "First Semester": t.firstSemester,
      "Second Semester": t.secondSemester,
    };
    return labels[term] || term;
  }

  function getPolicyTypeLabel(policyType: string) {
    if (language === "en") return policyType;
    const labels: Record<string, string> = {
      ATTENDANCE: t.attendance,
      GRADING: t.grading,
      DISCIPLINE: t.discipline,
      UNIFORM: t.uniform,
      ACADEMIC: t.academic,
      BEHAVIOR: t.behavior,
      OTHER: t.other,
    };
    return labels[policyType] || policyType;
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.schoolSettings}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.settingsSubtitle}</p>
      </div>

      {statusMessage && (
        <div className={`mb-6 rounded-xl px-4 py-3 text-sm ${
          statusMessage.type === "success" ? "bg-orange-50 dark:bg-orange-900/30 text-orange-800 dark:text-orange-300 border border-orange-200 dark:border-orange-800" : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
        }`}>
          {statusMessage.message}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 border-b border-slate-200 dark:border-slate-700 overflow-x-auto">
        <nav className="flex gap-8">
          <button
            onClick={() => setActiveTab("general")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "general"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t.generalInformation}
          </button>
          <button
            onClick={() => setActiveTab("academic")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "academic"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t.academicCalendar}
          </button>
          <button
            onClick={() => setActiveTab("registration")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "registration"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
            }`}
          >
            Registration
          </button>
          <button
            onClick={() => setActiveTab("years")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "years"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Academic Years ({academicYears.length})
          </button>
          <button
            onClick={() => setActiveTab("grading")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "grading"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            Grading Scales ({gradingScales.length})
          </button>
          <button
            onClick={() => setActiveTab("fees")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "fees"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            School Fees ({schoolFees.length})
          </button>
          <button
            onClick={() => setActiveTab("policies")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "policies"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {t.schoolPolicies}
          </button>
          <button
            onClick={() => setActiveTab("security")}
            className={`pb-3 text-sm font-medium transition whitespace-nowrap ${
              activeTab === "security"
                ? "border-b-2 border-orange-600 text-orange-600"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            {language === "am" ? "ደህንነት" : "Security"}
          </button>
        </nav>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400 shadow-sm border border-slate-200 dark:border-slate-700">
          {t.loadingPage}
        </div>
      ) : (
        <>
          {activeTab === "general" && settings && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.schoolInformation}</h2>
                  <button
                    onClick={handleEdit}
                    className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
                  >
                    {t.editSettings}
                  </button>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.schoolName}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.school_name}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.principalName}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.principal_name}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.address}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.address}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.phone}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.phone}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.email}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.schoolTypeLabel}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{getSchoolTypeLabel(settings.school_type)}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gradesOfferedLabel}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.grades_offered}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.establishedYear}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.established_year}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.studentCapacity}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.student_capacity}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.currentAcademicYear}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.academic_year}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.currentTerm}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{getTermLabel(settings.current_term)}</p>
                  </div>
                </div>

                {settings.mission_statement && (
                  <div className="mt-6">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.missionStatement}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.mission_statement}</p>
                  </div>
                )}

                {settings.vision_statement && (
                  <div className="mt-6">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.visionStatement}</label>
                    <p className="text-sm text-slate-900 dark:text-white">{settings.vision_statement}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "academic" && calendar && (
            <div className="space-y-4">
              <div className="rounded-xl bg-white dark:bg-slate-800 p-5 border border-slate-200 dark:border-slate-700">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.academicCalendar} — {calendar.academic_year}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">2-Term academic year schedule shared with VP Academic for semester planning</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      calendar.status === "ACTIVE" ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300" : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                    }`}>
                      {getStatusLabel(calendar.status)}
                    </span>
                    <button
                      onClick={handleEditCalendar}
                      className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 transition"
                    >
                      {t.editCalendar}
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {buildDefaultTerms(calendar).map((term) => (
                    <div key={term.term_number} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-teal-800 dark:text-teal-300">{term.name}</span>
                        <span className="rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Term {term.term_number}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">Start Date</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{term.start_date ? new Date(term.start_date).toLocaleDateString() : "Not set"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">End Date</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{term.end_date ? new Date(term.end_date).toLocaleDateString() : "Not set"}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">Exam Period</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {term.exam_start_date ? new Date(term.exam_start_date).toLocaleDateString() : "—"} – {term.exam_end_date ? new Date(term.exam_end_date).toLocaleDateString() : "—"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">Breaks</span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">{term.break_periods || "None listed"}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "registration" && (
            <div className={`${cardClass} max-w-2xl p-6`}>
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Student Registration Window</h2>
                <p className="mt-1 text-sm text-slate-500">Times use Africa/Addis_Ababa (UTC+3).</p>
              </div>
              <div className={`mb-6 rounded-xl px-4 py-3 text-sm font-semibold ${registrationWindow?.is_open ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                {registrationWindow?.is_open ? "Registration is open" : registrationWindow?.is_closed ? "Registration is closed immediately" : "Registration is closed"}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium">Opening date and time</label>
                  <input type="datetime-local" value={registrationForm.opens_at} onChange={e => setRegistrationForm(v => ({ ...v, opens_at: e.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 dark:border-slate-600 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-sm font-medium">Closing date and time</label>
                  <input type="datetime-local" value={registrationForm.closes_at} onChange={e => setRegistrationForm(v => ({ ...v, closes_at: e.target.value }))} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2.5 dark:border-slate-600 dark:bg-slate-800" />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await principalApi.put("/settings/registration-window", registrationForm);
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                      setStatusMessage({ type: "error", message: data?.error || "Failed to update registration window." });
                      return;
                    }
                    setRegistrationWindow(data);
                    setStatusMessage({ type: "success", message: "Registration window updated." });
                  }}
                  className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white"
                >
                  Save window
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await principalApi.put("/settings/registration-window", { close_now: true });
                    const data = await res.json().catch(() => null);
                    if (!res.ok) {
                      setStatusMessage({ type: "error", message: data?.error || "Failed to close registration." });
                      return;
                    }
                    setRegistrationWindow(data);
                    setStatusMessage({ type: "success", message: "Registration closed immediately." });
                  }}
                  className="rounded-xl border border-rose-300 px-5 py-2.5 text-sm font-semibold text-rose-700"
                >
                  Close immediately
                </button>
              </div>
            </div>
          )}

          {activeTab === "years" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Academic Years</h2>
                <button
                  onClick={() => { setExtraErrors({}); setShowYearModal(true); }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  Add Academic Year
                </button>
              </div>
              {academicYears.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No academic years configured.</p>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="px-4 py-3">Year</th>
                      <th className="px-4 py-3">Start Date</th>
                      <th className="px-4 py-3">End Date</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {academicYears.map((y) => (
                      <tr key={y.year_id}>
                        <td className="px-4 py-3 text-sm font-medium">{y.year_name}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{new Date(y.start_date).toLocaleDateString()}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{new Date(y.end_date).toLocaleDateString()}</td>
                        <td className="px-4 py-3 text-xs font-medium">{y.is_current ? "Current" : "Past"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "grading" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Grading Scales</h2>
                <button
                  onClick={() => { setExtraErrors({}); setShowScaleModal(true); }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  Add Grading Scale
                </button>
              </div>
              {gradingScales.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No grading scales configured.</p>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="px-4 py-3">Scale Name</th>
                      <th className="px-4 py-3">Grade Level</th>
                      <th className="px-4 py-3">Min Pass Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {gradingScales.map((s) => (
                      <tr key={s.scale_id}>
                        <td className="px-4 py-3 text-sm font-medium">{s.scale_name}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{s.grade_level === 0 ? "All Grades" : `Grade ${s.grade_level}`}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{String(s.min_pass_score)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "fees" && (
            <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">School Fees</h2>
                <button
                  onClick={() => { setExtraErrors({}); setShowFeeModal(true); }}
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  Add School Fee
                </button>
              </div>
              {schoolFees.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No school fees configured.</p>
              ) : (
                <table className="min-w-full">
                  <thead className="bg-slate-50 dark:bg-slate-700">
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="px-4 py-3">Fee Name</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Grade</th>
                      <th className="px-4 py-3">Amount (ETB)</th>
                      <th className="px-4 py-3">Academic Year</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {schoolFees.map((f) => (
                      <tr key={f.fee_id}>
                        <td className="px-4 py-3 text-sm font-medium">{f.fee_name}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{f.fee_type}</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{f.grade_level === 0 ? "All Grades" : `Grade ${f.grade_level}`}</td>
                        <td className="px-4 py-3 text-sm font-medium">{Number(f.amount).toLocaleString()} ETB</td>
                        <td className="px-4 py-3 text-sm text-slate-500">{f.academic_year}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === "policies" && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.schoolPolicies}</h2>
                  <button
                    onClick={handleAddPolicy}
                    className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition"
                  >
                    {t.addPolicy}
                  </button>
                </div>
                {policies.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noPolicies}</div>
                ) : (
                  <div className="space-y-4">
                    {policies.map((policy) => (
                      <div key={policy.policy_id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h3 className="font-medium text-slate-900 dark:text-white">{policy.policy_name}</h3>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleEditPolicy(policy)}
                              className="text-sm text-orange-600 hover:text-orange-700 dark:hover:text-orange-400"
                            >
                              {t.edit}
                            </button>
                            <button
                              onClick={() => handleDeletePolicy(policy.policy_id)}
                              className="text-sm text-rose-600 hover:text-rose-700 dark:hover:text-rose-400"
                            >
                              {t.delete}
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400 mb-2">{policy.content}</p>
                        <div className="flex gap-4 text-xs text-slate-400 dark:text-slate-500">
                          <span>{t.type}: {getPolicyTypeLabel(policy.policy_type)}</span>
                          <span>{t.effective}: {new Date(policy.effective_date).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "security" && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
                  {language === "am" ? "የይለፍ ቃል ለውጥ" : "Change Password"}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                  {language === "am"
                    ? "የአካውንትዎን የይለፍ ቃል ለማዘመን የአሁኑን የይለፍ ቃል ያረጋግጡ።"
                    : "Verify your current password to set a new one. Other active sessions will be signed out."}
                </p>
                <form onSubmit={handleChangePassword} noValidate className="max-w-xl space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {language === "am" ? "የአሁኑ የይለፍ ቃል" : "Current Password"}
                    </label>
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={passwordForm.current_password}
                      onChange={(e) => {
                        setPasswordForm({ ...passwordForm, current_password: e.target.value });
                        if (passwordErrors.current_password) setPasswordErrors({ ...passwordErrors, current_password: "" });
                      }}
                      onBlur={() => blurField(passwordForm, passwordFieldValidators, setPasswordErrors, "current_password")}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    {passwordErrors.current_password && <p className="mt-1 text-xs text-rose-600">{passwordErrors.current_password}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {language === "am" ? "አዲስ የይለፍ ቃል" : "New Password"}
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={passwordForm.new_password}
                      onChange={(e) => {
                        setPasswordForm({ ...passwordForm, new_password: e.target.value });
                        if (passwordErrors.new_password) setPasswordErrors({ ...passwordErrors, new_password: "" });
                      }}
                      onBlur={() => blurField(passwordForm, passwordFieldValidators, setPasswordErrors, "new_password")}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    {passwordErrors.new_password && <p className="mt-1 text-xs text-rose-600">{passwordErrors.new_password}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {language === "am" ? "አዲሱን የይለፍ ቃል ያረጋግጡ" : "Confirm New Password"}
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={passwordForm.confirm_password}
                      onChange={(e) => {
                        setPasswordForm({ ...passwordForm, confirm_password: e.target.value });
                        if (passwordErrors.confirm_password) setPasswordErrors({ ...passwordErrors, confirm_password: "" });
                      }}
                      onBlur={() => blurField(passwordForm, passwordFieldValidators, setPasswordErrors, "confirm_password")}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    {passwordErrors.confirm_password && <p className="mt-1 text-xs text-rose-600">{passwordErrors.confirm_password}</p>}
                  </div>
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="rounded-lg bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 transition disabled:opacity-50"
                    >
                      {passwordSaving
                        ? (language === "am" ? "በማስቀመጥ ላይ..." : "Saving...")
                        : (language === "am" ? "የይለፍ ቃል ይቀይሩ" : "Change Password")}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.editSchoolSettings}</h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSettings} noValidate className="space-y-4">
              {Object.values(settingsErrors).filter(Boolean).length > 0 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {Object.values(settingsErrors).find(Boolean)}
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.schoolName}</label>
                  <input
                    type="text"
                    required
                    value={formData.school_name || ""}
                    onChange={(e) => setFormData({ ...formData, school_name: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "school_name")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.principalName}</label>
                  <input
                    type="text"
                    required
                    value={formData.principal_name || ""}
                    onChange={(e) => setFormData({ ...formData, principal_name: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "principal_name")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.address}</label>
                  <input
                    type="text"
                    required
                    value={formData.address || ""}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "address")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <EthiopianPhoneField id="principal-school-phone" label={t.phone} value={formData.phone || ""} required onChange={(phone) => setFormData({ ...formData, phone })} error={Boolean(settingsErrors.phone)} />
                  {settingsErrors.phone && <p className="mt-1 text-xs text-rose-600">{settingsErrors.phone}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.email}</label>
                  <input
                    type="email"
                    required
                    value={formData.email || ""}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "email")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.schoolTypeLabel}</label>
                  <select
                    required
                    value={formData.school_type || ""}
                    onChange={(e) => setFormData({ ...formData, school_type: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "school_type")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  >
                    <option value="Secondary">{t.secondarySchool}</option>
                    <option value="High School">{t.highSchool}</option>
                    <option value="Preparatory">{t.preparatorySchool}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.gradesOfferedLabel}</label>
                  <input
                    type="text"
                    required
                    value={formData.grades_offered || ""}
                    onChange={(e) => setFormData({ ...formData, grades_offered: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "grades_offered")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.studentCapacity}</label>
                  <input
                    type="number"
                    required
                    value={formData.student_capacity || 0}
                    onChange={(e) => setFormData({ ...formData, student_capacity: parseInt(e.target.value) })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "student_capacity")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.academicYear}</label>
                  <input
                    type="text"
                    required
                    value={formData.academic_year || ""}
                    onChange={(e) => setFormData({ ...formData, academic_year: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "academic_year")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.currentTerm}</label>
                  <select
                    required
                    value={formData.current_term || ""}
                    onChange={(e) => setFormData({ ...formData, current_term: e.target.value })}
                    onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "current_term")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  >
                    <option value="First Semester">{t.firstSemester}</option>
                    <option value="Second Semester">{t.secondSemester}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.missionStatement}</label>
                <textarea
                  rows={3}
                  value={formData.mission_statement || ""}
                  onChange={(e) => setFormData({ ...formData, mission_statement: e.target.value })}
                  onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "mission_statement")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.visionStatement}</label>
                <textarea
                  rows={3}
                  value={formData.vision_statement || ""}
                  onChange={(e) => setFormData({ ...formData, vision_statement: e.target.value })}
                  onBlur={() => blurField(formData as unknown as Record<string, unknown>, settingsFieldValidators, setSettingsErrors, "vision_statement")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  {t.saveChanges}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Calendar Modal */}
      {showCalendarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.editCalendar}</h2>
              <button
                onClick={() => setShowCalendarModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCalendar} noValidate className="space-y-4">
              {Object.values(calendarErrors).filter(Boolean).length > 0 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {Object.values(calendarErrors).find(Boolean)}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t.academicYear} *</label>
                <input
                  type="text"
                  required
                  value={calendarFormData.academic_year || ""}
                  onChange={(e) => setCalendarFormData({ ...calendarFormData, academic_year: e.target.value })}
                  onBlur={() => blurField(calendarFormData as unknown as Record<string, unknown>, calendarFieldValidators, setCalendarErrors, "academic_year")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder={t.academicYearExample}
                />
              </div>

              {buildDefaultTerms(calendarFormData as AcademicCalendar).map((term, termIdx) => (
                <div key={term.term_number} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-900/30">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={term.name}
                      onChange={(e) => {
                        const next = buildDefaultTerms(calendarFormData as AcademicCalendar);
                        next[termIdx] = { ...next[termIdx], name: e.target.value };
                        setCalendarFormData({ ...calendarFormData, terms: next });
                      }}
                      className="font-semibold text-sm text-teal-800 dark:text-teal-300 bg-transparent border-b border-transparent focus:border-teal-500 focus:outline-none"
                    />
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Term {term.term_number}</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Term {term.term_number} Start Date *</label>
                      <input
                        type="date"
                        required
                        value={term.start_date}
                        onChange={(e) => {
                          const next = buildDefaultTerms(calendarFormData as AcademicCalendar);
                          next[termIdx] = { ...next[termIdx], start_date: e.target.value };
                          setCalendarFormData({ ...calendarFormData, terms: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Term {term.term_number} End Date *</label>
                      <input
                        type="date"
                        required
                        value={term.end_date}
                        onChange={(e) => {
                          const next = buildDefaultTerms(calendarFormData as AcademicCalendar);
                          next[termIdx] = { ...next[termIdx], end_date: e.target.value };
                          setCalendarFormData({ ...calendarFormData, terms: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Exam Period Start</label>
                      <input
                        type="date"
                        value={term.exam_start_date || ""}
                        onChange={(e) => {
                          const next = buildDefaultTerms(calendarFormData as AcademicCalendar);
                          next[termIdx] = { ...next[termIdx], exam_start_date: e.target.value };
                          setCalendarFormData({ ...calendarFormData, terms: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Exam Period End</label>
                      <input
                        type="date"
                        value={term.exam_end_date || ""}
                        onChange={(e) => {
                          const next = buildDefaultTerms(calendarFormData as AcademicCalendar);
                          next[termIdx] = { ...next[termIdx], exam_end_date: e.target.value };
                          setCalendarFormData({ ...calendarFormData, terms: next });
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Term {term.term_number} Break Periods</label>
                    <input
                      type="text"
                      value={term.break_periods || ""}
                      placeholder="e.g. Mid-semester break Nov 15-17"
                      onChange={(e) => {
                        const next = buildDefaultTerms(calendarFormData as AcademicCalendar);
                        next[termIdx] = { ...next[termIdx], break_periods: e.target.value };
                        setCalendarFormData({ ...calendarFormData, terms: next });
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
              ))}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCalendarModal(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  {t.saveChanges}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Policy Modal */}
      {showPolicyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {policyFormData.policy_id ? t.editPolicy : t.addPolicy}
              </h2>
              <button
                onClick={() => setShowPolicyModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePolicy} noValidate className="space-y-4">
              {Object.values(policyErrors).filter(Boolean).length > 0 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {Object.values(policyErrors).find(Boolean)}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.policyName}</label>
                <input
                  type="text"
                  required
                  value={policyFormData.policy_name || ""}
                  onChange={(e) => setPolicyFormData({ ...policyFormData, policy_name: e.target.value })}
                  onBlur={() => blurField(policyFormData as unknown as Record<string, unknown>, policyFieldValidators, setPolicyErrors, "policy_name")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  placeholder={t.policyNameExample}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.policyType}</label>
                <select
                  required
                  value={policyFormData.policy_type || ""}
                  onChange={(e) => setPolicyFormData({ ...policyFormData, policy_type: e.target.value })}
                  onBlur={() => blurField(policyFormData as unknown as Record<string, unknown>, policyFieldValidators, setPolicyErrors, "policy_type")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                >
                  <option value="ATTENDANCE">{t.attendance}</option>
                  <option value="GRADING">{t.grading}</option>
                  <option value="DISCIPLINE">{t.discipline}</option>
                  <option value="UNIFORM">{t.uniform}</option>
                  <option value="ACADEMIC">{t.academic}</option>
                  <option value="BEHAVIOR">{t.behavior}</option>
                  <option value="OTHER">{t.other}</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.content}</label>
                <textarea
                  rows={5}
                  required
                  value={policyFormData.content || ""}
                  onChange={(e) => setPolicyFormData({ ...policyFormData, content: e.target.value })}
                  onBlur={() => blurField(policyFormData as unknown as Record<string, unknown>, policyFieldValidators, setPolicyErrors, "content")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                  placeholder={t.policyDetailsPlaceholder}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{t.effectiveDate}</label>
                <input
                  type="date"
                  required
                  value={policyFormData.effective_date ? policyFormData.effective_date.split('T')[0] : new Date().toISOString().split('T')[0]}
                  onChange={(e) => setPolicyFormData({ ...policyFormData, effective_date: e.target.value })}
                  onBlur={() => blurField(policyFormData as unknown as Record<string, unknown>, policyFieldValidators, setPolicyErrors, "effective_date")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowPolicyModal(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  {policyFormData.policy_id ? t.updatePolicy : t.createPolicy}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Academic Year Modal */}
      {showYearModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Add Academic Year</h2>
              <button onClick={() => setShowYearModal(false)} className="text-slate-400">✕</button>
            </div>
            <form onSubmit={handleSaveAcademicYear} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Academic Year</label>
                <input
                  type="text"
                  placeholder="2025-2026"
                  value={yearForm.year_name}
                  onChange={(e) => setYearForm({ ...yearForm, year_name: e.target.value })}
                  onBlur={() => blurField(yearForm, yearFieldValidators, setExtraErrors, "year_name")}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {extraErrors.year_name && <p className="mt-1 text-xs text-rose-600">{extraErrors.year_name}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Start Date</label>
                  <input type="date" value={yearForm.start_date} onChange={(e) => setYearForm({ ...yearForm, start_date: e.target.value })} onBlur={() => blurField(yearForm, yearFieldValidators, setExtraErrors, "start_date")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.start_date && <p className="mt-1 text-xs text-rose-600">{extraErrors.start_date}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">End Date</label>
                  <input type="date" value={yearForm.end_date} onChange={(e) => setYearForm({ ...yearForm, end_date: e.target.value })} onBlur={() => blurField(yearForm, yearFieldValidators, setExtraErrors, "end_date")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.end_date && <p className="mt-1 text-xs text-rose-600">{extraErrors.end_date}</p>}
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowYearModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grading Scale Modal */}
      {showScaleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Add Grading Scale</h2>
              <button onClick={() => setShowScaleModal(false)} className="text-slate-400">✕</button>
            </div>
            <form onSubmit={handleSaveGradingScale} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Scale Name</label>
                <input type="text" value={scaleForm.scale_name} onChange={(e) => setScaleForm({ ...scaleForm, scale_name: e.target.value })} onBlur={() => blurField(scaleForm, scaleFieldValidators, setExtraErrors, "scale_name")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                {extraErrors.scale_name && <p className="mt-1 text-xs text-rose-600">{extraErrors.scale_name}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Grade Level (0 = All)</label>
                  <input type="number" min="0" max="12" value={scaleForm.grade_level} onChange={(e) => setScaleForm({ ...scaleForm, grade_level: e.target.value })} onBlur={() => blurField(scaleForm, scaleFieldValidators, setExtraErrors, "grade_level")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.grade_level && <p className="mt-1 text-xs text-rose-600">{extraErrors.grade_level}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Min Pass Score (%)</label>
                  <input type="number" min="0" max="100" value={scaleForm.min_pass_score} onChange={(e) => setScaleForm({ ...scaleForm, min_pass_score: e.target.value })} onBlur={() => blurField(scaleForm, scaleFieldValidators, setExtraErrors, "min_pass_score")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.min_pass_score && <p className="mt-1 text-xs text-rose-600">{extraErrors.min_pass_score}</p>}
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowScaleModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* School Fee Modal */}
      {showFeeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Add School Fee</h2>
              <button onClick={() => setShowFeeModal(false)} className="text-slate-400">✕</button>
            </div>
            <form onSubmit={handleSaveFee} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Fee Name</label>
                <input type="text" value={feeForm.fee_name} onChange={(e) => setFeeForm({ ...feeForm, fee_name: e.target.value })} onBlur={() => blurField(feeForm, feeFieldValidators, setExtraErrors, "fee_name")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                {extraErrors.fee_name && <p className="mt-1 text-xs text-rose-600">{extraErrors.fee_name}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Fee Type</label>
                  <select value={feeForm.fee_type} onChange={(e) => setFeeForm({ ...feeForm, fee_type: e.target.value })} onBlur={() => blurField(feeForm, feeFieldValidators, setExtraErrors, "fee_type")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option value="TUITION">Tuition</option>
                    <option value="REGISTRATION">Registration</option>
                    <option value="LAB">Lab</option>
                    <option value="LIBRARY">Library</option>
                    <option value="EXTRACURRICULAR">Extracurricular</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Grade Level (0 = All)</label>
                  <input type="number" min="0" max="12" value={feeForm.grade_level} onChange={(e) => setFeeForm({ ...feeForm, grade_level: e.target.value })} onBlur={() => blurField(feeForm, feeFieldValidators, setExtraErrors, "grade_level")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.grade_level && <p className="mt-1 text-xs text-rose-600">{extraErrors.grade_level}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Amount (ETB)</label>
                  <input type="number" min="1" step="0.01" value={feeForm.amount} onChange={(e) => setFeeForm({ ...feeForm, amount: e.target.value })} onBlur={() => blurField(feeForm, feeFieldValidators, setExtraErrors, "amount")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.amount && <p className="mt-1 text-xs text-rose-600">{extraErrors.amount}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Academic Year</label>
                  <input type="text" value={feeForm.academic_year} onChange={(e) => setFeeForm({ ...feeForm, academic_year: e.target.value })} onBlur={() => blurField(feeForm, feeFieldValidators, setExtraErrors, "academic_year")} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  {extraErrors.academic_year && <p className="mt-1 text-xs text-rose-600">{extraErrors.academic_year}</p>}
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowFeeModal(false)} className="rounded-lg border px-4 py-2 text-sm">{t.cancel}</button>
                <button type="submit" disabled={isSubmitting} className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
