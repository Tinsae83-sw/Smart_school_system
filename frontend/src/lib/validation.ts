/**
 * Shared client-side validation utilities for Smart School Connect.
 *
 * Validators are factory functions returning a Validator:
 *   (value, allValues) => errorMessage | null
 *
 * Usage:
 *   const rules: ValidationRules = {
 *     email: [v.required('Email'), v.email()],
 *     password: [v.required('Password'), v.password()],
 *     confirm: [v.required('Confirm password'), v.matches('password', 'Passwords do not match')],
 *   };
 *   const { isValid, errors } = validateForm(values, rules);
 */

export type FormValues = Record<string, unknown>;
export type Validator = (value: unknown, values: FormValues) => string | null;
export type ValidationRules = Record<string, Validator[]>;
export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export function isEmpty(value: unknown): boolean {
  return value === undefined || value === null ||
    (typeof value === 'string' && value.trim() === '');
}

export function toTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value);
}

/** Ethiopian-aware phone normalization -> +251XXXXXXXXX, or null. */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+')) {
    if (!/^\+\d{8,15}$/.test(digits)) return null;
    if (!digits.startsWith('+251')) return digits;
    digits = digits.slice(4);
  } else if (digits.startsWith('00')) {
    if (!digits.startsWith('00251')) return null;
    digits = digits.slice(5);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  } else if (digits.startsWith('251')) {
    digits = digits.slice(3);
  }
  if (!/^[79]\d{8}$/.test(digits)) return null;
  return `+251${digits}`;
}

export const ETHIOPIAN_PHONE_PATTERN = /^\+251[79][0-9]{8}$/;
export const PERSON_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s'\u2010-\u2015-]*$/u;
export const MAX_NAME_PART_LENGTH = 50;

export function normalizeNamePart(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
}

export function isValidNamePart(raw: unknown): boolean {
  const value = normalizeNamePart(raw);
  return value.length > 0 && value.length <= MAX_NAME_PART_LENGTH && PERSON_NAME_PATTERN.test(value);
}

export function buildFullName(parts: { first_name?: unknown; middle_name?: unknown; last_name?: unknown }): string {
  return [parts.first_name, parts.middle_name, parts.last_name].map(normalizeNamePart).filter(Boolean).join(' ');
}

export function registrationDobMax(registrationDate = new Date(), minimumAge = 14): string {
  const date = new Date(registrationDate);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(date.getFullYear() - minimumAge);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isAtLeastAgeOnDate(birthDate: string, registrationDate: Date, minimumAge: number): boolean {
  const birth = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return false;
  const cutoff = new Date(registrationDate);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setFullYear(cutoff.getFullYear() - minimumAge);
  return birth.getTime() <= cutoff.getTime();
}

export function isValidEthiopianPhone(raw: unknown): raw is string {
  return typeof raw === 'string' && ETHIOPIAN_PHONE_PATTERN.test(raw);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

const NAME_PATTERN = PERSON_NAME_PATTERN;
const SPECIAL_CHARS = /[!@#$%^&*]/;

export const v = {
  required(label = 'This field'): Validator {
    return (value) => (isEmpty(value) ? `${label} is required.` : null);
  },

  minLength(min: number, label = 'This field'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      return s.length > 0 && s.length < min ? `${label} must be at least ${min} characters.` : null;
    };
  },

  maxLength(max: number, label = 'This field'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      return s.length > max ? `${label} must be at most ${max} characters.` : null;
    };
  },

  email(label = 'Email'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      return isValidEmail(s) ? null : `${label} must be a valid email address.`;
    };
  },

  phone(label = 'Phone number'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      const normalized = normalizePhone(s);
      const intl = /^\+\d{8,15}$/.test(s);
      return normalized || intl ? null : `${label} must be a valid phone number (e.g. +251912345678 or 0912345678).`;
    };
  },

  /** Matches backend password policy: 8+ chars, upper, lower, digit, special. */
  password(label = 'Password'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      const errors: string[] = [];
      if (s.length < 8) errors.push('at least 8 characters');
      if (!/[A-Z]/.test(s)) errors.push('an uppercase letter');
      if (!/[a-z]/.test(s)) errors.push('a lowercase letter');
      if (!/[0-9]/.test(s)) errors.push('a number');
      if (!SPECIAL_CHARS.test(s)) errors.push('a special character (!@#$%^&*)');
      return errors.length ? `${label} must contain ${errors.join(', ')}.` : null;
    };
  },

  /** For current-password fields where complexity rules should not apply. */
  currentPassword(label = 'Current password'): Validator {
    return (value) => (isEmpty(value) ? `${label} is required.` : null);
  },

  matches(field: string, message = 'Values do not match.'): Validator {
    return (value, values) => {
      if (isEmpty(value)) return null;
      return toTrimmedString(value) === toTrimmedString(values[field]) ? null : message;
    };
  },

  name(label = 'Name'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      return NAME_PATTERN.test(s) ? null : `${label} may only contain letters, spaces, and basic punctuation.`;
    };
  },

  noDigits(label = 'This field'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      return /\d/.test(s) ? `${label} must not contain numbers.` : null;
    };
  },

  number(opts: { label?: string; min?: number; max?: number; integer?: boolean; required?: boolean } = {}): Validator {
    const { label = 'This field', min, max, integer = false, required = false } = opts;
    return (value) => {
      if (isEmpty(value)) return required ? `${label} is required.` : null;
      const num = typeof value === 'number' ? value : Number(toTrimmedString(value));
      if (Number.isNaN(num)) return `${label} must be a valid number.`;
      if (integer && !Number.isInteger(num)) return `${label} must be a whole number.`;
      if (min !== undefined && num < min) return `${label} must be at least ${min}.`;
      if (max !== undefined && num > max) return `${label} must be at most ${max}.`;
      return null;
    };
  },

  positive(label = 'This field'): Validator {
    return (value) => {
      if (isEmpty(value)) return null;
      const num = Number(toTrimmedString(value));
      if (Number.isNaN(num)) return `${label} must be a valid number.`;
      return num <= 0 ? `${label} must be greater than zero.` : null;
    };
  },

  nonNegative(label = 'This field'): Validator {
    return (value) => {
      if (isEmpty(value)) return null;
      const num = Number(toTrimmedString(value));
      if (Number.isNaN(num)) return `${label} must be a valid number.`;
      return num < 0 ? `${label} cannot be negative.` : null;
    };
  },

  date(label = 'Date'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      return Number.isNaN(new Date(s).getTime()) ? `${label} must be a valid date.` : null;
    };
  },

  dateAfter(field: string, label = 'End date', message?: string): Validator {
    return (value, values) => {
      const s = toTrimmedString(value);
      const other = toTrimmedString(values[field]);
      if (!s || !other) return null;
      const a = new Date(s).getTime();
      const b = new Date(other).getTime();
      if (Number.isNaN(a) || Number.isNaN(b)) return null;
      return a < b ? (message || `${label} cannot be before ${field}.`) : null;
    };
  },

  enum(values: readonly string[], label = 'This field'): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      return values.includes(s) ? null : `${label} has an invalid selection.`;
    };
  },

  oneOf(values: readonly (string | number)[], label = 'This field'): Validator {
    return (value) => {
      if (isEmpty(value)) return null;
      return values.includes(value as string | number) ? null : `${label} has an invalid selection.`;
    };
  },

  pattern(regex: RegExp, message: string): Validator {
    return (value) => {
      const s = toTrimmedString(value);
      if (!s) return null;
      return regex.test(s) ? null : message;
    };
  },

  studentNumber(label = 'Student number'): Validator {
    return (value) => {
      const s = toTrimmedString(value).toUpperCase();
      if (!s) return null;
      return /^STU-\d{4}-\d{4}$/.test(s) ? null : `${label} must match the format STU-YYYY-XXXX.`;
    };
  },
};

export function validateForm<T extends FormValues>(
  values: T,
  rules: ValidationRules
): ValidationResult {
  const errors: Record<string, string> = {};
  for (const [field, validators] of Object.entries(rules)) {
    for (const validate of validators) {
      const message = validate(values[field], values);
      if (message) {
        errors[field] = message;
        break; // first error per field wins
      }
    }
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

/** Run a single validator list against one value (for blur validation). */
export function validateField(
  value: unknown,
  validators: Validator[],
  values: FormValues = {}
): string | null {
  for (const validate of validators) {
    const message = validate(value, values);
    if (message) return message;
  }
  return null;
}
