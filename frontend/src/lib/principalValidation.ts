export const ROLE_ID_CODES: Record<string, string> = {
  PRINCIPAL: "PRI",
  VP_ACADEMIC: "VPA",
  VP_ADMINISTRATION: "VPAD",
  DEPARTMENT_HEAD: "DH",
  TEACHER: "TCH",
  ADMIN: "ADM",
  FINANCIAL_OFFICER: "FIN",
  NON_ACADEMIC_STAFF: "NAS",
  REGISTRAR: "REG",
};

export function getEmployeeIdPreview(role: string): string {
  const year = new Date().getFullYear();
  const code = ROLE_ID_CODES[role] || "STF";
  return `${year}-${code}-XXXX`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed) return true;
  if (/^\+251[0-9]{9}$/.test(trimmed)) return true;
  return /^(\+?\d[\d\s-]{7,17}\d)$/.test(trimmed) && trimmed.length <= 20;
}

export function validateOptionalPassword(password: string): string | null {
  if (!password) return null;
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  if (!/[0-9]/.test(password)) return "Password must include at least one number.";
  if (!/[!@#$%^&*]/.test(password)) return "Password must include at least one special character (!@#$%^&*).";
  return null;
}

export function isDateAfter(start: string, end: string, allowEqual = false): boolean {
  if (!start || !end) return false;
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return false;
  return allowEqual ? e >= s : e > s;
}

export function isTimeAfter(start: string, end: string): boolean {
  if (!start || !end) return false;
  return end > start;
}

export const ALLOWED_GENDERS = ["MALE", "FEMALE"] as const;

export function validateSeniorStaffAge(age: string | number | undefined): string | null {
  if (age === undefined || age === null || String(age).trim() === "") {
    return "Age is required and must be greater than 20.";
  }
  const num = Number(age);
  if (!Number.isInteger(num) || num <= 20 || num > 100) {
    return "Senior staff age must be a whole number greater than 20 (21-100).";
  }
  return null;
}

export function triggerPrincipalNotificationRefresh() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("principal:refresh-notifications"));
  }
}
