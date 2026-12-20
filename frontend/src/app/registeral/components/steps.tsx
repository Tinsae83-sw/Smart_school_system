"use client";

import { useEffect, useRef, useState } from "react";
import { Search, UserRound } from "lucide-react";
import { admissionsApi } from "@/lib/api";
import { inputClass, labelClass } from "./shared";
import DocumentUploadCard, { StagedDocument } from "./DocumentUploadCard";

export type SchoolClass = { class_id: number; class_name: string; academic_year: string };
export type Guardian = { full_name: string; relationship: string; email: string; phone_number: string };

export type FormState = {
  // personal
  first_name: string; middle_name: string; last_name: string;
  gender: string; date_of_birth: string; place_of_birth: string; nationality: string;
  student_phone: string; student_email: string;
  // academic
  current_class_id: string; admission_type: string;
  grade_level: string; stream: string;
  previous_school_name: string; previous_grade: string; previous_academic_year: string; transfer_date: string;
  // contact
  home_address: string; emergency_contact_name: string; emergency_contact_phone: string;
  // photo (staged file, uploaded after application creation)
  photo: File | null;
  // guardians
  guardians: Guardian[];
  declaration: boolean;
};

export const ADMISSION_TYPES = [
  { value: "NEW_ADMISSION", label: "New Admission" },
  { value: "TRANSFER", label: "Transfer Student" },
  { value: "RETURNING", label: "Returning Student" },
];

const RELATIONSHIPS = ["Father", "Mother", "Guardian", "Other"];
const GENDERS = ["MALE", "FEMALE"];
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp"];
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export function validatePhotoFile(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!PHOTO_EXTS.includes(ext)) return "Photo must be a JPG, JPEG, PNG, or WEBP image.";
  if (file.size > PHOTO_MAX_BYTES) return "Photo must be 5 MB or smaller.";
  return "";
}

function PhotoField({ form, set }: { form: FormState; set: (p: Partial<FormState>) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string>("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!form.photo) { setPreview(""); return; }
    const url = URL.createObjectURL(form.photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form.photo]);

  function pick(file: File | null) {
    setError("");
    if (!file) return;
    const err = validatePhotoFile(file);
    if (err) { setError(err); return; }
    set({ photo: file });
  }

  return (
    <div className="sm:col-span-2">
      <label className={labelClass}>Student photo</label>
      <div className="flex items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-700/40">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Student photo preview" className="h-full w-full object-cover" />
          ) : (
            <UserRound className="h-8 w-8 text-slate-400" />
          )}
        </div>
        <div className="min-w-0">
          <input
            ref={inputRef}
            type="file"
            accept={PHOTO_ACCEPT}
            className="hidden"
            onChange={e => { pick(e.target.files?.[0] || null); e.target.value = ""; }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-xl border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              {form.photo ? "Change photo" : "Choose photo"}
            </button>
            {form.photo && (
              <button
                type="button"
                onClick={() => { set({ photo: null }); setError(""); }}
                className="text-sm font-semibold text-rose-500 hover:text-rose-700"
              >
                Remove
              </button>
            )}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {form.photo ? form.photo.name : "JPG, PNG or WEBP — max 5 MB. Passport-style photo recommended."}
          </p>
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}

export function PersonalStep({ form, set }: { form: FormState; set: (p: Partial<FormState>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label className={labelClass}>First name *</label><input className={inputClass} value={form.first_name} onChange={e => set({ first_name: e.target.value })} /></div>
      <div><label className={labelClass}>Middle name</label><input className={inputClass} value={form.middle_name} onChange={e => set({ middle_name: e.target.value })} /></div>
      <div><label className={labelClass}>Last name *</label><input className={inputClass} value={form.last_name} onChange={e => set({ last_name: e.target.value })} /></div>
      <div>
        <label className={labelClass}>Gender *</label>
        <select className={inputClass} value={form.gender} onChange={e => set({ gender: e.target.value })}>
          <option value="">Select</option>
          {GENDERS.map(g => <option key={g} value={g}>{g === "MALE" ? "Male" : "Female"}</option>)}
        </select>
      </div>
      <div><label className={labelClass}>Date of birth *</label><input type="date" className={inputClass} value={form.date_of_birth} onChange={e => set({ date_of_birth: e.target.value })} /></div>
      <div><label className={labelClass}>Place of birth</label><input className={inputClass} value={form.place_of_birth} onChange={e => set({ place_of_birth: e.target.value })} /></div>
      <div><label className={labelClass}>Nationality</label><input className={inputClass} value={form.nationality} onChange={e => set({ nationality: e.target.value })} /></div>
      <div><label className={labelClass}>Student phone</label><input className={inputClass} value={form.student_phone} onChange={e => set({ student_phone: e.target.value })} placeholder="+2519..." /></div>
      <div className="sm:col-span-2"><label className={labelClass}>Student email</label><input type="email" className={inputClass} value={form.student_email} onChange={e => set({ student_email: e.target.value })} /></div>
      <PhotoField form={form} set={set} />
    </div>
  );
}

export function AcademicStep({ form, set }: { form: FormState; set: (p: Partial<FormState>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={labelClass}>Grade level *</label>
        <select className={inputClass} value={form.grade_level} onChange={e => set({ grade_level: e.target.value })}>
          <option value="">Select grade</option>
          {[9, 10, 11, 12].map(g => <option key={g} value={g}>Grade {g}</option>)}
        </select>
      </div>
      <div>
        <label className={labelClass}>Stream *</label>
        <select className={inputClass} value={form.stream} onChange={e => set({ stream: e.target.value })}>
          <option value="">Select stream</option>
          <option value="NATURAL_SCIENCE">Natural Science</option>
          <option value="SOCIAL_SCIENCE">Social Science</option>
        </select>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Students are placed in separate Natural / Social Science classes (max 40 per class).</p>
      </div>
      <div>
        <label className={labelClass}>Admission type *</label>
        <select className={inputClass} value={form.admission_type} onChange={e => set({ admission_type: e.target.value })}>
          {ADMISSION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      {form.admission_type !== "NEW_ADMISSION" && (
        <>
          <div><label className={labelClass}>Previous school name{form.admission_type === "TRANSFER" ? " *" : ""}</label><input className={inputClass} value={form.previous_school_name} onChange={e => set({ previous_school_name: e.target.value })} /></div>
          <div><label className={labelClass}>Previous grade</label><input className={inputClass} value={form.previous_grade} onChange={e => set({ previous_grade: e.target.value })} /></div>
          <div><label className={labelClass}>Previous academic year</label><input className={inputClass} value={form.previous_academic_year} onChange={e => set({ previous_academic_year: e.target.value })} placeholder="2024-2025" /></div>
          {form.admission_type === "TRANSFER" && (
            <div><label className={labelClass}>Transfer date</label><input type="date" className={inputClass} value={form.transfer_date} onChange={e => set({ transfer_date: e.target.value })} /></div>
          )}
        </>
      )}
    </div>
  );
}

type ParentMatch = { user_id: number; parent_id?: number; full_name: string; email: string; phone_number?: string; children_count: number };

export function GuardianStep({ form, set }: { form: FormState; set: (p: Partial<FormState>) => void }) {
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

  function useExistingParent(index: number, match: ParentMatch) {
    const guardians = [...form.guardians];
    guardians[index] = {
      ...guardians[index],
      full_name: match.full_name,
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
          Search for an existing parent account first — if found, selecting it links this student to the same account (one parent, multiple children). Otherwise a new account is created.
        </p>
        <div className="mt-2 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && (e.preventDefault(), searchParents())}
              placeholder="Search by name, email, or phone"
              className={`${inputClass} !mt-0 pl-9`}
            />
          </div>
          <button type="button" onClick={searchParents} disabled={searching} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
            {searching ? "..." : "Search"}
          </button>
        </div>
        {matches.length > 0 && (
          <div className="mt-2 space-y-1">
            {matches.map(m => (
              <button
                key={m.user_id}
                type="button"
                onClick={() => useExistingParent(0, m)}
                className="block w-full rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-left text-sm hover:border-teal-400"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">{m.full_name}</span>
                <span className="text-slate-500"> · {m.email} {m.phone_number && `· ${m.phone_number}`}</span>
                <span className="ml-2 text-xs text-teal-600 font-semibold">{m.children_count} child{m.children_count === 1 ? "" : "ren"} — use this account</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {form.guardians.map((g, i) => (
        <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Guardian {i + 1}{i === 0 ? " (primary)" : ""}</span>
            {form.guardians.length > 1 && (
              <button type="button" onClick={() => set({ guardians: form.guardians.filter((_, idx) => idx !== i) })} className="text-rose-500 text-sm">Remove</button>
            )}
          </div>
          <div><label className={labelClass}>Full name *</label><input className={inputClass} value={g.full_name} onChange={e => setGuardian(i, { full_name: e.target.value })} /></div>
          <div>
            <label className={labelClass}>Relationship *</label>
            <select className={inputClass} value={g.relationship} onChange={e => setGuardian(i, { relationship: e.target.value })}>
              {RELATIONSHIPS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div><label className={labelClass}>Email</label><input type="email" className={inputClass} value={g.email} onChange={e => setGuardian(i, { email: e.target.value })} /></div>
          <div><label className={labelClass}>Phone</label><input className={inputClass} value={g.phone_number} onChange={e => setGuardian(i, { phone_number: e.target.value })} placeholder="+2519..." /></div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => set({ guardians: [...form.guardians, { full_name: "", relationship: "Guardian", email: "", phone_number: "" }] })}
        className="text-sm font-semibold text-orange-600 hover:text-orange-700"
      >
        + Add another guardian
      </button>
    </div>
  );
}

export function ContactStep({ form, set }: { form: FormState; set: (p: Partial<FormState>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><label className={labelClass}>Home address</label><input className={inputClass} value={form.home_address} onChange={e => set({ home_address: e.target.value })} /></div>
      <div><label className={labelClass}>Emergency contact name</label><input className={inputClass} value={form.emergency_contact_name} onChange={e => set({ emergency_contact_name: e.target.value })} /></div>
      <div><label className={labelClass}>Emergency contact phone</label><input className={inputClass} value={form.emergency_contact_phone} onChange={e => set({ emergency_contact_phone: e.target.value })} placeholder="+2519..." /></div>
      <div className="sm:col-span-2">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          A temporary password will be generated and emailed to the student and guardian accounts.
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
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Documents are uploaded after the application is created. The birth certificate is required; transfer students also need a transfer certificate and previous academic certificate.
      </p>
      {documents.map(doc => (
        <div key={doc.key}>
          <DocumentUploadCard doc={doc} onChange={setDocument} />
          {(doc.documentType === "TRANSFER_CERTIFICATE" || doc.documentType === "PREVIOUS_CERTIFICATE") && doc.file && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <input
                placeholder="Previous school name"
                className={inputClass}
                value={doc.meta?.previous_school_name || ""}
                onChange={e => setDocument({ ...doc, meta: { ...doc.meta, previous_school_name: e.target.value } })}
              />
              <input
                placeholder="Academic year (e.g. 2024-2025)"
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
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">Student</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {form.first_name} {form.middle_name} {form.last_name} · {form.gender === "MALE" ? "Male" : form.gender === "FEMALE" ? "Female" : ""} · {form.date_of_birth}
        </p>
        <p className="text-xs text-slate-500">{form.student_email || form.student_phone || "No contact info"}</p>
        {form.photo && <p className="text-xs text-slate-500">Photo: {form.photo.name}</p>}
      </div>
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">Academic</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Grade {form.grade_level} · {form.stream === "NATURAL_SCIENCE" ? "Natural Science" : form.stream === "SOCIAL_SCIENCE" ? "Social Science" : "—"} · {ADMISSION_TYPES.find(t => t.value === form.admission_type)?.label}
        </p>
        {form.admission_type !== "NEW_ADMISSION" && (
          <p className="text-xs text-slate-500">
            Previous: {form.previous_school_name} {form.previous_grade && `· Grade ${form.previous_grade}`} {form.previous_academic_year && `· ${form.previous_academic_year}`}
          </p>
        )}
      </div>
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">Guardians</h3>
        {form.guardians.map((g, i) => (
          <p key={i} className="text-sm text-slate-600 dark:text-slate-300">{g.full_name} ({g.relationship}){g.email && ` · ${g.email}`}{g.phone_number && ` · ${g.phone_number}`}</p>
        ))}
      </div>
      <div>
        <h3 className="font-semibold text-slate-900 dark:text-white">Documents</h3>
        {documents.filter(d => d.file).length === 0 ? (
          <p className="text-sm text-amber-600">No documents staged — upload them after submission from the application detail.</p>
        ) : (
          documents.filter(d => d.file).map(d => (
            <p key={d.key} className="text-sm text-slate-600 dark:text-slate-300">{d.label}: {d.file?.name}</p>
          ))
        )}
      </div>
      <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300 pt-2">
        <input type="checkbox" checked={form.declaration} onChange={e => set({ declaration: e.target.checked })} className="mt-1" />
        I confirm that the information and documents provided are accurate and belong to the registered student.
      </label>
    </div>
  );
}
