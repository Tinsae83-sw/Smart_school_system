"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ADMIN_API_BASE } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { toast } from "@/components/Toast";
import { useAdminTranslation, type AdminTranslationKey } from "@/translations/admin";

type UserRole =
  | "ADMIN" | "PRINCIPAL" | "VP_ACADEMIC" | "VP_ADMINISTRATION" | "DEPARTMENT_HEAD"
  | "TEACHER" | "STUDENT" | "PARENT" | "PTSA_REPRESENTATIVE" | "SIC_MEMBER"
  | "FINANCIAL_OFFICER" | "REGISTRAR" | "NON_ACADEMIC_STAFF";

type UserAccount = {
  user_id: number;
  full_name: string;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  email: string;
  phone_number?: string | null;
  role: UserRole;
  is_active: boolean;
  is_locked?: boolean;
  login_blocked_until?: string | null;
  created_at: string;
  last_login?: string | null;
  teacher?: { employee_id?: string; department?: string; hire_date?: string; degree_level?: string; gender?: string; age?: number; experience_years?: number; grade_levels?: number[] } | null;
  student?: { student_number?: string | null; enrollment_date?: string; current_class_id?: number; current_class?: { class_name?: string } | null; date_of_birth?: string; gender?: string } | null;
  parent?: { relationship?: string; address?: string; preferred_language?: string } | null;
  administrator?: { employee_id?: string; access_level?: string } | null;
  principal?: { employee_id?: string } | null;
  vp_academic?: { employee_id?: string } | null;
  vp_administration?: { employee_id?: string } | null;
  department_head?: { employee_id?: string; department?: string } | null;
  non_academic_staff?: { employee_id?: string; role?: string; department?: string } | null;
};

type UserPage = {
  items: UserAccount[];
  pagination: { page: number; pageSize: number; total: number; pageCount: number };
};

type TemporaryCredential = {
  email: string;
  temporary_password: string;
  temporary_password_expires_at: string;
};
type EmailDelivery = { sent: boolean; retry_available: boolean; error?: string };

type ImportPreview = {
  rowCount: number;
  validCount: number;
  invalidCount: number;
  rows: { rowNumber: number; fullName: string; email: string; role: string; valid: boolean; errors: string[] }[];
};

type ImportResult = {
  importedCount: number;
  imported: (TemporaryCredential & { rowNumber: number; user_id: number; email_delivery: EmailDelivery })[];
  errors: { rowNumber: number; errors: string[] }[];
};

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; user: UserAccount }
  | { kind: "view"; user: UserAccount }
  | { kind: "delete"; user: UserAccount }
  | { kind: "credentials"; credentials: TemporaryCredential[]; userId?: number; emailSent?: boolean; deliveryError?: string };

type AccountForm = Record<string, string>;

const USER_ROLES: UserRole[] = [
  "ADMIN", "PRINCIPAL", "VP_ACADEMIC", "VP_ADMINISTRATION", "DEPARTMENT_HEAD",
  "TEACHER", "STUDENT", "PARENT", "PTSA_REPRESENTATIVE", "SIC_MEMBER",
  "FINANCIAL_OFFICER", "REGISTRAR", "NON_ACADEMIC_STAFF",
];
const EMPTY_FORM: AccountForm = {
  first_name: "",
  middle_name: "",
  last_name: "",
  email: "",
  phone_number: "",
  role: "STUDENT",
  employee_id: "",
  department: "",
  degree_level: "",
  grade_levels: "",
  age: "",
  experience_years: "",
  hire_date: "",
  gender: "",
  student_number: "",
  enrollment_date: "",
  current_class_name: "",
  date_of_birth: "",
  relationship: "",
  preferred_language: "en",
  address: "",
  access_level: "SCHOOL",
  appointment_date: "",
  position: "",
  sic_role: "",
  term_start: "",
  term_end: "",
  staff_role: "",
  full_name: "",
};

const ROLE_LABEL_KEYS: Record<UserRole, AdminTranslationKey> = {
  ADMIN: "roleAdmin",
  PRINCIPAL: "rolePrincipal",
  VP_ACADEMIC: "roleVpAcademic",
  VP_ADMINISTRATION: "roleVpAdministration",
  DEPARTMENT_HEAD: "roleDepartmentHead",
  TEACHER: "roleTeacher",
  STUDENT: "roleStudent",
  PARENT: "roleParent",
  PTSA_REPRESENTATIVE: "rolePtsa",
  SIC_MEMBER: "roleSic",
  FINANCIAL_OFFICER: "roleFinancialOfficer",
  REGISTRAR: "roleRegistrar",
  NON_ACADEMIC_STAFF: "roleNonAcademicStaff",
};

async function adminFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = getToken("ADMIN");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(`${ADMIN_API_BASE}/users${path}`, {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null &&
      "error" in payload && typeof payload.error === "string"
      ? payload.error
      : `Request failed (${response.status}).`;
    const requestError = new Error(message) as Error & { fieldErrors?: Record<string, string> };
    if (typeof payload === "object" && payload !== null &&
      "fieldErrors" in payload && typeof payload.fieldErrors === "object" && payload.fieldErrors !== null) {
      requestError.fieldErrors = payload.fieldErrors as Record<string, string>;
    }
    throw requestError;
  }
  return payload;
}

function roleRequiresEmployeeId(role: string) {
  return ["ADMIN", "PRINCIPAL", "VP_ACADEMIC", "VP_ADMINISTRATION", "DEPARTMENT_HEAD", "TEACHER", "NON_ACADEMIC_STAFF"].includes(role);
}

export default function AdminUsersPage() {
  const tr = useAdminTranslation();
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [locked, setLocked] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [form, setForm] = useState<AccountForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    if (search.trim()) params.set("search", search.trim());
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    if (locked) params.set("locked", locked);
    try {
      const response = await adminFetch(`?${params.toString()}`) as UserPage;
      setAccounts(response.items);
      setPageCount(Math.max(1, response.pagination.pageCount));
      setTotal(response.pagination.total);
    } catch {
      setLoadError(tr("loadUsersError"));
    } finally {
      setLoading(false);
    }
  }, [locked, page, role, search, status, tr]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const visibleRole = useMemo(() => dialog?.kind === "create" ? form.role as UserRole : null, [dialog, form.role]);

  function updateForm(field: string, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function openCreate() {
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setFieldErrors({});
    setDialog({ kind: "create" });
  }

  function openEdit(user: UserAccount) {
    setFormError("");
    setFieldErrors({});
    setForm({
      ...EMPTY_FORM,
      first_name: user.first_name || "",
      middle_name: user.middle_name || "",
      last_name: user.last_name || "",
      email: user.email,
      phone_number: user.phone_number || "",
      role: user.role,
    });
    setDialog({ kind: "edit", user });
  }

  async function openView(user: UserAccount) {
    try {
      const detail = await adminFetch(`/${user.user_id}`) as UserAccount;
      setDialog({ kind: "view", user: detail });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("loadUsersError"));
    }
  }

  function createPayload() {
    const payload: Record<string, unknown> = { ...form };
    delete payload.full_name;
    delete payload.grade_levels;
    if (form.grade_levels.trim()) {
      payload.grade_levels = form.grade_levels.split(/[;,]/).map((grade) => Number(grade.trim()));
    }
    for (const key of Object.keys(payload)) {
      if (payload[key] === "") delete payload[key];
    }
    return payload;
  }

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || (dialog.kind !== "create" && dialog.kind !== "edit")) return;
    setFormError("");
    setFieldErrors({});
    setSaving(true);
    try {
      if (dialog.kind === "create") {
        const response = await adminFetch("", {
          method: "POST",
          body: JSON.stringify(createPayload()),
        }) as TemporaryCredential & { user_id: number; email_delivery: EmailDelivery };
        toast.success(tr("createSuccess"));
        setDialog({
          kind: "credentials",
          userId: response.user_id,
          emailSent: response.email_delivery.sent,
          deliveryError: response.email_delivery.error,
          credentials: [{
            email: response.email,
            temporary_password: response.temporary_password,
            temporary_password_expires_at: response.temporary_password_expires_at,
          }],
        });
      } else {
        await adminFetch(`/${dialog.user.user_id}`, {
          method: "PUT",
          body: JSON.stringify({
            first_name: form.first_name,
            middle_name: form.middle_name,
            last_name: form.last_name,
            email: form.email,
            phone_number: form.phone_number || null,
          }),
        });
        toast.success(tr("updateSuccess"));
        setDialog(null);
      }
      await loadAccounts();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : tr("requestFailed"));
      setFieldErrors(error instanceof Error && "fieldErrors" in error && error.fieldErrors
        ? error.fieldErrors as Record<string, string>
        : {});
    } finally {
      setSaving(false);
    }
  }

  async function setAccountStatus(user: UserAccount, isActive: boolean) {
    const confirmation = window.confirm(isActive ? `${tr("activate")} ${user.full_name}?` : `${tr("deactivate")} ${user.full_name}?`);
    if (!confirmation) return;
    try {
      await adminFetch(`/${user.user_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: isActive }),
      });
      toast.success(isActive ? tr("activate") : tr("deactivate"));
      await loadAccounts();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("requestFailed"));
    }
  }

  async function resendCredentials(userId: number, email: string) {
    if (!window.confirm(tr("confirmResendCredentials"))) return;
    try {
      const response = await adminFetch(`/${userId}/resend-credentials`, { method: "POST" }) as TemporaryCredential;
      toast.success(tr("credentialsSent"));
      setDialog({ kind: "credentials", userId, emailSent: true, credentials: [{ ...response, email: response.email || email }] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("requestFailed"));
    }
  }

  async function unlockAccount(user: UserAccount) {
    if (!window.confirm(tr("confirmUnlock"))) return;
    try {
      await adminFetch(`/${user.user_id}/unlock`, { method: "POST" });
      toast.success(tr("unlockSuccess"));
      await loadAccounts();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("unlockFailed"));
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dialog?.kind !== "delete") return;
    try {
      await adminFetch(`/${dialog.user.user_id}`, {
        method: "DELETE",
        body: JSON.stringify({ confirmation_email: confirmationEmail }),
      });
      toast.success(tr("delete"));
      setDialog(null);
      setConfirmationEmail("");
      await loadAccounts();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("deleteBlocked"));
    }
  }

  async function downloadTemplate() {
    try {
      const token = getToken("ADMIN");
      const response = await fetch(`${ADMIN_API_BASE}/users/import/template`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error(tr("templateFailed"));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "user-import-template.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(tr("templateFailed"));
    }
  }

  async function uploadCsv(mode: "preview" | "import") {
    if (!selectedFile) return;
    setImporting(true);
    setImportResult(null);
    try {
      const body = new FormData();
      body.append("file", selectedFile);
      const response = await adminFetch(mode === "preview" ? "/import/preview" : "/import", {
        method: "POST",
        body,
      }) as ImportPreview | ImportResult;
      if (mode === "preview") {
        setPreview(response as ImportPreview);
      } else {
        setImportResult(response as ImportResult);
        setPreview(null);
        toast.success(tr("importComplete"));
        await loadAccounts();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : mode === "preview" ? tr("previewFailed") : tr("importFailed"));
    } finally {
      setImporting(false);
    }
  }

  async function copyCredential(password: string) {
    try {
      await navigator.clipboard.writeText(password);
      toast.success(tr("copied"));
    } catch {
      toast.error(tr("requestFailed"));
    }
  }

  function renderField(label: AdminTranslationKey, name: string, required = false, type = "text") {
    return (
      <label key={name} className="block text-sm font-medium text-slate-700 dark:text-slate-200">
        {tr(label)}
        <input
          required={required}
          type={type}
          value={form[name] || ""}
          onChange={(event) => updateForm(name, event.target.value)}
          aria-invalid={Boolean(fieldErrors[name])}
          aria-describedby={fieldErrors[name] ? `${name}-error` : undefined}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        />
        {fieldErrors[name] ? <span id={`${name}-error`} className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{fieldErrors[name]}</span> : null}
      </label>
    );
  }

  function roleFields() {
    if (!visibleRole) return null;
    const fields: ReactNode[] = [];
    if (roleRequiresEmployeeId(visibleRole)) fields.push(renderField("employeeId", "employee_id", true));
    if (["TEACHER", "DEPARTMENT_HEAD", "NON_ACADEMIC_STAFF"].includes(visibleRole)) {
      fields.push(renderField("department", "department", visibleRole === "TEACHER"));
    }
    if (visibleRole === "TEACHER") {
      fields.push(renderField("degreeLevel", "degree_level", true));
      fields.push(renderField("age", "age", true, "number"));
      fields.push(renderField("experienceYears", "experience_years", true, "number"));
      fields.push(renderField("hireDate", "hire_date", true, "date"));
      fields.push(renderField("gender", "gender", true));
      fields.push(renderField("gradeLevels", "grade_levels", true));
    }
    if (visibleRole === "STUDENT") {
      fields.push(renderField("studentNumber", "student_number", true));
      fields.push(renderField("enrollmentDate", "enrollment_date", true, "date"));
      fields.push(renderField("currentClass", "current_class_name", true));
      fields.push(renderField("dateOfBirth", "date_of_birth", false, "date"));
      fields.push(renderField("gender", "gender"));
    }
    if (visibleRole === "PARENT") {
      fields.push(renderField("relationship", "relationship", true));
      fields.push(renderField("address", "address"));
      fields.push(renderField("preferredLanguage", "preferred_language"));
    }
    if (visibleRole === "NON_ACADEMIC_STAFF") fields.push(renderField("staffRole", "staff_role", true));
    if (visibleRole === "ADMIN") fields.push(renderField("accessLevel", "access_level"));
    if (["PRINCIPAL", "VP_ACADEMIC", "VP_ADMINISTRATION", "DEPARTMENT_HEAD"].includes(visibleRole)) {
      fields.push(renderField("appointmentDate", "appointment_date", false, "date"));
    }
    if (visibleRole === "PTSA_REPRESENTATIVE") fields.push(renderField("position", "position"));
    if (visibleRole === "SIC_MEMBER") fields.push(renderField("sicRole", "sic_role"));
    if (["PTSA_REPRESENTATIVE", "SIC_MEMBER"].includes(visibleRole)) {
      fields.push(renderField("termStart", "term_start", false, "date"));
      fields.push(renderField("termEnd", "term_end", false, "date"));
    }
    return <div className="grid gap-4 sm:grid-cols-2">{fields}</div>;
  }

  return (
    <section className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{tr("usersTitle")}</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{tr("usersSubtitle")}</p>
        </div>
        <button type="button" onClick={openCreate} className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
          {tr("createAccount")}
        </button>
      </div>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">{tr("importTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{tr("importDescription")}</p>
          </div>
          <button type="button" onClick={() => void downloadTemplate()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700">
            {tr("downloadTemplate")}
          </button>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex-1 text-sm font-medium">
            {tr("chooseCsv")}
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] || null);
                setPreview(null);
                setImportResult(null);
              }}
              className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm dark:border-slate-600"
            />
          </label>
          <button type="button" disabled={!selectedFile || importing} onClick={() => void uploadCsv("preview")} className="rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50 dark:text-teal-300">
            {importing ? tr("loading") : tr("previewCsv")}
          </button>
          <button type="button" disabled={!preview?.validCount || importing} onClick={() => void uploadCsv("import")} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {importing ? tr("loading") : tr("importCsv")}
          </button>
        </div>
        {preview ? (
          <div className="mt-4 overflow-x-auto">
            <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">
              {tr("validRows")}: {preview.validCount} · {tr("invalidRows")}: {preview.invalidCount}
            </p>
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead><tr className="border-b border-slate-200 dark:border-slate-700"><th className="p-2">{tr("row")}</th><th className="p-2">{tr("name")}</th><th className="p-2">{tr("email")}</th><th className="p-2">{tr("role")}</th><th className="p-2">{tr("errors")}</th></tr></thead>
              <tbody>
                {preview.rows.map((item) => (
                  <tr key={item.rowNumber} className="border-b border-slate-100 align-top dark:border-slate-700">
                    <td className="p-2">{item.rowNumber}</td>
                    <td className="p-2">{item.fullName}</td>
                    <td className="p-2">{item.email}</td>
                    <td className="p-2">{item.role}</td>
                    <td className="p-2 text-rose-700 dark:text-rose-300">{item.errors.join(" ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !importResult ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{tr("noPreview")}</p>
        ) : null}
        {importResult && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
            <h3 className="font-semibold">{tr("importComplete")}: {importResult.importedCount}</h3>
            <p className="mt-1 text-sm">{tr("importPasswordsNotice")}</p>
            <div className="mt-3 space-y-2">
              {importResult.imported.map((item) => (
                <div key={item.user_id}>
                  <CredentialRow credential={item} tr={tr} onCopy={copyCredential} />
                  <p className={`mt-1 text-xs ${item.email_delivery.sent ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                    {item.email_delivery.sent ? tr("credentialsSent") : item.email_delivery.error || tr("emailDeliveryFailed")}
                  </p>
                  {!item.email_delivery.sent && (
                    <button type="button" onClick={() => void resendCredentials(item.user_id, item.email)} className="mt-1 text-sm text-teal-700 underline dark:text-teal-300">
                      {tr("resendCredentials")}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {importResult.errors.map((item) => (
              <p key={item.rowNumber} className="mt-2 text-sm text-rose-700 dark:text-rose-300">{tr("row")} {item.rowNumber}: {item.errors.join(" ")}</p>
            ))}
          </div>
        )}
      </section>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={tr("searchUsers")} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800" />
        <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800">
          <option value="">{tr("allRoles")}</option>
          {USER_ROLES.map((item) => <option key={item} value={item}>{tr(ROLE_LABEL_KEYS[item])}</option>)}
        </select>
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800">
          <option value="">{tr("allStatuses")}</option>
          <option value="active">{tr("active")}</option>
          <option value="inactive">{tr("inactive")}</option>
        </select>
        <select value={locked} onChange={(event) => { setLocked(event.target.value); setPage(1); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800">
          <option value="">{tr("allLockStates")}</option>
          <option value="locked">{tr("locked")}</option>
          <option value="unlocked">{tr("unlocked")}</option>
        </select>
      </div>

      {loading ? (
        <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">{tr("loadingUsers")}</div>
      ) : loadError ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <p>{loadError}</p><button type="button" onClick={() => void loadAccounts()} className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-white">{tr("adminRetry")}</button>
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">{tr("noAccounts")}</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-700/50 dark:text-slate-300">
              <tr><th className="p-3">{tr("name")}</th><th className="p-3">{tr("email")}</th><th className="p-3">{tr("role")}</th><th className="p-3">{tr("status")}</th><th className="p-3">{tr("registered")}</th><th className="p-3">{tr("actions")}</th></tr>
            </thead>
            <tbody>
              {accounts.map((user) => (
                <tr key={user.user_id} className="border-t border-slate-100 align-top dark:border-slate-700">
                  <td className="p-3"><span className="font-medium">{user.full_name}</span><span className="mt-1 block text-xs text-slate-500">#{user.user_id}</span></td>
                  <td className="p-3">{user.email}<span className="mt-1 block text-xs text-slate-500">{user.phone_number || "—"}</span></td>
                  <td className="p-3">{tr(ROLE_LABEL_KEYS[user.role])}</td>
                  <td className="p-3"><span className={user.is_active ? "text-emerald-700 dark:text-emerald-300" : "text-slate-500"}>{user.is_active ? tr("active") : tr("inactive")}</span>{user.is_locked && <span className="mt-1 block text-xs text-rose-600">{tr("locked")}</span>}</td>
                  <td className="p-3">{new Date(user.created_at).toLocaleDateString()}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void openView(user)} className="text-teal-700 underline dark:text-teal-300">{tr("viewAccount")}</button>
                      <button type="button" onClick={() => openEdit(user)} className="text-teal-700 underline dark:text-teal-300">{tr("editAccount")}</button>
                      {user.role === "PRINCIPAL" && user.is_active && <button type="button" onClick={() => void resendCredentials(user.user_id, user.email)} className="text-teal-700 underline dark:text-teal-300">{tr("resendCredentials")}</button>}
                      {user.is_locked && <button type="button" onClick={() => void unlockAccount(user)} className="text-amber-700 underline dark:text-amber-300">{tr("unlock")}</button>}
                      <button type="button" onClick={() => void setAccountStatus(user, !user.is_active)} className="text-teal-700 underline dark:text-teal-300">{user.is_active ? tr("deactivate") : tr("activate")}</button>
                      <button type="button" onClick={() => { setConfirmationEmail(""); setDialog({ kind: "delete", user }); }} className="text-rose-700 underline dark:text-rose-300">{tr("delete")}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-col gap-3 border-t border-slate-200 p-3 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-slate-700">
            <span>{total.toLocaleString()} · {page} / {pageCount}</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-600">{tr("previousPage")}</button>
              <button type="button" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-600">{tr("nextPage")}</button>
            </div>
          </div>
        </div>
      )}

      {dialog && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <div role="dialog" aria-modal="true" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800 sm:p-7">
            {(dialog.kind === "create" || dialog.kind === "edit") && (
              <>
                <h2 className="mb-5 text-xl font-bold">{dialog.kind === "create" ? tr("createAccount") : tr("editAccount")}</h2>
                <form onSubmit={(event) => void submitAccount(event)} className="space-y-5">
                  {dialog.kind === "create" ? (
                    <>
                      <div className="grid gap-4 sm:grid-cols-3">
                        {renderField("firstName", "first_name", true)}
                        {renderField("middleName", "middle_name", true)}
                        {renderField("lastName", "last_name", true)}
                      </div>
                      <div className="grid gap-4 sm:grid-cols-3">
                        {renderField("email", "email", true, "email")}
                        {renderField("phoneNumber", "phone_number")}
                        <div className="text-sm font-medium">{tr("role")}
                          <p className="mt-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-600 dark:bg-slate-900">{tr("rolePrincipal")}</p>
                        </div>
                      </div>
                      {roleFields()}
                    </>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {renderField("firstName", "first_name", true)}
                      {renderField("middleName", "middle_name", true)}
                      {renderField("lastName", "last_name", true)}
                      {renderField("email", "email", true, "email")}
                      {renderField("phoneNumber", "phone_number")}
                      <p className="self-end pb-2 text-sm text-slate-500 dark:text-slate-400">{tr(ROLE_LABEL_KEYS[dialog.user.role])}</p>
                    </div>
                  )}
                  {formError ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{formError}</p> : null}
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setDialog(null)} className="rounded-lg border border-slate-300 px-4 py-2 dark:border-slate-600">{tr("close")}</button>
                    <button type="submit" disabled={saving} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{saving ? tr("saving") : dialog.kind === "create" ? tr("register") : tr("save")}</button>
                  </div>
                </form>
              </>
            )}
            {dialog.kind === "view" && (
              <>
                <h2 className="text-xl font-bold">{tr("viewAccount")}</h2>
                <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                  {[
                    [tr("name"), dialog.user.full_name],
                    [tr("email"), dialog.user.email],
                    [tr("phoneNumber"), dialog.user.phone_number || "—"],
                    [tr("role"), tr(ROLE_LABEL_KEYS[dialog.user.role])],
                    [tr("status"), dialog.user.is_active ? tr("active") : tr("inactive")],
                    [tr("registered"), new Date(dialog.user.created_at).toLocaleString()],
                    [tr("lastLogin"), dialog.user.last_login ? new Date(dialog.user.last_login).toLocaleString() : "—"],
                    [tr("employeeId"), dialog.user.teacher?.employee_id || dialog.user.administrator?.employee_id || dialog.user.principal?.employee_id || dialog.user.vp_academic?.employee_id || dialog.user.vp_administration?.employee_id || dialog.user.department_head?.employee_id || dialog.user.non_academic_staff?.employee_id || "—"],
                    [tr("studentNumber"), dialog.user.student?.student_number || "—"],
                    [tr("currentClass"), dialog.user.student?.current_class?.class_name || "—"],
                  ].map(([label, value]) => <div key={label}><dt className="text-xs uppercase text-slate-500">{label}</dt><dd className="mt-1 break-words font-medium">{value}</dd></div>)}
                </dl>
                <div className="mt-6 flex justify-end"><button type="button" onClick={() => setDialog(null)} className="rounded-lg bg-teal-700 px-4 py-2 text-white">{tr("close")}</button></div>
              </>
            )}
            {dialog.kind === "delete" && (
              <form onSubmit={(event) => void deleteAccount(event)}>
                <h2 className="text-xl font-bold text-rose-700 dark:text-rose-300">{tr("delete")} · {dialog.user.full_name}</h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{tr("confirmDelete")}</p>
                <label className="mt-4 block text-sm font-medium">{tr("confirmationEmail")}
                  <input required type="email" value={confirmationEmail} onChange={(event) => setConfirmationEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" />
                </label>
                <div className="mt-5 flex justify-end gap-3">
                  <button type="button" onClick={() => setDialog(null)} className="rounded-lg border border-slate-300 px-4 py-2 dark:border-slate-600">{tr("close")}</button>
                  <button type="submit" className="rounded-lg bg-rose-700 px-4 py-2 font-semibold text-white">{tr("delete")}</button>
                </div>
              </form>
            )}
            {dialog.kind === "credentials" && (
              <>
                <h2 className="text-xl font-bold">{tr("temporaryPassword")}</h2>
                <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{tr("importPasswordsNotice")}</p>
                {dialog.emailSent ? (
                  <p role="status" className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">{tr("credentialsSent")}</p>
                ) : (
                  <>
                    <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{dialog.deliveryError || tr("emailDeliveryFailed")}</p>
                    {dialog.userId && <button type="button" onClick={() => {
                      if (dialog.userId) void resendCredentials(dialog.userId, dialog.credentials[0]?.email || "");
                    }} className="mt-2 text-sm text-teal-700 underline dark:text-teal-300">{tr("resendCredentials")}</button>}
                  </>
                )}
                <div className="mt-4 space-y-3">
                  {dialog.credentials.map((credential) => <CredentialRow key={credential.email} credential={credential} tr={tr} onCopy={copyCredential} />)}
                </div>
                <div className="mt-5 flex justify-end"><button type="button" onClick={() => setDialog(null)} className="rounded-lg bg-teal-700 px-4 py-2 text-white">{tr("close")}</button></div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function CredentialRow({
  credential,
  tr,
  onCopy,
}: {
  credential: TemporaryCredential;
  tr: (key: AdminTranslationKey) => string;
  onCopy: (password: string) => Promise<void>;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center">
      <span className="min-w-0 flex-1 break-all">{credential.email}</span>
      <code className="rounded bg-slate-100 px-2 py-1 dark:bg-slate-800">{credential.temporary_password}</code>
      <span className="text-xs text-slate-500">{tr("passwordExpires")}: {new Date(credential.temporary_password_expires_at).toLocaleString()}</span>
      <button type="button" onClick={() => void onCopy(credential.temporary_password)} className="rounded border border-slate-300 px-2 py-1 dark:border-slate-600">{tr("copy")}</button>
    </div>
  );
}
