import type * as DocumentPicker from 'expo-document-picker';

export type TeacherClass = {
  class_subject_id: number;
  class_id: number;
  school_class?: { class_id?: number; class_name?: string; academic_year?: string };
  subject?: { subject_name?: string };
};

export type Student = {
  student_id: number;
  student_number?: string | null;
  full_name?: string;
  user?: { full_name?: string; email?: string; phone_number?: string; user_id?: number };
};

export type Row = Record<string, any>;
export type Notice = { text: string; tone: 'success' | 'error' | 'info' };
export type TeacherPreferences = {
  email_notifications: boolean;
  assignment_reminders: boolean;
  grade_notifications: boolean;
  attendance_alerts: boolean;
};

export type TeacherSectionInfo = {
  id: string;
  title: string;
  icon: string;
};

export const navigation: TeacherSectionInfo[] = [
  { id: 'dashboard', title: 'Dashboard', icon: '▦' },
  { id: 'classes', title: 'Classes', icon: '▤' },
  { id: 'lesson-plans', title: 'Lesson Plans', icon: '▣' },
  { id: 'attendance', title: 'Attendance', icon: '✓' },
  { id: 'assignments', title: 'Assignments', icon: '▧' },
  { id: 'grades', title: 'Grades', icon: '▥' },
  { id: 'materials', title: 'Materials', icon: '▤' },
  { id: 'conduct', title: 'Conduct', icon: '◇' },
  { id: 'online-classes', title: 'Online Classes', icon: '◉' },
  { id: 'performance', title: 'Performance', icon: '↗' },
  { id: 'reports', title: 'Reports', icon: '▧' },
  { id: 'messages', title: 'Messages', icon: '✉' },
  { id: 'notifications', title: 'Notifications', icon: '♧' },
  { id: 'activity-log', title: 'Activity Log', icon: '◷' },
  { id: 'settings', title: 'Settings', icon: '⚙' },
  { id: 'profile', title: 'Profile', icon: '●' },
];

export const assessmentTypes = [
  { id: 'TEST', label: 'CA Test', max: 20 },
  { id: 'MID', label: 'Midterm', max: 30 },
  { id: 'FINAL', label: 'Final', max: 50 },
  { id: 'ASSIGNMENT', label: 'Assignment', max: 20 },
  { id: 'OTHER', label: 'Other', max: 10 },
];

export const attendanceStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
export const conductGrades = ['A', 'B', 'C', 'D', 'F'] as const;

export function classTitle(item: TeacherClass) {
  const name = item.school_class?.class_name || `Class ${item.class_id}`;
  const subject = item.subject?.subject_name;
  return subject ? `${name} · ${subject}` : name;
}

export function studentName(student: Student) {
  return student.user?.full_name || student.full_name || `Student #${student.student_id}`;
}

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

export function formatDateTime(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Recently';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? displayValue(value) : date.toLocaleString();
}

export function getStudentRoster(value: unknown): Student[] {
  if (Array.isArray(value)) return value as Student[];
  if (value && typeof value === 'object' && 'students' in value) {
    return asArray<Student>((value as { students?: unknown }).students);
  }
  return [];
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

export function isPastDate(value: string) {
  return new Date(value) < new Date();
}

export function computeLetterGrade(score: number, maxScore = 100) {
  if (maxScore <= 0) return 'F';
  const pct = (score / maxScore) * 100;
  if (pct >= 90) return 'A';
  if (pct >= 80) return 'B';
  if (pct >= 70) return 'C';
  if (pct >= 60) return 'D';
  return 'F';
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
