"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { API_ORIGIN } from "@/lib/api";
import { useRegistrarTranslation, translateRegistrarText } from "@/translations/registrar";

export type IdCardStudent = {
  student_id: number;
  student_number: string;
  name: string;
  gender?: string | null;
  grade_level?: number | null;
  age?: number | null;
  dateOfBirth?: string | null;
  phone?: string | null;
  address?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  validUntil?: string | null;
  photoUrl?: string | null;
};

type Props = {
  student: IdCardStudent;
  className?: string | null;
  academicYear?: string | null;
  roleLabel?: string | null;
  roleColor?: string | null;
};

const SCHOOL_NAME = "Yekatit 25/67";
const SCHOOL_NAME_AM = "የካቲት 25/67";

function buildQrPayload(student: IdCardStudent, className?: string | null, academicYear?: string | null, roleLabel?: string | null) {
  return JSON.stringify({
    type: roleLabel ? "STAFF_ID" : "STUDENT_ID",
    school: SCHOOL_NAME,
    student_number: student.student_number,
    name: student.name,
    class: className || null,
    academic_year: academicYear || null,
    role: roleLabel || null,
    gender: student.gender || null,
    grade_level: student.grade_level ?? null,
    age: student.age ?? null,
    date_of_birth: student.dateOfBirth || null,
    phone: student.phone || null,
    address: student.address || null,
    valid_until: student.validUntil || null,
    issued_at: new Date().toISOString(),
  });
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function resolvePhotoUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http")) return url;
  return `${API_ORIGIN}${url.startsWith("/") ? url : `/${url}`}`;
}

function formatGenderBilingual(gender?: string | null): string {
  if (!gender) return "—";
  const g = gender.trim().toLowerCase();
  if (g === "male" || g === "m") return "ወንድ | Male";
  if (g === "female" || g === "f") return "ሴት | Female";
  return gender;
}

function formatDob(dob?: string | null, age?: number | null): string {
  if (dob) {
    const d = new Date(dob);
    if (!isNaN(d.getTime())) {
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const y = d.getFullYear();
      const m = months[d.getMonth()];
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}/${m}/${day}`;
    }
  }
  return age != null ? `${age} yrs` : "—";
}

function formatIssuedDate(): string {
  const d = new Date();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getFullYear()}/${months[d.getMonth()]}/${String(d.getDate()).padStart(2, "0")}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates deterministic 1D barcode bar segments (x, width) in a 160-unit viewBox
 * to mirror the FAN barcode strip on the Ethiopian Digital ID Card.
 */
function buildBarcodeBars(code: string): { x: number; w: number }[] {
  const bars: { x: number; w: number }[] = [];
  const text = (code || "STUDENT").toUpperCase();
  let x = 2;

  const pushPattern = (widths: number[]) => {
    for (let i = 0; i < widths.length; i++) {
      const w = widths[i];
      if (i % 2 === 0) bars.push({ x, w });
      x += w;
    }
  };

  // Start guard
  pushPattern([2, 1, 1, 2, 1, 1]);

  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const pattern = [
      ((c >> 0) & 1) + 1,
      ((c >> 1) & 1) + 1,
      ((c >> 2) & 1) + 1,
      ((c >> 3) & 1) + 1,
      ((c >> 4) & 1) + 1,
      ((c >> 5) & 1) + 1,
    ];
    pushPattern(pattern);
  }

  // Stop guard
  pushPattern([2, 1, 1, 1, 2]);
  return bars;
}

function EthiopianFlagSvg({ className = "h-6 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 24" className={className} aria-label="Ethiopian Flag">
      <rect width="36" height="8" y="0" fill="#078930" />
      <rect width="36" height="8" y="8" fill="#FCDD09" />
      <rect width="36" height="8" y="16" fill="#DA121A" />
      <circle cx="18" cy="12" r="5.2" fill="#0F47AF" />
      <polygon
        points="18,7.9 19.05,10.9 22.2,10.9 19.65,12.7 20.6,15.7 18,13.9 15.4,15.7 16.35,12.7 13.8,10.9 16.95,10.9"
        fill="none"
        stroke="#FCDD09"
        strokeWidth="0.75"
      />
      <line x1="18" y1="8.8" x2="18" y2="10.2" stroke="#FCDD09" strokeWidth="0.5" />
      <line x1="21.1" y1="11.2" x2="19.8" y2="11.7" stroke="#FCDD09" strokeWidth="0.5" />
      <line x1="14.9" y1="11.2" x2="16.2" y2="11.7" stroke="#FCDD09" strokeWidth="0.5" />
      <line x1="19.9" y1="14.9" x2="19" y2="13.8" stroke="#FCDD09" strokeWidth="0.5" />
      <line x1="16.1" y1="14.9" x2="17" y2="13.8" stroke="#FCDD09" strokeWidth="0.5" />
    </svg>
  );
}

function GuillocheBackgroundSvg() {
  return (
    <svg
      viewBox="0 0 400 252"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="eid-bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fdf6eb" />
          <stop offset="48%" stopColor="#f4f8f2" />
          <stop offset="100%" stopColor="#dff0ea" />
        </linearGradient>
        <radialGradient id="eid-peach-corner" cx="10%" cy="95%" r="45%">
          <stop offset="0%" stopColor="#f3c6bd" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#f3c6bd" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="eid-mint-corner" cx="92%" cy="12%" r="50%">
          <stop offset="0%" stopColor="#bde4d8" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#bde4d8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="400" height="252" fill="url(#eid-bg-grad)" />
      <rect width="400" height="252" fill="url(#eid-peach-corner)" />
      <rect width="400" height="252" fill="url(#eid-mint-corner)" />

      {/* Guilloche security wave lines */}
      <g fill="none" stroke="#6aa595" strokeWidth="0.45" strokeOpacity="0.42">
        <path d="M-20,40 Q90,10 195,55 T420,35" />
        <path d="M-20,52 Q95,22 200,67 T420,47" />
        <path d="M-20,64 Q100,34 205,79 T420,59" />
        <path d="M-20,76 Q105,46 210,91 T420,71" />
        <path d="M-20,165 Q110,125 220,180 T420,150" />
        <path d="M-20,177 Q115,137 225,192 T420,162" />
        <path d="M-20,189 Q120,149 230,204 T420,174" />
        <path d="M-20,201 Q125,161 235,216 T420,186" />
        <path d="M-20,213 Q130,173 240,228 T420,198" />
      </g>
      <g fill="none" stroke="#c9856b" strokeWidth="0.4" strokeOpacity="0.32">
        <path d="M-10,220 C75,185 150,245 245,205 C315,175 365,220 415,195" />
        <path d="M-10,232 C75,197 150,257 245,217 C315,187 365,232 415,207" />
        <path d="M-10,244 C75,209 150,269 245,229 C315,199 365,244 415,219" />
      </g>

      {/* Faint circular security rosette */}
      <g transform="translate(305, 132)" fill="none" stroke="#7fb3a5" strokeOpacity="0.24" strokeWidth="0.6">
        <circle r="48" />
        <circle r="40" strokeDasharray="3 2" />
        <circle r="31" />
        <circle r="21" strokeDasharray="2 2" />
        <circle r="11" />
      </g>
    </svg>
  );
}

export function StudentIdCard({ student, className, academicYear, roleLabel, roleColor }: Props) {
  const tr = useRegistrarTranslation();
  const [qrUrl, setQrUrl] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(buildQrPayload(student, className, academicYear, roleLabel), {
      width: 240,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [student, className, academicYear, roleLabel]);

  const initials = initialsOf(student.name);
  const photoSrc = resolvePhotoUrl(student.photoUrl);
  const contact = [student.phone, student.address].filter(Boolean).join(" • ");
  const emergencyContact = `${student.emergencyContactName || "Name missing"} • ${student.emergencyContactPhone || "Phone missing"}`;
  const classValue =
    roleLabel ||
    [className, academicYear].filter(Boolean).join(" ") ||
    (student.grade_level != null ? `Grade ${student.grade_level}` : "—");
  const dobOrAge = formatDob(student.dateOfBirth, student.age);
  const genderText = formatGenderBilingual(student.gender);
  const issuedDate = formatIssuedDate();
  const barcodeBars = buildBarcodeBars(student.student_number);
  const totalBarWidth = barcodeBars.length
    ? barcodeBars[barcodeBars.length - 1].x + barcodeBars[barcodeBars.length - 1].w + 2
    : 120;

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-slate-300/90 bg-[#f6f7f1] text-slate-900 shadow-2xl"
      style={{ borderTopColor: roleColor || undefined, borderTopWidth: roleColor ? 6 : undefined }}>
      {/* CR80 aspect ratio (85.6 × 54 mm) */}
      <div className="relative aspect-[85.6/54] w-full overflow-hidden select-none">
        <GuillocheBackgroundSvg />

        {/* Left vertical issue-date margin strip (like Ethiopian Digital ID) */}
        <div
          className="pointer-events-none absolute bottom-2 left-1 top-2 z-10 flex w-3.5 items-center justify-center overflow-hidden"
          aria-hidden="true"
        >
          <div className="flex -rotate-90 items-center gap-1.5 whitespace-nowrap text-[6.5px] leading-none">
            <span className="font-semibold text-[#b45b3e]">የተሰጠበት ቀን</span>
            <span className="font-bold text-slate-800">{issuedDate}</span>
            <span className="font-semibold text-[#b45b3e]">{tr("Date of Issue")}</span>
          </div>
        </div>

        {/* Main inner layout */}
        <div className="relative z-10 flex h-full flex-col justify-between py-2.5 pl-5 pr-3 sm:py-3 sm:pl-6 sm:pr-4">
          {/* Top Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="shrink-0 overflow-hidden rounded-[2px] shadow-xs ring-1 ring-black/10">
                <EthiopianFlagSvg className="h-[18px] w-[27px] sm:h-[21px] sm:w-[32px]" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[8.5px] font-semibold tracking-tight text-slate-700 sm:text-[9.5px]">
                  {SCHOOL_NAME_AM} {roleLabel ? "የሰራተኛ ዲጂታል መታወቂያ ካርድ" : "የተማሪ ዲጂታል መታወቂያ ካርድ"}
                </p>
                <p className="truncate text-[10.5px] font-bold tracking-tight text-slate-900 sm:text-[12px]">
                  {SCHOOL_NAME} {roleLabel ? "Staff Digital ID Card" : "Student Digital ID Card"}
                </p>
              </div>
            </div>

            {/* Top-right school emblem & seal */}
            <div className="flex shrink-0 items-center gap-1.5">
              {roleLabel && (
                <span className="rounded-full px-2 py-1 text-[8px] font-extrabold text-white shadow"
                  style={{ backgroundColor: roleColor || "#334155" }}>
                  {roleLabel}
                </span>
              )}
              <div className="h-6 w-6 overflow-hidden rounded-full border border-emerald-800/25 bg-white shadow-xs sm:h-7 sm:w-7">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/school-logo.jpg" alt={SCHOOL_NAME} className="h-full w-full object-cover" />
              </div>
              <div className="hidden text-right leading-[1.1] sm:block">
                <p className="text-[7px] font-semibold text-emerald-800/80">የተማሪ መታወቂያ</p>
                <p className="text-[7.5px] font-bold tracking-tight text-emerald-900">{tr("Student ID")}</p>
              </div>
            </div>
          </div>

          {/* Center-Bottom Content: Photo (left) + Bilingual Fields & Barcode/QR (right) */}
          <div className="mt-1.5 flex flex-1 items-stretch gap-3 min-h-0">
            {/* Left Portrait Photo */}
            <div className="flex w-[31%] shrink-0 flex-col justify-between">
              <div className="relative h-full w-full overflow-hidden rounded-md border border-slate-400/50 bg-slate-200/80 shadow-inner">
                {photoSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoSrc} alt={student.name} className="h-full w-full object-cover object-top" />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-slate-200 to-slate-300 text-slate-600">
                    <span className="text-xl font-bold tracking-tight sm:text-2xl">{initials || "?"}</span>
                    <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-widest text-slate-500">
                      {tr("Photo")}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Identity Details + Barcode & QR */}
            <div className="flex min-w-0 flex-1 flex-col justify-between">
              <div className="space-y-1">
                {/* Full Name */}
                <div className="min-w-0">
                  <p className="text-[7px] font-semibold leading-none text-[#b45b3e] sm:text-[7.5px]">
                    ሙሉ ስም | Full Name
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] font-extrabold leading-tight text-slate-900 sm:text-[13px]">
                    {student.name}
                  </p>
                </div>

                {/* DOB / Age & Sex */}
                <div className="grid grid-cols-2 gap-x-2">
                  <div className="min-w-0">
                    <p className="truncate text-[6.8px] font-semibold leading-none text-[#b45b3e] sm:text-[7.2px]">
                      {student.dateOfBirth ? "የትውልድ ቀን | Date of Birth" : "ዕድሜ | Age"}
                    </p>
                    <p className="mt-0.5 truncate text-[9.5px] font-bold leading-tight text-slate-900 sm:text-[10.5px]">
                      {dobOrAge}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[6.8px] font-semibold leading-none text-[#b45b3e] sm:text-[7.2px]">
                      ፆታ | Sex
                    </p>
                    <p className="mt-0.5 truncate text-[9.5px] font-bold leading-tight text-slate-900 sm:text-[10.5px]">
                      {genderText}
                    </p>
                  </div>
                </div>

                {/* Class & Date of Expiry */}
                <div className="grid grid-cols-2 gap-x-2">
                  <div className="min-w-0">
                    <p className="truncate text-[6.8px] font-semibold leading-none text-[#b45b3e] sm:text-[7.2px]">
                      {roleLabel ? "ሚና | Role" : "ክፍል | Class"}
                    </p>
                    <p className="mt-0.5 truncate text-[9px] font-bold leading-tight text-slate-900 sm:text-[10px]">
                      {classValue}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[6.8px] font-semibold leading-none text-[#b45b3e] sm:text-[7.2px]">
                      የሚያበቃበት ቀን | Expiry
                    </p>
                    <p className="mt-0.5 truncate text-[9px] font-bold leading-tight text-slate-900 sm:text-[10px]">
                      {student.validUntil || "—"}
                    </p>
                  </div>
                </div>

                {contact && (
                  <p className="truncate text-[7.5px] font-medium leading-tight text-slate-600">
                    {contact}
                  </p>
                )}
                <p className="truncate text-[7.5px] font-semibold leading-tight text-slate-700">
                  Emergency:                   {tr("Emergency:")} {emergencyContact.split(" • ").map(value => tr(value)).join(" • ")}
                </p>
              </div>

              {/* Bottom ID Number + 1D Barcode + Verification QR */}
              <div className="mt-1 flex items-end justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 rounded bg-white/85 px-1.5 py-0.5 ring-1 ring-slate-300/60">
                    <div className="shrink-0 leading-[1.05] text-[6px] font-bold text-[#b45b3e]">
                      <div>መታወቂያ</div>
                      <div>{tr("ID NO")}</div>
                    </div>
                    <span className="truncate font-mono text-[9.5px] font-extrabold tracking-wider text-slate-900 sm:text-[10.5px]">
                      {student.student_number}
                    </span>
                  </div>
                  <div className="mt-0.5 rounded-xs bg-white/80 px-1 py-0.5">
                    <svg
                      viewBox={`0 0 ${totalBarWidth} 22`}
                      preserveAspectRatio="none"
                      className="h-3.5 w-full sm:h-4"
                      aria-label={`${tr("ID NO")} ${student.student_number}`}
                    >
                      {barcodeBars.map((b, idx) => (
                        <rect key={idx} x={b.x} y={0} width={b.w} height={22} fill="#111827" />
                      ))}
                    </svg>
                  </div>
                </div>

                {/* Compact verification QR */}
                <div className="shrink-0 rounded border border-emerald-900/20 bg-white/95 p-0.5 shadow-xs">
                  {qrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                <img src={qrUrl} alt={tr("Student ID QR code")} className="h-10 w-10 sm:h-11 sm:w-11" />
                  ) : (
                    <div className="h-10 w-10 animate-pulse rounded bg-slate-200 sm:h-11 sm:w-11" />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function printIdCard(student: IdCardStudent, className?: string | null, academicYear?: string | null, language: "en" | "am" = "en", roleLabel?: string | null) {
  QRCode.toDataURL(buildQrPayload(student, className, academicYear, roleLabel), {
    width: 400,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  })
    .then((qrUrl) => {
      const tr = (message: string) => translateRegistrarText(message, language);
      const initials = initialsOf(student.name);
      const photoSrc = resolvePhotoUrl(student.photoUrl);
      const contact = [student.phone, student.address].filter(Boolean).join(" • ");
      const emergencyContact = `${tr(student.emergencyContactName || "Name missing")} • ${tr(student.emergencyContactPhone || "Phone missing")}`;
      const classValue =
        [className, academicYear].filter(Boolean).join(" ") ||
        (student.grade_level != null ? `Grade ${student.grade_level}` : "—");
      const dobOrAge = formatDob(student.dateOfBirth, student.age);
      const dobLabel = student.dateOfBirth ? "የትውልድ ቀን | Date of Birth" : "ዕድሜ | Age";
      const genderText = formatGenderBilingual(student.gender);
      const issuedDate = formatIssuedDate();
      const logoSrc = typeof window !== "undefined" ? `${window.location.origin}/school-logo.jpg` : "/school-logo.jpg";

      const barcodeBars = buildBarcodeBars(student.student_number);
      const totalBarWidth = barcodeBars.length
        ? barcodeBars[barcodeBars.length - 1].x + barcodeBars[barcodeBars.length - 1].w + 2
        : 120;
      const barcodeRects = barcodeBars
        .map((b) => `<rect x="${b.x}" y="0" width="${b.w}" height="22" fill="#111827" />`)
        .join("");

      const html = `<!DOCTYPE html>
<html><head><title>ID Card - ${escapeHtml(student.name)}</title>
<style>
  @page { size: 85.6mm 54mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', 'Nyala', 'Abyssinica SIL', Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .card { position: relative; width: 85.6mm; height: 54mm; overflow: hidden; border-radius: 3.2mm; border: 0.25mm solid #cbd5e1; background: linear-gradient(135deg, #fdf6eb 0%, #f4f8f2 48%, #dff0ea 100%); color: #0f172a; }
  .bg-svg { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.5; pointer-events: none; }
  .side-strip { position: absolute; left: 1.2mm; top: 2mm; bottom: 2mm; width: 3mm; display: flex; align-items: center; justify-content: center; overflow: hidden; z-index: 2; }
  .side-text { transform: rotate(-90deg); white-space: nowrap; font-size: 1.5mm; line-height: 1; display: flex; gap: 1.2mm; align-items: center; }
  .terracotta { color: #b45b3e; font-weight: 600; }
  .inner { position: relative; z-index: 2; height: 100%; display: flex; flex-direction: column; justify-content: space-between; padding: 2.6mm 3mm 2.6mm 5mm; }
  .header { display: flex; align-items: center; justify-content: space-between; gap: 2mm; }
  .header-left { display: flex; align-items: center; gap: 2mm; min-width: 0; }
  .flag { width: 7.5mm; height: 5mm; border-radius: 0.4mm; box-shadow: 0 0 0 0.15mm rgba(0,0,0,0.12); flex-shrink: 0; }
  .title-am { font-size: 2.1mm; font-weight: 600; color: #334155; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .title-en { font-size: 2.65mm; font-weight: 700; color: #0f172a; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .header-right { display: flex; align-items: center; gap: 1.2mm; flex-shrink: 0; }
  .seal { width: 6mm; height: 6mm; border-radius: 50%; border: 0.25mm solid rgba(6,95,70,0.28); object-fit: cover; background: #fff; }
  .seal-label { text-align: right; line-height: 1.1; }
  .seal-am { font-size: 1.5mm; font-weight: 600; color: #065f46; }
  .seal-en { font-size: 1.7mm; font-weight: 700; color: #064e3b; }
  .body { display: flex; flex: 1; gap: 2.8mm; margin-top: 1.6mm; min-height: 0; }
  .photo-col { width: 31%; flex-shrink: 0; display: flex; }
  .photo-box { width: 100%; height: 100%; border-radius: 1.3mm; border: 0.25mm solid rgba(100,116,139,0.5); background: #e2e8f0; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #475569; }
  .photo-box img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
  .initials { font-size: 6mm; font-weight: 700; }
  .info-col { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; }
  .lbl { font-size: 1.65mm; font-weight: 600; color: #b45b3e; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .name-val { font-size: 3mm; font-weight: 800; color: #0f172a; line-height: 1.15; margin-top: 0.3mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1.6mm; margin-top: 1mm; }
  .val { font-size: 2.25mm; font-weight: 700; color: #0f172a; line-height: 1.15; margin-top: 0.3mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .contact { font-size: 1.7mm; color: #475569; margin-top: 0.8mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .emergency-contact { font-size: 1.7mm; font-weight: 600; color: #334155; margin-top: 0.5mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bottom { display: flex; align-items: flex-end; justify-content: space-between; gap: 1.8mm; margin-top: 1mm; }
  .id-wrap { flex: 1; min-width: 0; }
  .id-strip { display: flex; align-items: center; gap: 1.4mm; background: rgba(255,255,255,0.88); border: 0.2mm solid rgba(148,163,184,0.6); border-radius: 0.8mm; padding: 0.45mm 1.3mm; }
  .id-tag { font-size: 1.35mm; font-weight: 700; color: #b45b3e; line-height: 1.05; flex-shrink: 0; }
  .id-num { font-family: 'Courier New', monospace; font-size: 2.35mm; font-weight: 800; letter-spacing: 0.08em; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .barcode-box { margin-top: 0.6mm; background: rgba(255,255,255,0.85); border-radius: 0.6mm; padding: 0.4mm 0.8mm; }
  .barcode-svg { width: 100%; height: 3.6mm; display: block; }
  .qr-box { flex-shrink: 0; background: #fff; border: 0.25mm solid rgba(6,78,59,0.22); border-radius: 1mm; padding: 0.6mm; }
  .qr-box img { width: 10.5mm; height: 10.5mm; display: block; }
</style></head>
<body onload="window.print()">
  <div class="card">
    <svg viewBox="0 0 400 252" preserveAspectRatio="none" class="bg-svg">
      <g fill="none" stroke="#6aa595" stroke-width="0.45" stroke-opacity="0.42">
        <path d="M-20,40 Q90,10 195,55 T420,35" />
        <path d="M-20,52 Q95,22 200,67 T420,47" />
        <path d="M-20,64 Q100,34 205,79 T420,59" />
        <path d="M-20,170 Q110,130 220,185 T420,155" />
        <path d="M-20,185 Q115,145 225,200 T420,170" />
        <path d="M-20,200 Q120,160 230,215 T420,185" />
      </g>
      <g transform="translate(305, 132)" fill="none" stroke="#7fb3a5" stroke-opacity="0.24" stroke-width="0.6">
        <circle r="48" /><circle r="38" stroke-dasharray="3 2" /><circle r="28" /><circle r="16" />
      </g>
    </svg>

    <div class="side-strip">
      <div class="side-text">
        <span class="terracotta">የተሰጠበት ቀን</span>
        <strong>${escapeHtml(issuedDate)}</strong>
        <span class="terracotta">${escapeHtml(tr("Date of Issue"))}</span>
      </div>
    </div>

    <div class="inner">
      <div class="header">
        <div class="header-left">
          <svg viewBox="0 0 36 24" class="flag">
            <rect width="36" height="8" y="0" fill="#078930" />
            <rect width="36" height="8" y="8" fill="#FCDD09" />
            <rect width="36" height="8" y="16" fill="#DA121A" />
            <circle cx="18" cy="12" r="5.2" fill="#0F47AF" />
            <polygon points="18,7.9 19.05,10.9 22.2,10.9 19.65,12.7 20.6,15.7 18,13.9 15.4,15.7 16.35,12.7 13.8,10.9 16.95,10.9" fill="none" stroke="#FCDD09" stroke-width="0.75" />
          </svg>
          <div style="min-width:0">
            <div class="title-am">${SCHOOL_NAME_AM} የተማሪ ዲጂታል መታወቂያ ካርድ</div>
            <div class="title-en">${SCHOOL_NAME} Student Digital ID Card</div>
          </div>
        </div>
        <div class="header-right">
          <img src="${logoSrc}" alt="" class="seal" onerror="this.style.display='none'" />
          <div class="seal-label">
            <div class="seal-am">የተማሪ መታወቂያ</div>
            <div class="seal-en">${escapeHtml(tr("Student ID"))}</div>
          </div>
        </div>
      </div>

      <div class="body">
        <div class="photo-col">
          <div class="photo-box">
            ${photoSrc ? `<img src="${photoSrc}" alt="" />` : `<span class="initials">${escapeHtml(initials || "?")}</span>`}
          </div>
        </div>

        <div class="info-col">
          <div>
            <div>
              <div class="lbl">ሙሉ ስም | Full Name</div>
              <div class="name-val">${escapeHtml(student.name)}</div>
            </div>
            <div class="grid2">
              <div style="min-width:0">
                <div class="lbl">${dobLabel}</div>
                <div class="val">${escapeHtml(dobOrAge)}</div>
              </div>
              <div style="min-width:0">
                <div class="lbl">ፆታ | Sex</div>
                <div class="val">${escapeHtml(genderText)}</div>
              </div>
            </div>
            <div class="grid2">
              <div style="min-width:0">
                <div class="lbl">ክፍል | Class</div>
                <div class="val">${escapeHtml(classValue)}</div>
              </div>
              <div style="min-width:0">
                <div class="lbl">የሚያበቃበት ቀን | Expiry</div>
                <div class="val">${escapeHtml(student.validUntil || "—")}</div>
              </div>
            </div>
            ${contact ? `<div class="contact">${escapeHtml(contact)}</div>` : ""}
            <div class="emergency-contact">${escapeHtml(tr("Emergency:"))} ${escapeHtml(emergencyContact)}</div>
          </div>

          <div class="bottom">
            <div class="id-wrap">
              <div class="id-strip">
                <div class="id-tag"><div>መታወቂያ</div><div>${escapeHtml(tr("ID NO"))}</div></div>
                <span class="id-num">${escapeHtml(student.student_number)}</span>
              </div>
              <div class="barcode-box">
                <svg viewBox="0 0 ${totalBarWidth} 22" preserveAspectRatio="none" class="barcode-svg">${barcodeRects}</svg>
              </div>
            </div>
            <div class="qr-box"><img src="${qrUrl}" alt="QR" /></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

      const win = window.open("", "_blank", "width=600,height=400");
      if (!win) return;
      win.document.write(html);
      win.document.close();
    })
    .catch(() => {});
}
