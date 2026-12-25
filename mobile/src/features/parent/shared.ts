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
  { id: 'conferences', title: 'Conferences', icon: '▤' },
  { id: 'support', title: 'Support', icon: '?' },
  { id: 'profile', title: 'Profile', icon: '●' },
  { id: 'child-association', title: 'Link Child', icon: '+' },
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

export function uploadAsset(asset: DocumentPicker.DocumentPickerAsset, fieldName: string) {
  const body = new FormData();
  body.append(fieldName, {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType || 'application/octet-stream',
  } as never);
  return body;
}

export function letterGradeTone(grade: unknown): 'success' | 'primary' | 'warning' | 'danger' | 'neutral' {
  const value = String(grade || '').trim().toUpperCase();
  if (['A+', 'A', 'A-'].includes(value)) return 'success';
  if (['B+', 'B', 'B-'].includes(value)) return 'primary';
  if (['C+', 'C', 'C-', 'D+', 'D'].includes(value)) return 'warning';
  if (['F'].includes(value)) return 'danger';
  return 'neutral';
}
