"use client";

import { useRef, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import { useRegistrarTranslation } from "@/translations/registrar";

export type StagedDocument = {
  key: string;
  documentType: string;
  label: string;
  required: boolean;
  file: File | null;
  meta?: Record<string, string>;
};

const ACCEPT = ".pdf,.jpg,.jpeg,.png";
const MAX_BYTES = 15 * 1024 * 1024;

export default function DocumentUploadCard({
  doc,
  onChange,
}: {
  doc: StagedDocument;
  onChange: (next: StagedDocument) => void;
}) {
  const tr = useRegistrarTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  function validateAndSet(file: File | null) {
    setError("");
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "jpg", "jpeg", "png"].includes(ext)) {
      setError("Only PDF, JPG, JPEG, PNG files are allowed.");
      return;
    }
    if (file.size >= MAX_BYTES) {
      setError("File must be smaller than 15 MB.");
      return;
    }
    onChange({ ...doc, file });
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); validateAndSet(e.dataTransfer.files?.[0] || null); }}
      className={`rounded-2xl border p-4 ${
        dragging
          ? "border-teal-500 bg-teal-50 dark:bg-teal-900/20"
          : doc.file
            ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-900/10"
            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <FileText className={`h-5 w-5 shrink-0 ${doc.file ? "text-emerald-600" : "text-slate-400"}`} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {tr(doc.label)}
              {doc.required && <span className="text-rose-500"> *</span>}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr("PDF, JPG, PNG — smaller than 15 MB")}
            </p>
          </div>
        </div>
        {doc.file ? (
          <button
            type="button"
            onClick={() => { onChange({ ...doc, file: null }); setError(""); }}
            className="text-rose-500 hover:text-rose-700"
            aria-label={tr("Remove file")}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" /> {tr("Choose file")}
          </button>
        )}
      </div>

      {doc.file && (
        <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 truncate">
          {doc.file.name} ({(doc.file.size / 1024).toFixed(0)} KB)
        </p>
      )}
      {error && <p className="mt-2 text-xs text-rose-600">{tr(error)}</p>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => validateAndSet(e.target.files?.[0] || null)}
      />
    </div>
  );
}
