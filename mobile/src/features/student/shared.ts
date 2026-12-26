import type * as DocumentPicker from 'expo-document-picker';

export type Row = Record<string, any>;
export type Notice = { text: string; tone: 'success' | 'error' | 'info' };

export type StudentSectionInfo = {
  id: string;
  title: string;
  icon: string;
};

export const navigation: StudentSectionInfo[] = [
  { id: 'dashboard', title: 'Dashboard', icon: '▦' },
  { id: 'assignments', title: 'Assignments', icon: '▧' },
  { id: 'grades', title: 'Grades & Transcript', icon: '▥' },
  { id: 'exams', title: 'Exams', icon: '▣' },
  { id: 'attendance', title: 'Attendance', icon: '✓' },
  { id: 'lesson-plans', title: 'Lesson Plans', icon: '▤' },
  { id: 'evaluations', title: 'Evaluations', icon: '◇' },
  { id: 'conduct', title: 'Conduct', icon: '◉' },
  { id: 'messages', title: 'Messages', icon: '✉' },
  { id: 'notifications', title: 'Notifications', icon: '♧' },
  { id: 'notes', title: 'Notes & Books', icon: '▨' },
  { id: 'profile', title: 'Profile', icon: '●' },
  { id: 'id-card', title: 'My ID Card', icon: '▢' },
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

export function chatListTime(value: unknown) {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function letterGradeTone(grade: unknown): 'success' | 'primary' | 'warning' | 'danger' | 'neutral' {
  const value = String(grade || '').trim().toUpperCase();
  if (['A+', 'A', 'A-'].includes(value)) return 'success';
  if (['B+', 'B', 'B-'].includes(value)) return 'primary';
  if (['C+', 'C', 'C-', 'D+', 'D'].includes(value)) return 'warning';
  if (['F'].includes(value)) return 'danger';
  return 'neutral';
}

export function scorePercent(score: unknown, max: unknown): number | null {
  const s = Number(score);
  const m = Number(max);
  if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((s / m) * 100)));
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
