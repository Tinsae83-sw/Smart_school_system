"use client";

import { useEffect, useRef, useState } from "react";
import { Search, UserRound } from "lucide-react";
import { admissionsApi } from "@/lib/api";
import { inputClass, labelClass } from "./shared";
import DocumentUploadCard, { StagedDocument } from "./DocumentUploadCard";
import { isAtLeastAgeOnDate, registrationDobMax, toTrimmedString, v, validateForm, type ValidationRules, type Validator } from "@/lib/validation";
import { useRegistrarTranslation } from "@/translations/registrar";
import EthiopianPhoneField from "@/components/EthiopianPhoneField";
import EmailAutocompleteInput from "@/components/EmailAutocompleteInput";

export type SchoolClass = { class_id: number; class_name: string; academic_year: string };
export type Guardian = { first_name: string; middle_name: string; last_name: string; legacy_full_name?: string; relationship: string; email: string; phone_number: string };

export type FormState = {
  // personal
  first_name: string; middle_name: string; last_name: string;
  gender: string; date_of_birth: string; place_of_birth: string;
  student_phone: string; student_email: string;
  // academic
  current_class_id: string; admission_type: string;
  grade_level: string; stream: string;
  previous_school_name: string; previous_grade: string; previous_academic_year: string; transfer_date: string;
  // contact
  home_address: string;
  emergency_contact_first_name: string; emergency_contact_middle_name: string;
  emergency_contact_last_name: string; emergency_contact_phone: string;
  // photo (staged file, uploaded after application creation)
  photo: File | null;
  // guardians
  guardians: Guardian[];
  no_guardian_available?: boolean;
  guardian_exception_reason?: string;
  guardian_exception_note?: string;
  guardian_exception_staff_contact?: string;
  declaration: boolean;
};

export const ADMISSION_TYPES = [
  { value: "NEW_ADMISSION", label: "New Admission" },
  { value: "TRANSFER", label: "Transfer Student" },
];

const RELATIONSHIPS = ["Father", "Mother", "Guardian"];
const GENDERS = ["MALE", "FEMALE"];
const STREAMS = ["NATURAL_SCIENCE", "SOCIAL_SCIENCE"];
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp"];
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const emergencyNameSeparator = /[ '\u2019\u2010-\u2015-]/u;

const emergencyContactNameValidator: Validator = (value) => {
  const normalized = toTrimmedString(value).normalize("NFC").replace(/\s+/gu, " ");
  if (!normalized) return "Emergency contact name is required.";
  const characters = Array.from(normalized);
  if (characters.length < 2 || characters.length > 50) return "Emergency contact name must be 2 to 50 characters.";
  const parts = normalized.split(emergencyNameSeparator);
  const valid = parts.every((part) => {
    if (!part) return false;
    let hasLetter = false;
    let previousWasLetter = false;
    for (const character of part) {
      if (/\p{L}/u.test(character) &&
          (/\p{Script=Latin}/u.test(character) || /\p{Script=Ethiopic}/u.test(character))) {
        hasLetter = true;
        previousWasLetter = true;
      } else if (/\p{M}/u.test(character) && previousWasLetter) {
        continue;
      } else {
        return false;
      }
    }
    return hasLetter;
  });
  return valid
    ? null
    : "Emergency contact name may use only Latin or Ethiopic letters, spaces, apostrophes, or hyphens.";
};

function comparableName(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

function isForbiddenPreviousSchool(value: string) {
  const normalized = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/፳፭/gu, "25")
    .replace(/፷፯/gu, "67")
    .replace(/[^\p{L}\p{N}]/gu, "");
  return normalized === "yekatit2567" || normalized === "የካቲት2567";
}

export function validatePhotoFile(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!PHOTO_EXTS.includes(ext)) return "Photo must be a JPG, JPEG, PNG, or WEBP image.";
  if (file.size >= PHOTO_MAX_BYTES) return "Photo must be smaller than 5 MB.";
  return "";
}

/** Swap the neutral border for a red one when the field has a validation error. */
function fieldClass(errors: Record<string, string> | undefined, field: string) {
  const invalid = Boolean(errors?.[field]);
  return inputClass.replace(
    "border-slate-300 dark:border-slate-600",
    invalid ? "border-rose-400 dark:border-rose-500" : "border-slate-300 dark:border-slate-600"
  );
}

function FieldError({ message }: { message?: string }) {
  const tr = useRegistrarTranslation();
  if (!message) return null;
  return <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{tr(message)}</p>;
}

/**
 * Field-level validation for the wizard step currently on screen.
 * Returns a map of field key -> error message; an empty object means valid.
 * Guardian errors are keyed `guardian_<index>_<field>`.
 */
export function validateStepFields(step: number, form: FormState): Record<string, string> {
  const rules: ValidationRules = {};

  if (step === 0) {
    rules.first_name = [v.required("First name"), v.name("First name"), v.noDigits("First name")];
    rules.middle_name = [v.name("Middle name"), v.noDigits("Middle name")];
    rules.last_name = [v.required("Last name"), v.name("Last name"), v.noDigits("Last name")];
    rules.gender = [v.required("Gender"), v.enum(GENDERS, "Gender")];
    rules.date_of_birth = [v.required("Date of birth"), v.date("Date of birth")];
    rules.student_phone = [v.phone("Student phone")];
    rules.student_email = [v.required("Student email"), v.email("Student email")];
  } else if (step === 1) {
    rules.grade_level = [v.required("Grade level"), v.number({ label: "Grade level", min: 9, max: 12, integer: true })];
    if (form.admission_type === "NEW_ADMISSION" && form.grade_level && Number(form.grade_level) !== 9) {
      rules.grade_level.push(() => "New Admission is only available for Grade 9. Use Transfer for a new student joining a higher grade, or Returning-student registration for an existing student moving up.");
    }
    if (Number(form.grade_level) === 11) {
      rules.stream = [v.required("Stream"), v.enum(STREAMS, "Stream")];
    }
    rules.admission_type = [v.enum(ADMISSION_TYPES.map(t => t.value), "Admission type")];
    if (form.admission_type === "TRANSFER") {
      rules.previous_school_name = [v.required("Previous school name")];
    }
    rules.transfer_date = [v.date("Transfer date")];
    if (form.admission_type === "TRANSFER" && isForbiddenPreviousSchool(form.previous_school_name)) {
      rules.previous_school_name = [
        () => "Yekatit 25/67 is not a valid previous school."
      ];
    }
  } else if (step === 3) {
    rules.emergency_contact_first_name = [emergencyContactNameValidator];
    rules.emergency_contact_middle_name = [emergencyContactNameValidator];
    rules.emergency_contact_last_name = [emergencyContactNameValidator];
    rules.emergency_contact_phone = [v.phone("Emergency contact phone")];
  }

  const { errors } = validateForm(form, rules);

  if (step === 0) {
    const dob = toTrimmedString(form.date_of_birth);
    if (dob && !errors.date_of_birth) {
      const d = new Date(dob);
      if (!Number.isNaN(d.getTime())) {
        if (d >= new Date()) errors.date_of_birth = "Date of birth cannot be in the future.";
        else if (d.getFullYear() <= 1900) errors.date_of_birth = "Date of birth year must be after 1900.";
        else if (!isAtLeastAgeOnDate(dob, new Date(), 14)) errors.date_of_birth = "Student must be at least 14 years old on the registration date.";
      }
    }
  }

  if (step === 2) {
    if (form.no_guardian_available) {
      if (!form.guardian_exception_reason) {
        errors.guardian_exception_reason = "Select an exception reason.";
      }
      if (form.guardian_exception_reason === "OTHER" && String(form.guardian_exception_note || "").trim().length < 5) {
        errors.guardian_exception_note = "Provide a note (at least 5 characters) explaining the exception.";
      }
      if (String(form.guardian_exception_staff_contact || "").trim().length < 3) {
        errors.guardian_exception_staff_contact = "A named staff emergency contact is required.";
      }
      return errors;
    }
    form.guardians.forEach((g, i) => {
      const guardianRules: ValidationRules = {
        first_name: [v.required("Guardian first name"), v.name("Guardian first name"), v.noDigits("Guardian first name")],
        middle_name: [v.required("Guardian middle name"), v.name("Guardian middle name"), v.noDigits("Guardian middle name")],
        last_name: [v.required("Guardian last name"), v.name("Guardian last name"), v.noDigits("Guardian last name")],
        relationship: [v.required("Relationship"), v.enum(RELATIONSHIPS, "Relationship")],
        email: [v.required("Guardian email"), v.email("Guardian email")],
        phone_number: [v.phone("Guardian phone")],
      };
      const result = validateForm(
        { first_name: g.first_name, middle_name: g.middle_name, last_name: g.last_name, relationship: g.relationship, email: g.email, phone_number: g.phone_number },
        guardianRules
      );
      for (const [key, message] of Object.entries(result.errors)) {
        errors[`guardian_${i}_${key}`] = message;
      }
    });
    const guardianEmails = form.guardians.map(g => g.email.trim().toLowerCase()).filter(Boolean);
    if (guardianEmails.includes(String(form.student_email).trim().toLowerCase())) {
      errors.guardian_student_email = "Student email must be different from guardian emails.";
    }
    if (new Set(guardianEmails).size !== guardianEmails.length) {
      errors.guardian_duplicate_email = "Guardian emails must be unique.";
    }
    const studentName = comparableName([form.first_name, form.middle_name, form.last_name].join(" "));
    form.guardians.forEach((guardian, index) => {
      const guardianName = comparableName([guardian.first_name, guardian.middle_name, guardian.last_name].join(" "));
      if (studentName && guardianName && studentName === guardianName) {
        errors[`guardian_${index}_first_name`] = "Student full name must differ from every guardian full name.";
      }
    });
  }

  return errors;
}

function PhotoField({ form, set }: { form: FormState; set: (p: Partial<FormState>) => void }) {
  const tr = useRegistrarTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [error, setError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    if (!form.photo) { setPreview(""); return; }
    const url = URL.createObjectURL(form.photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form.photo]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  function pick(file: File | null) {
    setError("");
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["jpg", "jpeg", "png"].includes(ext) || !["image/jpeg", "image/png"].includes(file.type)) {
      setError("Only JPG or PNG images are allowed.");
      return;
    }
    const err = validatePhotoFile(file);
    if (err) { setError(err); return; }
    set({ photo: file });
  }

  async function startCamera() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera is not available on this device. Please upload a JPG or PNG file.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 0);
    } catch {
      setError("Could not access the camera. Allow permission or upload a JPG/PNG file.");
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `student-photo-${Date.now()}.jpg`, { type: "image/jpeg" });
      stopCamera();
      pick(file);
    }, "image/jpeg", 0.92);
  }

  return (
    <div className="sm:col-span-2">
      <label className={labelClass}>{tr("Student photo *")}</label>
      {cameraActive ? (
        <div className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-700">
          <video ref={videoRef} autoPlay playsInline muted className="max-h-64 w-full rounded-xl bg-black object-cover" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={capturePhoto} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700">
              {tr("Capture")}
            </button>
            <button type="button" onClick={stopCamera} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200">
              {tr("Cancel")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-700/40">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt={tr("Student photo preview")} className="h-full w-full object-cover" />
            ) : (
              <UserRound className="h-8 w-8 text-slate-400" />
            )}
          </div>
          <div className="min-w-0">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              onChange={e => { pick(e.target.files?.[0] || null); e.target.value = ""; }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {tr(form.photo ? "Change photo" : "Choose photo")}
              </button>
              <button
                type="button"
                onClick={() => void startCamera()}
                className="rounded-xl border border-teal-600 px-4 py-2 text-sm font-semibold text-teal-700 hover:bg-teal-50 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/30"
              >
                {tr(form.photo ? "Retake photo" : "Take photo")}
              </button>
              {form.photo && (
                <button
                  type="button"
                  onClick={() => { set({ photo: null }); setError(""); }}
                  className="text-sm font-semibold text-rose-500 hover:text-rose-700"
                >
                  {tr("Remove")}
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {form.photo ? form.photo.name : tr("Required. JPG or PNG — smaller than 5 MB, 150×150 to 6000×6000 px. Permanently locked after approval.")}
            </p>
            {error && <p className="mt-1 text-xs text-rose-600">{tr(error)}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function PersonalStep({ form, set, errors, onBlurField }: { form: FormState; set: (p: Partial<FormState>) => void; errors?: Record<string, string>; onBlurField?: (field: string) => void }) {
  const tr = useRegistrarTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className={labelClass}>{tr("First name *")}</label><input className={fieldClass(errors, "first_name")} value={form.first_name} onChange={e => set({ first_name: e.target.value })} onBlur={() => onBlurField?.("first_name")} /><FieldError message={errors?.first_name} /></div>
      <div><label className={labelClass}>{tr("Middle name")}</label><input className={fieldClass(errors, "middle_name")} value={form.middle_name} onChange={e => set({ middle_name: e.target.value })} onBlur={() => onBlurField?.("middle_name")} /><FieldError message={errors?.middle_name} /></div>
      <div><label className={labelClass}>{tr("Last name *")}</label><input className={fieldClass(errors, "last_name")} value={form.last_name} onChange={e => set({ last_name: e.target.value })} onBlur={() => onBlurField?.("last_name")} /><FieldError message={errors?.last_name} /></div>
      <div>
        <label className={labelClass}>{tr("Gender *")}</label>
        <select className={fieldClass(errors, "gender")} value={form.gender} onChange={e => set({ gender: e.target.value })} onBlur={() => onBlurField?.("gender")}>
          <option value="">{tr("Select")}</option>
          {GENDERS.map(g => <option key={g} value={g}>{tr(g === "MALE" ? "Male" : "Female")}</option>)}
        </select>
        <FieldError message={errors?.gender} />
      </div>
      <div><label className={labelClass}>{tr("Date of birth *")}</label><input type="date" max={registrationDobMax()} className={fieldClass(errors, "date_of_birth")} value={form.date_of_birth} onChange={e => set({ date_of_birth: e.target.value })} onBlur={() => onBlurField?.("date_of_birth")} /><FieldError message={errors?.date_of_birth} /></div>
      <div><label className={labelClass}>{tr("Place of birth")}</label><input className={inputClass} value={form.place_of_birth} onChange={e => set({ place_of_birth: e.target.value })} /></div>
      <EthiopianPhoneField id="admission-student-phone" label={tr("Student phone")} value={form.student_phone} onChange={(student_phone) => set({ student_phone })} error={Boolean(errors?.student_phone)} />
      <div className="sm:col-span-2"><label className={labelClass}>{tr("Student email *")}</label><EmailAutocompleteInput className={fieldClass(errors, "student_email")} value={form.student_email} onChange={student_email => set({ student_email })} onBlur={() => onBlurField?.("student_email")} /><FieldError message={errors?.student_email} /></div>
      <PhotoField form={form} set={set} />
    </div>
  );
}

export function AcademicStep({ form, set, errors, onBlurField }: { form: FormState; set: (p: Partial<FormState>) => void; errors?: Record<string, string>; onBlurField?: (field: string) => void }) {
  const tr = useRegistrarTranslation();
  const isNewAdmission = form.admission_type === "NEW_ADMISSION";
  const gradeOptions = isNewAdmission ? [9] : [9, 10, 11, 12];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={labelClass}>{tr("Admission type *")}</label>
        <select
          className={fieldClass(errors, "admission_type")}
          value={form.admission_type}
          onChange={e => {
            const nextType = e.target.value;
            set({
              admission_type: nextType,
              ...(nextType === "NEW_ADMISSION" && Number(form.grade_level) !== 9
                ? { grade_level: "9", stream: "" }
                : {}),
            });
          }}
          onBlur={() => onBlurField?.("admission_type")}
        >
          {ADMISSION_TYPES.map(t => <option key={t.value} value={t.value}>{tr(t.label)}</option>)}
        </select>
        <FieldError message={errors?.admission_type} />
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {tr("New Admission is for Grade 9 only. Use Transfer for a new student joining Grades 10–12, or Returning-student registration for an existing student moving up.")}
        </p>
      </div>
      <div>
        <label className={labelClass}>{tr("Grade level *")}</label>
        <select
          className={fieldClass(errors, "grade_level")}
          value={form.grade_level}
          onChange={e => {
            const nextGrade = e.target.value;
            set({ grade_level: nextGrade, ...(Number(nextGrade) === 11 ? {} : { stream: "" }) });
          }}
          onBlur={() => onBlurField?.("grade_level")}
        >
          <option value="">{tr("Select grade")}</option>
          {gradeOptions.map(g => <option key={g} value={g}>{tr("Grade")} {g}</option>)}
        </select>
        <FieldError message={errors?.grade_level} />
        {isNewAdmission && (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tr("Only Grade 9 is available for New Admission.")}
          </p>
        )}
      </div>
      {Number(form.grade_level) === 11 && !isNewAdmission && (
        <div>
          <label className={labelClass}>{tr("Stream *")}</label>
          <select className={fieldClass(errors, "stream")} value={form.stream} onChange={e => set({ stream: e.target.value })} onBlur={() => onBlurField?.("stream")}>
            <option value="">{tr("Select stream")}</option>
            <option value="NATURAL_SCIENCE">{tr("Natural Science")}</option>
            <option value="SOCIAL_SCIENCE">{tr("Social Science")}</option>
          </select>
          <FieldError message={errors?.stream} />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tr("Stream selection applies only when moving from Grade 10 to Grade 11 (max 40 per class).")}</p>
        </div>
      )}
      {form.admission_type !== "NEW_ADMISSION" && (
        <>
          <div><label className={labelClass}>{tr("Previous school name")}{form.admission_type === "TRANSFER" ? " *" : ""}</label><input className={fieldClass(errors, "previous_school_name")} value={form.previous_school_name} onChange={e => set({ previous_school_name: e.target.value })} onBlur={() => onBlurField?.("previous_school_name")} /><FieldError message={errors?.previous_school_name} /></div>
          <div><label className={labelClass}>{tr("Previous grade")}</label><input className={inputClass} value={form.previous_grade} onChange={e => set({ previous_grade: e.target.value })} /></div>
          <div><label className={labelClass}>{tr("Previous academic year")}</label><input className={inputClass} value={form.previous_academic_year} onChange={e => set({ previous_academic_year: e.target.value })} placeholder="2024-2025" /></div>
          {form.admission_type === "TRANSFER" && (
            <div><label className={labelClass}>{tr("Transfer date")}</label><input type="date" className={fieldClass(errors, "transfer_date")} value={form.transfer_date} onChange={e => set({ transfer_date: e.target.value })} /><FieldError message={errors?.transfer_date} /></div>
          )}
        </>
      )}
    </div>
  );
}

type ParentMatch = { user_id: number; parent_id?: number; full_name: string; first_name?: string | null; middle_name?: string | null; last_name?: string | null; email: string; phone_number?: string; children_count: number };

export function GuardianStep({ form, set, errors, onBlurField }: { form: FormState; set: (p: Partial<FormState>) => void; errors?: Record<string, string>; onBlurField?: (field: string) => void }) {
  const tr = useRegistrarTranslation();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<ParentMatch[]>([]);
  const [searching, setSearching] = useState(false);

  async function searchParents() {
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await admissionsApi.get(`/parents/search?q=${encodeURIComponent(query.trim())}`);
      if (res.ok) {
        const payload = await res.json();
        setMatches(payload.data || []);
      }
    } finally {
      setSearching(false);
    }
  }

  function applyExistingParent(index: number, match: ParentMatch) {
    const guardians = [...form.guardians];
    guardians[index] = {
      ...guardians[index],
      first_name: match.first_name || "",
      middle_name: match.middle_name || "",
      last_name: match.last_name || "",
      legacy_full_name: match.first_name && match.last_name ? undefined : match.full_name,
      email: match.email,
      phone_number: match.phone_number || "",
    };
    set({ guardians });
    setMatches([]);
    setQuery("");
  }

  const setGuardian = (i: number, patch: Partial<Guardian>) =>
    set({ guardians: form.guardians.map((g, idx) => (idx === i ? { ...g, ...patch } : g)) });

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-900/20 p-3">
        <p className="text-sm text-teal-800 dark:text-teal-200">
          {tr("Search for an existing parent account first — if found, selecting it links this student to the same account (one parent, multiple children). Otherwise a new account is created.")}
        </p>
        <div className="mt-2 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && (e.preventDefault(), searchParents())}
              placeholder={tr("Search by name, email, or phone")}
              className={`${inputClass} !mt-0 pl-9`}
            />
          </div>
          <button type="button" onClick={searchParents} disabled={searching} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
            {searching ? "..." : tr("Search")}
          </button>
        </div>
        {matches.length > 0 && (
          <div className="mt-2 space-y-1">
            {matches.map(m => (
              <button
                key={m.user_id}
                type="button"
                onClick={() => applyExistingParent(0, m)}
                className="block w-full rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-left text-sm hover:border-teal-400"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{m.full_name}</span>
                <span className="text-slate-500"> · {m.email} {m.phone_number && `· ${m.phone_number}`}</span>
                <span className="ml-2 text-xs text-teal-600 font-semibold">{m.children_count} {tr(m.children_count === 1 ? "child" : "children")} — {tr("use this account")}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
        <input
          type="checkbox"
          className="mt-1"
          checked={Boolean(form.no_guardian_available)}
          onChange={e => set({
            no_guardian_available: e.target.checked,
            ...(e.target.checked ? {} : {
              guardian_exception_reason: "",
              guardian_exception_note: "",
              guardian_exception_staff_contact: "",
            }),
          })}
        />
        <span>{tr("No guardian available (Registrar exception)")}</span>
      </label>

      {form.no_guardian_available ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-4 grid gap-3 sm:grid-cols-2 dark:border-amber-800 dark:bg-amber-950/20">
          <div>
            <label className={labelClass}>{tr("Exception reason *")}</label>
            <select
              className={fieldClass(errors, "guardian_exception_reason")}
              value={form.guardian_exception_reason || ""}
              onChange={e => set({ guardian_exception_reason: e.target.value })}
            >
              <option value="">{tr("Select reason")}</option>
              <option value="ORPHAN">{tr("Orphan")}</option>
              <option value="UNACCOMPANIED_MINOR">{tr("Unaccompanied minor")}</option>
              <option value="OTHER">{tr("Other")}</option>
            </select>
            <FieldError message={errors?.guardian_exception_reason} />
          </div>
          <div>
            <label className={labelClass}>{tr("Named staff emergency contact *")}</label>
            <input
              className={fieldClass(errors, "guardian_exception_staff_contact")}
              placeholder={tr("e.g. Homeroom teacher or Registrar")}
              value={form.guardian_exception_staff_contact || ""}
              onChange={e => set({ guardian_exception_staff_contact: e.target.value })}
            />
            <FieldError message={errors?.guardian_exception_staff_contact} />
          </div>
          {form.guardian_exception_reason === "OTHER" && (
            <div className="sm:col-span-2">
              <label className={labelClass}>{tr("Reason note *")}</label>
              <textarea
                rows={2}
                className={fieldClass(errors, "guardian_exception_note")}
                value={form.guardian_exception_note || ""}
                onChange={e => set({ guardian_exception_note: e.target.value })}
              />
              <FieldError message={errors?.guardian_exception_note} />
            </div>
          )}
          <p className="sm:col-span-2 text-xs text-amber-800 dark:text-amber-200">
            {tr("The Principal must explicitly approve this exception during admission review.")}
          </p>
        </div>
      ) : (
        <>
          {form.guardians.map((g, i) => (
            <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{tr("Guardian")} {i + 1}{i === 0 ? ` ${tr("(primary)")}` : ""}</span>
                {form.guardians.length > 1 && (
                  <button type="button" onClick={() => set({ guardians: form.guardians.filter((_, idx) => idx !== i) })} className="text-rose-500 text-sm">{tr("Remove")}</button>
                )}
              </div>
              {g.legacy_full_name && (
                <div className="sm:col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  {tr("Existing name reference:")} {g.legacy_full_name}. {tr("Fill all three name fields below.")}
                </div>
              )}
              <div><label className={labelClass}>{tr("First name *")}</label><input className={fieldClass(errors, `guardian_${i}_first_name`)} value={g.first_name} onChange={e => setGuardian(i, { first_name: e.target.value })} onBlur={() => onBlurField?.(`guardian_${i}_first_name`)} /><FieldError message={errors?.[`guardian_${i}_first_name`]} /></div>
              <div><label className={labelClass}>{tr("Middle name *")}</label><input className={fieldClass(errors, `guardian_${i}_middle_name`)} value={g.middle_name} onChange={e => setGuardian(i, { middle_name: e.target.value })} onBlur={() => onBlurField?.(`guardian_${i}_middle_name`)} /><FieldError message={errors?.[`guardian_${i}_middle_name`]} /></div>
              <div><label className={labelClass}>{tr("Last name *")}</label><input className={fieldClass(errors, `guardian_${i}_last_name`)} value={g.last_name} onChange={e => setGuardian(i, { last_name: e.target.value })} onBlur={() => onBlurField?.(`guardian_${i}_last_name`)} /><FieldError message={errors?.[`guardian_${i}_last_name`]} /></div>
              <div>
                <label className={labelClass}>{tr("Relationship *")}</label>
                <select className={fieldClass(errors, `guardian_${i}_relationship`)} value={g.relationship} onChange={e => setGuardian(i, { relationship: e.target.value })} onBlur={() => onBlurField?.(`guardian_${i}_relationship`)}>
                  {RELATIONSHIPS.map(r => <option key={r} value={r}>{tr(r)}</option>)}
                </select>
                <FieldError message={errors?.[`guardian_${i}_relationship`]} />
              </div>
              <div><label className={labelClass}>{tr("Email *")}</label><EmailAutocompleteInput className={fieldClass(errors, `guardian_${i}_email`)} value={g.email} onChange={email => setGuardian(i, { email })} onBlur={() => onBlurField?.(`guardian_${i}_email`)} /><FieldError message={errors?.[`guardian_${i}_email`]} /></div>
              <EthiopianPhoneField id={`guardian-${i}-phone`} label={tr("Phone")} value={g.phone_number} onChange={(phone_number) => setGuardian(i, { phone_number })} error={Boolean(errors?.[`guardian_${i}_phone_number`])} />
            </div>
          ))}
          <button
            type="button"
            onClick={() => set({ guardians: [...form.guardians, { first_name: "", middle_name: "", last_name: "", relationship: "Guardian", email: "", phone_number: "" }] })}
            className="text-sm font-semibold text-teal-600 hover:text-teal-700"
          >
            {tr("+ Add another guardian")}
          </button>
        </>
      )}
    </div>
  );
}

export function ContactStep({ form, set, errors, onBlurField }: { form: FormState; set: (p: Partial<FormState>) => void; errors?: Record<string, string>; onBlurField?: (field: string) => void }) {
  const tr = useRegistrarTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><label className={labelClass}>{tr("Home address")}</label><input className={inputClass} value={form.home_address} onChange={e => set({ home_address: e.target.value })} /></div>
      <div><label className={labelClass}>{tr("Emergency contact first name *")}</label><input className={fieldClass(errors, "emergency_contact_first_name")} value={form.emergency_contact_first_name} onChange={e => set({ emergency_contact_first_name: e.target.value })} onBlur={() => onBlurField?.("emergency_contact_first_name")} /><FieldError message={errors?.emergency_contact_first_name} /></div>
      <div><label className={labelClass}>{tr("Emergency contact middle name *")}</label><input className={fieldClass(errors, "emergency_contact_middle_name")} value={form.emergency_contact_middle_name} onChange={e => set({ emergency_contact_middle_name: e.target.value })} onBlur={() => onBlurField?.("emergency_contact_middle_name")} /><FieldError message={errors?.emergency_contact_middle_name} /></div>
      <div><label className={labelClass}>{tr("Emergency contact last name *")}</label><input className={fieldClass(errors, "emergency_contact_last_name")} value={form.emergency_contact_last_name} onChange={e => set({ emergency_contact_last_name: e.target.value })} onBlur={() => onBlurField?.("emergency_contact_last_name")} /><FieldError message={errors?.emergency_contact_last_name} /></div>
      <EthiopianPhoneField id="emergency-contact-phone" label={tr("Emergency contact phone")} value={form.emergency_contact_phone} onChange={(emergency_contact_phone) => set({ emergency_contact_phone })} error={Boolean(errors?.emergency_contact_phone)} />
      <div className="sm:col-span-2">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {tr("A temporary password will be generated and emailed to the student and guardian accounts.")}
        </p>
      </div>
    </div>
  );
}

export function DocumentsStep({
  documents,
  setDocument,
}: {
  documents: StagedDocument[];
  setDocument: (doc: StagedDocument) => void;
}) {
  const tr = useRegistrarTranslation();
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {tr("Documents are uploaded after the application is created. The birth certificate is required; transfer students also need a transfer certificate and previous academic certificate.")}
      </p>
      {documents.map(doc => (
        <div key={doc.key}>
          <DocumentUploadCard doc={doc} onChange={setDocument} />
          {(doc.documentType === "TRANSFER_CERTIFICATE" || doc.documentType === "PREVIOUS_CERTIFICATE") && doc.file && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <input
                placeholder={tr("Previous school name")}
                className={inputClass}
                value={doc.meta?.previous_school_name || ""}
                onChange={e => setDocument({ ...doc, meta: { ...doc.meta, previous_school_name: e.target.value } })}
              />
              <input
                placeholder={tr("Academic year (e.g. 2024-2025)")}
                className={inputClass}
                value={doc.meta?.academic_year || ""}
                onChange={e => setDocument({ ...doc, meta: { ...doc.meta, academic_year: e.target.value } })}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function ReviewStep({ form, documents, set }: { form: FormState; documents: StagedDocument[]; set: (p: Partial<FormState>) => void }) {
  const tr = useRegistrarTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">{tr("Student")}</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {form.first_name} {form.middle_name} {form.last_name} · {form.gender === "MALE" ? tr("Male") : form.gender === "FEMALE" ? tr("Female") : ""} · {form.date_of_birth}
        </p>
        <p className="text-xs text-slate-500">{form.student_email || form.student_phone || tr("No contact info")}</p>
        {form.photo && <p className="text-xs text-slate-500">{tr("Photo:")} {form.photo.name}</p>}
      </div>
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">{tr("Academic")}</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {tr("Grade")} {form.grade_level} · {form.stream === "NATURAL_SCIENCE" ? tr("Natural Science") : form.stream === "SOCIAL_SCIENCE" ? tr("Social Science") : "—"} · {tr(ADMISSION_TYPES.find(t => t.value === form.admission_type)?.label || "")}
        </p>
        {form.admission_type !== "NEW_ADMISSION" && (
          <p className="text-xs text-slate-500">
            {tr("Previous")}៖ {form.previous_school_name} {form.previous_grade && `· ${tr("Grade")} ${form.previous_grade}`} {form.previous_academic_year && `· ${form.previous_academic_year}`}
          </p>
        )}
      </div>
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">{tr("Guardians")}</h3>
        {form.guardians.map((g, i) => (
          <p key={i} className="text-sm text-slate-600 dark:text-slate-300">{[g.first_name, g.middle_name, g.last_name].filter(Boolean).join(" ")} ({tr(g.relationship)}){g.email && ` · ${g.email}`}{g.phone_number && ` · ${g.phone_number}`}</p>
        ))}
      </div>
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">{tr("Documents")}</h3>
        {documents.filter(d => d.file).length === 0 ? (
          <p className="text-sm text-amber-600">{tr("No documents staged — upload them after submission from the application detail.")}</p>
        ) : (
          documents.filter(d => d.file).map(d => (
            <p key={d.key} className="text-sm text-slate-600 dark:text-slate-300">{tr(d.label)}: {d.file?.name}</p>
          ))
        )}
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300 pt-2">
        <input type="checkbox" checked={form.declaration} onChange={e => set({ declaration: e.target.checked })} className="mt-1" />
        {tr("I confirm that the information and documents provided are accurate and belong to the registered student.")}
      </label>
    </div>
  );
}
