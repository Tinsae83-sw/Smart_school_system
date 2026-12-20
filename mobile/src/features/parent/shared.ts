import type * as DocumentPicker from 'expo-document-picker';

export type Row = Record<string, any>;
export type Notice = { text: string; tone: 'success' | 'error' | 'info' };

export type ParentChild = {
  student_id: number;
  full_name?: string;
  name?: string;
  class_name?: string;
  school_name?: string;
  grade?: string;
  [key: string]: unknown;
};

export type ParentSectionInfo = {
  id: string;
  title: string;
  icon: string;
};

export const navigation: ParentSectionInfo[] = [
  { id: 'dashboard', title: 'Dashboard', icon: '▦' },
  { id: 'grades', title: 'Grades', icon: '▥' },
  { id: 'attendance', title: 'Attendance', icon: '✓' },
  { id: 'assignments', title: 'Assignments', icon: '▧' },
  { id: 'conduct', title: 'Conduct', icon: '◇' },
  { id: 'messages', title: 'Messages', icon: '✉' },
  { id: 'notifications', title: 'Notifications', icon: '♧' },
  { id: 'payments', title: 'Payments', icon: '¤' },
  { id: 'profile', title: 'Profile', icon: '●' },
];

export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

export function formatDate(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? displayValue(value) : date.toLocaleDateString();
}

export function formatDisplayDate(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? displayValue(value)
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDisplayDateTime(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? displayValue(value)
    : date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

export function childName(child: ParentChild | null | undefined) {
  return child?.full_name || child?.name || 'Child';
}

/**
 * Attendance rows of GET /parent/children/:id/attendance. The rows come in an
 * `attendance` list next to the paging details, or as a plain list.
 */
export function attendanceRows(response: unknown): Row[] {
  return asArray<Row>(Array.isArray(response) ? response : (response as Row | null)?.attendance);
}

/** What the teacher wrote next to an attendance record, or '' when nothing useful. */
export function attendanceRemark(record: Row): string {
  const remark = String(record.remarks ?? record.remark ?? '').trim();
  return remark.toLowerCase() === 'none' ? '' : remark;
}

/**
 * Totals over all months of GET /parent/children/:id/attendance/summary.
 * The list of records is limited to the latest days, so it cannot be counted.
 */
export function attendanceTotals(months: Row[]) {
  const sum = (key: string) => months.reduce((total, month) => total + (Number(month[key]) || 0), 0);
  const [total, present] = [sum('total'), sum('present')];
  return {
    present,
    absent: sum('absent'),
    late: sum('late'),
    excused: sum('excused'),
    rate: total > 0 ? Math.round((present / total) * 100) : null,
  };
}

const LANGUAGE_CODES: Record<string, string> = { en: 'English', am: 'Amharic' };

/** Values of the profile form for a profile returned by GET /parent/profile. */
export function profileFormValues(profile: Row): Record<string, string> {
  const language = String(profile.preferred_language || '');
  return {
    profile_first_name: String(profile.first_name || ''),
    profile_middle_name: String(profile.middle_name || ''),
    profile_last_name: String(profile.last_name || ''),
    profile_phone: String(profile.phone_number || ''),
    profile_relationship: String(profile.relationship || ''),
    profile_address: String(profile.address || ''),
    // New accounts are stored with a language code, saved profiles with a name.
    profile_language: LANGUAGE_CODES[language] || language,
  };
}

export function uploadAsset(asset: DocumentPicker.DocumentPickerAsset, fieldName: string) {
  const body = new FormData();
  body.append(fieldName, {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType || 'application/octet-stream',
  } as never);
  return body;
}

const CONDUCT_TONES: Record<string, 'success' | 'primary' | 'warning' | 'danger'> = {
  EXCELLENT: 'success',
  GOOD: 'success',
  SATISFACTORY: 'primary',
  NEEDS_IMPROVEMENT: 'warning',
  POOR: 'danger',
  A: 'success',
  B: 'primary',
  C: 'warning',
  D: 'danger',
  F: 'danger',
};

/** Colour of a conduct grade: one of the five levels, or a letter in older records. */
export function conductTone(grade: unknown) {
  const value = String(grade ?? '').trim().toUpperCase();
  return CONDUCT_TONES[value] ?? CONDUCT_TONES[value.replace(/^([A-F])[+-]$/, '$1')] ?? ('neutral' as const);
}

/** "Term 1 · 2026/2027"; records sent by students carry no term of their own. */
export function periodLabel(term: unknown, academicYear: unknown) {
  const parts = [term === 'CURRENT' ? '' : term, academicYear].map((part) => String(part ?? '').trim());
  return parts.filter(Boolean).join(' · ') || '—';
}

/** Letter for a percentage, on the same scale the server uses. */
export function letterGrade(percent: number | null): string {
  if (percent === null) return '—';
  if (percent >= 90) return 'A';
  if (percent >= 80) return 'B';
  if (percent >= 70) return 'C';
  if (percent >= 60) return 'D';
  return 'F';
}

/**
 * Percentage of a graded item, or null when it is not graded yet. Scores have
 * different maximums (45 out of 50), so they are never compared directly.
 */
export function percentOf(item: Row): number | null {
  if (item.percent !== null && item.percent !== undefined) return Number(item.percent);
  if (item.score === null || item.score === undefined || !(Number(item.max_score) > 0)) return null;
  return Math.round((Number(item.score) / Number(item.max_score)) * 100);
}

export function letterGradeTone(grade: unknown): 'success' | 'primary' | 'warning' | 'danger' | 'neutral' {
  const value = String(grade || '').trim().toUpperCase();
  if (['A+', 'A', 'A-'].includes(value)) return 'success';
  if (['B+', 'B', 'B-'].includes(value)) return 'primary';
  if (['C+', 'C', 'C-', 'D+', 'D'].includes(value)) return 'warning';
  if (['F'].includes(value)) return 'danger';
  return 'neutral';
}
