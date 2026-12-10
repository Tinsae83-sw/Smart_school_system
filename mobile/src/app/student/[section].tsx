import { useCallback, useEffect, useMemo, useState, type PropsWithChildren, type ReactNode } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStudentAuth } from '@/contexts/student-auth';
import { API_BASE, jsonBody, StudentApiError, studentApi } from '@/lib/student-api';
import { useStudentTheme } from '@/components/student/theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chips,
  Divider,
  EmptyState,
  Field,
  Icon,
  ListRow,
  ProgressBar,
  SectionHeader,
  Skeleton,
  SkeletonCard,
  StatCard,
  StatusBadge,
  type IconName,
} from '@/components/student/ui';

type Row = Record<string, any>;
type Notice = { text: string; tone: 'success' | 'error' | 'info' };

type NavItem = { id: string; title: string; icon: IconName; group: string };

const navigation: NavItem[] = [
  { id: 'dashboard', title: 'Dashboard', icon: { ios: 'square.grid.2x2', android: 'dashboard' }, group: 'Overview' },
  { id: 'assignments', title: 'Assignments', icon: { ios: 'doc.text', android: 'assignment' }, group: 'Academics' },
  { id: 'grades', title: 'Grades & Transcript', icon: { ios: 'rosette', android: 'grading' }, group: 'Academics' },
  { id: 'exams', title: 'Exams', icon: { ios: 'calendar', android: 'event_note' }, group: 'Academics' },
  { id: 'lesson-plans', title: 'Lesson Plans', icon: { ios: 'book.closed', android: 'menu_book' }, group: 'Academics' },
  { id: 'attendance', title: 'Attendance', icon: { ios: 'checkmark.circle.fill', android: 'fact_check' }, group: 'Progress' },
  { id: 'conduct', title: 'Conduct', icon: { ios: 'hand.raised', android: 'gpp_good' }, group: 'Progress' },
  { id: 'messages', title: 'Messages', icon: { ios: 'message', android: 'chat' }, group: 'Communication' },
  { id: 'notifications', title: 'Notifications', icon: { ios: 'bell', android: 'notifications' }, group: 'Communication' },
  { id: 'notes', title: 'Notes & Books', icon: { ios: 'note.text', android: 'sticky_note_2' }, group: 'Tools' },
  { id: 'profile', title: 'Profile', icon: { ios: 'person.crop.circle', android: 'person' }, group: 'Account' },
];

const navGroups = ['Overview', 'Academics', 'Progress', 'Communication', 'Tools', 'Account'];

const noteTabs = ['notes', 'materials', 'books', 'history'] as const;

const icons = {
  clock: { ios: 'clock', android: 'schedule' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  alert: { ios: 'exclamationmark.triangle', android: 'warning' },
  check: { ios: 'checkmark', android: 'check_circle' },
  paperclip: { ios: 'paperclip', android: 'attach_file' },
  send: { ios: 'paperplane.fill', android: 'send' },
  back: { ios: 'chevron.left', android: 'chevron_left' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  close: { ios: 'xmark', android: 'close' },
  menu: { ios: 'line.3.horizontal', android: 'menu' },
  sun: { ios: 'sun.max', android: 'light_mode' },
  moon: { ios: 'moon', android: 'dark_mode' },
  bell: { ios: 'bell', android: 'notifications' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout' },
  star: { ios: 'star.fill', android: 'star' },
  gradCap: { ios: 'graduationcap', android: 'school' },
  chart: { ios: 'chart.bar', android: 'analytics' },
  users: { ios: 'person.2', android: 'groups' },
  lock: { ios: 'lock', android: 'lock' },
  inbox: { ios: 'tray', android: 'inbox' },
  book: { ios: 'book', android: 'menu_book' },
  note: { ios: 'note.text', android: 'sticky_note_2' },
  folder: { ios: 'folder', android: 'folder' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome' },
  trophy: { ios: 'trophy', android: 'emoji_events' },
  trendUp: { ios: 'arrow.up.right', android: 'trending_up' },
  percent: { ios: 'percent', android: 'percent' },
  pin: { ios: 'mappin', android: 'location_on' },
  file: { ios: 'doc', android: 'description' },
  user: { ios: 'person', android: 'person' },
} satisfies Record<string, IconName>;

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function formatDateTime(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Recently';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? displayValue(value) : date.toLocaleString();
}

function formatDate(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? displayValue(value) : date.toLocaleDateString();
}

function chatListTime(value: unknown) {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function letterGradeTone(grade: unknown): 'success' | 'primary' | 'warning' | 'danger' | 'neutral' {
  const value = String(grade || '').trim().toUpperCase();
  if (['A+', 'A', 'A-'].includes(value)) return 'success';
  if (['B+', 'B', 'B-'].includes(value)) return 'primary';
  if (['C+', 'C', 'C-', 'D+', 'D'].includes(value)) return 'warning';
  if (['F'].includes(value)) return 'danger';
  return 'neutral';
}

function scorePercent(score: unknown, max: unknown): number | null {
  const s = Number(score);
  const m = Number(max);
  if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((s / m) * 100)));
}

function NoticeBanner({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  const { colors } = useStudentTheme();
  const palette =
    notice.tone === 'error'
      ? { bg: colors.dangerSoft, border: colors.dangerBorder, fg: colors.danger }
      : notice.tone === 'success'
        ? { bg: colors.successSoft, border: colors.successBorder, fg: colors.success }
        : { bg: colors.infoSoft, border: colors.infoBorder, fg: colors.info };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: palette.border,
        backgroundColor: palette.bg,
        padding: 13,
        marginBottom: 14,
      }}>
      <Icon
        ios={notice.tone === 'error' ? 'exclamationmark.circle' : notice.tone === 'success' ? 'checkmark.circle' : 'info.circle'}
        android={notice.tone === 'error' ? 'error' : notice.tone === 'success' ? 'check_circle' : 'info'}
        size={18}
        color={palette.fg}
      />
      <Text style={{ flex: 1, color: colors.text, fontSize: 12.5, lineHeight: 18 }}>{notice.text}</Text>
      <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="Dismiss notification">
        <Icon {...icons.close} size={15} color={colors.muted} />
      </Pressable>
    </View>
  );
}

function HeroStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: '22%',
        alignItems: 'center',
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
        paddingVertical: 10,
        paddingHorizontal: 4,
      }}>
      <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} numberOfLines={1}>
        {value ?? '—'}
      </Text>
      <Text style={{ color: 'rgba(255,255,255,0.72)', fontSize: 10, fontWeight: '600', marginTop: 2 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function ScoreBox({ score, grade, max }: { score: unknown; grade?: unknown; max?: unknown }) {
  const { colors } = useStudentTheme();
  return (
    <View
      style={{
        minWidth: 58,
        borderRadius: 14,
        backgroundColor: colors.primarySoft,
        borderWidth: 1,
        borderColor: colors.primaryBorder,
        paddingVertical: 8,
        paddingHorizontal: 10,
        alignItems: 'center',
      }}>
      <Text style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 17, fontWeight: '800' }}>
        {displayValue(score)}
        {max !== undefined && max !== null && max !== '' ? <Text style={{ fontSize: 11, fontWeight: '600' }}>/{displayValue(max)}</Text> : null}
      </Text>
      <Text style={{ color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, fontSize: 10.5, fontWeight: '700', marginTop: 1 }}>
        {displayValue(grade ?? '—')}
      </Text>
    </View>
  );
}

function ListCard({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const { colors } = useStudentTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surfaceAlt,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 14,
          marginBottom: 10,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export default function StudentSectionScreen() {
  const router = useRouter();
  const { section: rawSection } = useLocalSearchParams<{ section: string }>();
  const section = Array.isArray(rawSection) ? rawSection[0] : rawSection || 'dashboard';
  const { token, loading: authLoading, signOut } = useStudentAuth();
  const { colors, mode, toggleTheme } = useStudentTheme();
  const styles = useMemo(
    () => ({
      ...baseStyles,
      itemTitle: [baseStyles.itemTitle, { color: colors.text }],
      itemMeta: [baseStyles.itemMeta, { color: colors.muted }],
      bodyText: [baseStyles.bodyText, { color: colors.mode === 'dark' ? colors.muted : '#3E4C66' }],
      linkText: [baseStyles.linkText, { color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep }],
      fileChipText: [baseStyles.fileChipText, { color: colors.text }],
      contactRow: [baseStyles.contactRow, { borderTopColor: colors.border }],
      transcriptName: [baseStyles.transcriptName, { color: colors.text }],
    }),
    [colors],
  );

  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadId, setReloadId] = useState(0);
  const [profile, setProfile] = useState<Row | null>(null);
  const [data, setData] = useState<Row | null>(null);
  const [records, setRecords] = useState<Row[]>([]);
  const [secondary, setSecondary] = useState<Row | null>(null);
  const [notifications, setNotifications] = useState<Row[]>([]);
  const [contacts, setContacts] = useState<Row[]>([]);
  const [messages, setMessages] = useState<Row[]>([]);
  const [selectedContact, setSelectedContact] = useState<Row | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageFile, setMessageFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [assignmentFile, setAssignmentFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [assignmentFileId, setAssignmentFileId] = useState<number | null>(null);
  const [expandedAssignmentId, setExpandedAssignmentId] = useState<number | null>(null);
  const [attendanceView, setAttendanceView] = useState<'daily' | 'summary'>('daily');
  const [planFilter, setPlanFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [gradeTab, setGradeTab] = useState<'grades' | 'marks' | 'transcript'>('grades');
  const [noteTab, setNoteTab] = useState<(typeof noteTabs)[number]>('notes');
  const [noteForm, setNoteForm] = useState({ title: '', content: '', subject: '', tags: '' });
  const [profileForm, setProfileForm] = useState({ full_name: '', phone_number: '' });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const sectionInfo = navigation.find((item) => item.id === section) || navigation[0];
  const notify = (text: string, tone: Notice['tone'] = 'info') => setNotice({ text, tone });
  const setNoteField = (key: keyof typeof noteForm, value: string) => setNoteForm((current) => ({ ...current, [key]: value }));
  const setProfileField = (key: keyof typeof profileForm, value: string) => setProfileForm((current) => ({ ...current, [key]: value }));
  const setPasswordField = (key: keyof typeof passwordForm, value: string) => setPasswordForm((current) => ({ ...current, [key]: value }));

  const handleError = useCallback(
    async (error: unknown) => {
      if (error instanceof StudentApiError && error.status === 401) {
        await signOut();
        router.replace('/login');
        return;
      }
      notify(error instanceof Error ? error.message : 'Something went wrong.', 'error');
    },
    [router, signOut],
  );

  const refresh = () => {
    setRefreshing(true);
    setReloadId((value) => value + 1);
  };

  const navigate = (id: string) => {
    setMenuOpen(false);
    router.push({ pathname: '/student/[section]', params: { section: id } });
  };

  useEffect(() => {
    if (!authLoading && !token) router.replace('/login');
  }, [authLoading, token, router]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const loadProfile = async () => {
      const profileData = await studentApi<Row>('/student/profile', token);
      if (!active) return;
      setProfile(profileData);
      setProfileForm({
        full_name: String(profileData?.full_name || ''),
        phone_number: String(profileData?.phone_number || ''),
      });
    };
    loadProfile().catch((error: unknown) => {
      if (active) void handleError(error);
    });
    return () => {
      active = false;
    };
  }, [token, handleError]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setNotice(null);
      try {
        if (section === 'dashboard') {
          const [dashboardData, announcementData, notificationData] = await Promise.all([
            studentApi<Row>('/student/dashboard', token),
            studentApi<Row[]>('/student/announcements', token),
            studentApi<Row[]>('/student/notifications', token),
          ]);
          if (!active) return;
          setData(dashboardData);
          setSecondary({ announcements: asArray<Row>(announcementData) });
          setNotifications(asArray<Row>(notificationData));
        } else if (section === 'assignments') {
          const assignmentData = await studentApi<Row[]>('/student/assignments', token);
          if (!active) return;
          setRecords(asArray<Row>(assignmentData));
        } else if (section === 'grades') {
          const [gradesData, performanceData, transcriptData] = await Promise.all([
            studentApi<Row>('/student/grades', token),
            studentApi<Row>('/student/performance', token),
            studentApi<Row>('/student/transcript', token),
          ]);
          if (!active) return;
          setData(gradesData);
          setSecondary({ performance: performanceData, transcript: transcriptData });
        } else if (section === 'exams') {
          const [scheduleData, resultsData] = await Promise.all([
            studentApi<Row[]>('/student/exams/schedule', token),
            studentApi<Row[]>('/student/exams/results', token),
          ]);
          if (!active) return;
          setData({ schedule: asArray<Row>(scheduleData), results: asArray<Row>(resultsData) });
        } else if (section === 'attendance') {
          const [attendanceData, summaryData] = await Promise.all([
            studentApi<Row[]>('/student/attendance', token),
            studentApi<Row[]>('/student/attendance/summary', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(attendanceData));
          setSecondary({ summary: asArray<Row>(summaryData) });
        } else if (section === 'lesson-plans') {
          const planData = await studentApi<Row[]>('/student/lesson-plans', token);
          if (!active) return;
          setRecords(asArray<Row>(planData));
        } else if (section === 'conduct') {
          const [conductData, historyData, peerData] = await Promise.all([
            studentApi<Row[]>('/student/conduct', token),
            studentApi<Row[]>('/student/conduct/history', token),
            studentApi<Row[]>('/student/peer-evaluations', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(conductData));
          setSecondary({ history: asArray<Row>(historyData), peer_evaluations: asArray<Row>(peerData) });
        } else if (section === 'messages') {
          const [contactData, messageData] = await Promise.all([
            studentApi<Row>('/student/contacts', token),
            studentApi<Row[]>('/student/messages', token),
          ]);
          if (!active) return;
          const contactList = [
            ...asArray<Row>(contactData?.teachers),
            ...asArray<Row>(contactData?.parents),
            ...asArray<Row>(contactData?.students),
          ];
          setContacts(contactList.length ? contactList : asArray<Row>(contactData));
          setMessages(asArray<Row>(messageData).sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))));
        } else if (section === 'notifications') {
          const notificationData = await studentApi<Row[]>('/student/notifications', token);
          if (!active) return;
          setNotifications(asArray<Row>(notificationData));
        } else if (section === 'notes') {
          const [noteData, materialData, bookData, accessData] = await Promise.all([
            studentApi<Row[]>('/student/notes', token),
            studentApi<Row[]>('/student/materials', token),
            studentApi<Row[]>('/student/books', token),
            studentApi<Row[]>('/student/books/access-log', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(noteData));
          setSecondary({
            materials: asArray<Row>(materialData),
            books: asArray<Row>(bookData),
            access_log: asArray<Row>(accessData),
          });
        } else if (section === 'profile') {
          setData(null);
        }
      } catch (error) {
        if (active) await handleError(error);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [token, section, reloadId, handleError]);

  const saveAction = async (action: () => Promise<void>, successText: string) => {
    setSaving(true);
    setNotice(null);
    try {
      await action();
      notify(successText, 'success');
      setReloadId((value) => value + 1);
    } catch (error) {
      await handleError(error);
    } finally {
      setSaving(false);
    }
  };

  const signOutStudent = async () => {
    try {
      if (token) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        });
      }
    } catch {
      // Local sign-out still proceeds when the logout request is unavailable.
    }
    await signOut();
    router.replace('/login');
  };

  const selectDocument = async (forMessage = false, forAssignment = false) => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (forMessage) setMessageFile(asset);
      if (forAssignment) {
        setAssignmentFile(asset);
        setAssignmentFileId(expandedAssignmentId);
      }
    } catch (error) {
      await handleError(error);
    }
  };

  const uploadMessageFile = async (asset: DocumentPicker.DocumentPickerAsset) => {
    const body = new FormData();
    body.append('attachment', {
      uri: asset.uri,
      name: asset.name,
      type: asset.mimeType || 'application/octet-stream',
    } as unknown as Blob);
    const uploaded = await studentApi<{ url: string }>('/student/messages/upload-attachment', token!, {
      method: 'POST',
      body,
    });
    return uploaded.url;
  };

  const submitAssignmentFile = async (assignmentId: number, asset: DocumentPicker.DocumentPickerAsset) => {
    const body = new FormData();
    body.append('file', {
      uri: asset.uri,
      name: asset.name,
      type: asset.mimeType || 'application/octet-stream',
    } as unknown as Blob);
    body.append('file_name', asset.name);
    body.append('file_size', String(asset.size || 0));
    body.append('file_type', asset.mimeType || 'application/octet-stream');
    await studentApi(`/student/assignments/${assignmentId}/submit`, token!, { method: 'POST', body });
  };

  const filteredAssignments = records.filter((assignment) => {
    if (assignmentFilter === 'all') return true;
    const status = String(assignment.status || assignment.submission?.status || '').toUpperCase();
    return status === assignmentFilter.toUpperCase();
  });
  const attendanceRecords = asArray<Row>(records);
  const presentDays = attendanceRecords.filter((item) => String(item.status).toUpperCase() === 'PRESENT').length;
  const absentDays = attendanceRecords.filter((item) => String(item.status).toUpperCase() === 'ABSENT').length;
  const lateDays = attendanceRecords.filter((item) => String(item.status).toUpperCase() === 'LATE').length;
  const attendanceRate = attendanceRecords.length ? Math.round((presentDays / attendanceRecords.length) * 100) : 0;
  const upcomingAssignments = asArray<Row>(data?.upcoming_assignments);
  const recentGrades = asArray<Row>(data?.recent_grades);
  const dashboardAttendance = data?.attendance_summary || {};
  const announcements = asArray<Row>(secondary?.announcements);
  const unreadNotifications = notifications.filter((item) => !item.read);
  const filteredNotifications = notifications;
  const contactMessages = selectedContact
    ? messages.filter((message) => Number(message.sender_id) === Number(selectedContact.user_id) || Number(message.receiver_id) === Number(selectedContact.user_id))
    : [];
  const gradeSubmissions = asArray<Row>(data?.submissions);
  const studentMarks = asArray<Row>(data?.studentMarks);
  const transcript = secondary?.transcript || {};
  const transcriptSubjects = asArray<Row>(transcript.subjects);
  const examSchedule = asArray<Row>(data?.schedule);
  const examResults = asArray<Row>(data?.results);
  const conductHistory = asArray<Row>(secondary?.history);
  const peerEvaluations = asArray<Row>(secondary?.peer_evaluations);
  const materials = asArray<Row>(secondary?.materials);
  const books = asArray<Row>(secondary?.books);
  const accessLog = asArray<Row>(secondary?.access_log);
  const noteTags = (tags: unknown) => asArray<string>(tags).join(', ');

  const assignmentStatus = (assignment: Row) =>
    String(assignment.status || assignment.submission?.status || 'OPEN').toUpperCase();
  const assignmentCounts = {
    all: records.length,
    open: records.filter((a) => ['OPEN', 'PENDING'].includes(assignmentStatus(a))).length,
    submitted: records.filter((a) => ['SUBMITTED'].includes(assignmentStatus(a))).length,
    graded: records.filter((a) => ['GRADED', 'COMPLETED'].includes(assignmentStatus(a))).length,
  };
  const subjectLabel = (assignment: Row) =>
    displayValue(assignment.subject || assignment.class_subject?.subject?.subject_name || 'General');
  const subjectTone = (label: string): 'primary' | 'info' | 'success' | 'warning' | 'gold' | 'neutral' => {
    const tones: ('primary' | 'info' | 'success' | 'warning' | 'gold' | 'neutral')[] = ['primary', 'info', 'success', 'warning', 'gold', 'neutral'];
    let hash = 0;
    for (const ch of label) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return tones[hash % tones.length];
  };
  const dueInfo = (due: unknown): { label: string; tone: 'danger' | 'warning' | 'primary' | 'neutral'; urgent: boolean } | null => {
    if (!due) return null;
    const date = new Date(String(due));
    if (Number.isNaN(date.getTime())) return null;
    const diff = Math.ceil((date.getTime() - new Date().getTime()) / 86400000);
    if (diff < 0) return { label: `Overdue by ${Math.abs(diff)} day${Math.abs(diff) === 1 ? '' : 's'}`, tone: 'danger', urgent: true };
    if (diff === 0) return { label: 'Due today', tone: 'danger', urgent: true };
    if (diff === 1) return { label: 'Due tomorrow', tone: 'warning', urgent: true };
    if (diff <= 3) return { label: `Due in ${diff} days`, tone: 'warning', urgent: true };
    return { label: `Due ${formatDate(due)}`, tone: 'primary', urgent: false };
  };

  const studentName = String(profile?.full_name || 'Student');
  const firstName = studentName.split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  const renderDashboard = () => (
    <>
      <LinearGradient
        colors={colors.heroGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}>
        <View style={styles.heroOrbTop} />
        <View style={styles.heroOrbBottom} />
        <View style={styles.heroContent}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.heroEyebrow}>
                <View style={styles.heroEyebrowDot} />
                <Text style={styles.heroEyebrowText}>{todayLabel}</Text>
              </View>
              <Text style={styles.heroTitle}>
                {greeting}, {firstName}!
              </Text>
              <Text style={styles.heroSubtitle}>
                {profile?.class ? `${displayValue(profile.class)} · ` : ''}Here is your academic snapshot for today.
              </Text>
            </View>
            <View style={styles.heroBadgeWrap}>
              <Image
                source={require('../../../assets/images/school-group-1.png')}
                contentFit="cover"
                style={styles.heroIllustration}
                accessibilityLabel="Students illustration"
              />
              <View style={styles.heroAvatarRing}>
                <Avatar name={studentName} size={46} />
              </View>
            </View>
          </View>
          <View style={styles.heroStatsRow}>
            <HeroStat label="Deadlines" value={upcomingAssignments.length} />
            <HeroStat label="Graded" value={recentGrades.filter((grade) => grade.score != null).length} />
            <HeroStat label="Attendance" value={`${dashboardAttendance.percentage ?? attendanceRate}%`} />
            <HeroStat label="Alerts" value={unreadNotifications.length} />
          </View>
          <View style={styles.heroActions}>
            <Pressable
              onPress={() => navigate('assignments')}
              style={({ pressed }) => [styles.heroButtonPrimary, pressed && { opacity: 0.85 }]}>
              <Icon ios="doc.text" android="assignment" size={15} color="#FFFFFF" />
              <Text style={styles.heroButtonPrimaryText}>Assignments</Text>
            </Pressable>
            <Pressable
              onPress={() => navigate('grades')}
              style={({ pressed }) => [styles.heroButtonGhost, pressed && { opacity: 0.8 }]}>
              <Icon ios="chart.bar" android="analytics" size={15} color="#FFFFFF" />
              <Text style={styles.heroButtonGhostText}>My Grades</Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.quickGrid}>
        <QuickTile icon={icons.folder} tint="primary" label="Assignments" subtitle="Deadlines & submissions" onPress={() => navigate('assignments')} />
        <QuickTile icon={icons.chart} tint="gold" label="Grades" subtitle="Scores & transcript" onPress={() => navigate('grades')} />
        <QuickTile icon={{ ios: 'bubble.left.and.bubble.right', android: 'forum' }} tint="success" label="Messages" subtitle="Teachers & staff" onPress={() => navigate('messages')} />
        <QuickTile icon={icons.note} tint="info" label="Notes" subtitle="Notes, books & files" onPress={() => navigate('notes')} />
      </View>

      <Card>
        <SectionHeader title="Upcoming Deadlines" subtitle="Assignments due soon" />
        {upcomingAssignments.length ? (
          upcomingAssignments.slice(0, 5).map((assignment, index) => (
            <ListCard key={assignment.assignment_id || index}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.itemTitle}>{displayValue(assignment.title)}</Text>
                  <Text style={styles.itemMeta}>{subjectLabel(assignment)}</Text>
                </View>
                {(() => {
                  const due = dueInfo(assignment.due_date);
                  const dueColor = due?.tone === 'danger' ? colors.danger : due?.tone === 'warning' ? colors.warning : colors.muted;
                  return (
                    <View style={[styles.duePill, { backgroundColor: `${dueColor}14` }]}>
                      <Icon {...icons.clock} size={11} color={dueColor} />
                      <Text style={[styles.dueText, { color: dueColor }]}>{due?.label ?? formatDate(assignment.due_date)}</Text>
                    </View>
                  );
                })()}
              </View>
              {assignment.max_score ? <Text style={styles.itemMeta}>{displayValue(assignment.max_score)} points</Text> : null}
            </ListCard>
          ))
        ) : (
          <EmptyState icon={icons.inbox} title="All caught up" message="No upcoming deadlines right now." />
        )}
      </Card>

      <Card>
        <SectionHeader title="Recent Grades" subtitle="Latest graded submissions" />
        {recentGrades.length ? (
          recentGrades.slice(0, 5).map((grade) => (
            <ListCard key={grade.submission_id}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.itemTitle}>{displayValue(grade.assignment_title)}</Text>
                  <Text style={styles.itemMeta}>{displayValue(grade.subject)}</Text>
                </View>
                <ScoreBox score={grade.score ?? grade.grade ?? '—'} grade={grade.grade} max={grade.max_score} />
              </View>
              {grade.score != null ? <Text style={styles.itemMeta}>{displayValue(grade.score)} points</Text> : null}
            </ListCard>
          ))
        ) : (
          <EmptyState icon={icons.chart} title="No grades yet" message="Graded submissions will appear here." />
        )}
      </Card>

      <Card>
        <SectionHeader title="Announcements" />
        {announcements.length ? (
          announcements.map((announcement) => (
            <ListCard key={announcement.announcement_id || announcement.id}>
              <View style={styles.rowBetween}>
                <View style={[styles.announceIcon, { backgroundColor: colors.goldSoft }]}>
                  <Icon ios="megaphone" android="campaign" size={15} color={colors.mode === 'dark' ? colors.gold : '#B07E10'} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.itemTitle}>{displayValue(announcement.title)}</Text>
                  <Text style={styles.itemMeta}>{formatDate(announcement.created_at)}</Text>
                </View>
              </View>
              <Text style={styles.bodyText}>{displayValue(announcement.body || announcement.content)}</Text>
            </ListCard>
          ))
        ) : (
          <EmptyState icon={icons.sparkles} title="No announcements" message="School announcements will appear here." />
        )}
      </Card>

      <Card>
        <SectionHeader title="Attendance" subtitle="Your attendance snapshot" />
        <View style={styles.statsGrid}>
          <StatCard label="Present" value={dashboardAttendance.present ?? presentDays} icon={{ ios: 'checkmark', android: 'check_circle' }} tint="success" />
          <StatCard label="Total Days" value={dashboardAttendance.total ?? attendanceRecords.length} icon={icons.calendar} tint="navy" />
          <StatCard label="Rate" value={`${dashboardAttendance.percentage ?? attendanceRate}%`} icon={icons.percent} tint="primary" />
        </View>
      </Card>
    </>
  );

  const renderAssignments = () => (
    <>
      <Chips
        options={[
          { id: 'all', label: `All (${assignmentCounts.all})`, icon: icons.folder },
          { id: 'open', label: `Open (${assignmentCounts.open})`, icon: icons.clock },
          { id: 'submitted', label: `Submitted (${assignmentCounts.submitted})`, icon: { ios: 'paperplane', android: 'send' } },
          { id: 'graded', label: `Graded (${assignmentCounts.graded})`, icon: icons.star },
        ]}
        selected={assignmentFilter}
        onSelect={(id) => setAssignmentFilter(String(id))}
      />
      {filteredAssignments.length ? (
        filteredAssignments.map((assignment) => {
          const assignmentId = Number(assignment.assignment_id || assignment.id);
          const expanded = expandedAssignmentId === assignmentId;
          const submission = assignment.submission;
          const status = assignmentStatus(assignment);
          const canSubmit = status !== 'GRADED';
          const due = dueInfo(assignment.due_date);
          const subject = subjectLabel(assignment);
          return (
            <Pressable
              key={assignmentId}
              onPress={() => setExpandedAssignmentId(expanded ? null : assignmentId)}
              style={({ pressed }) => [pressed && { opacity: 0.9 }]}>
              <Card style={expanded ? { borderColor: colors.primaryBorder } : undefined}>
                <View style={styles.rowBetween}>
                  <Badge tone={subjectTone(subject)}>{subject}</Badge>
                  <StatusBadge value={status} />
                </View>
                <Text style={[styles.itemTitle, { marginTop: 10, fontSize: 15 }]}>{displayValue(assignment.title)}</Text>
                <View style={[styles.dueRow, { marginTop: 8 }]}>
                  <Icon {...icons.clock} size={12} color={due?.urgent ? colors.danger : colors.muted} />
                  <Text style={[styles.dueText, { color: due?.tone === 'danger' ? colors.danger : due?.tone === 'warning' ? colors.warning : colors.muted }]}>
                    {due?.label ?? 'No due date'}
                  </Text>
                  {assignment.max_score ? <Text style={styles.itemMeta}>· {displayValue(assignment.max_score)} pts</Text> : null}
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemMeta}>
                    {submission ? `Submitted ${formatDate(submission.submitted_at)}` : 'Not submitted yet'}
                  </Text>
                  <Icon ios="chevron.down" android="expand_more" size={16} color={colors.faint} style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined} />
                </View>
                {expanded ? (
                  <View style={[styles.expandedBox, { borderTopColor: colors.border }]}>
                    {assignment.description ? <Text style={styles.bodyText}>{displayValue(assignment.description)}</Text> : null}
                    {submission ? (
                      <View style={[styles.submissionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                        <Text style={styles.itemTitle}>Your submission</Text>
                        <Text style={styles.bodyText}>
                          Submitted {formatDateTime(submission.submitted_at)}
                          {submission.is_late ? ' (Late)' : ''}
                        </Text>
                        {submission.file_url ? <Text style={styles.linkText}>File: {displayValue(submission.file_url)}</Text> : null}
                        {submission.score != null ? (
                          <Text style={styles.itemTitle}>
                            Grade: {displayValue(submission.score)}/{displayValue(assignment.max_score)}
                            {submission.grade ? ` (${submission.grade})` : ''}
                          </Text>
                        ) : null}
                        {submission.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(submission.feedback)}</Text> : null}
                      </View>
                    ) : null}
                    {canSubmit ? (
                      <View style={{ gap: 10 }}>
                        <Button
                          label="Choose file"
                          variant="secondary"
                          icon={icons.paperclip}
                          onPress={() => void selectDocument(false, true)}
                        />
                        {assignmentFile && assignmentFileId === assignmentId ? (
                          <View style={[styles.fileChip, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                            <Icon {...icons.file} size={14} color={colors.muted} />
                            <Text style={styles.fileChipText} numberOfLines={1}>{assignmentFile.name}</Text>
                            <Pressable onPress={() => { setAssignmentFile(null); setAssignmentFileId(null); }} hitSlop={8}>
                              <Icon {...icons.close} size={13} color={colors.muted} />
                            </Pressable>
                          </View>
                        ) : null}
                        <Button
                          label={saving ? 'Submitting…' : 'Submit assignment'}
                          icon={icons.send}
                          disabled={saving || !assignmentFile || assignmentFileId !== assignmentId}
                          onPress={() =>
                            void saveAction(async () => {
                              await submitAssignmentFile(assignmentId, assignmentFile!);
                              setAssignmentFile(null);
                              setAssignmentFileId(null);
                            }, 'Assignment submitted.')
                          }
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        })
      ) : (
        <Card>
          <EmptyState icon={icons.folder} title="No assignments" message="No assignments match this filter." />
        </Card>
      )}
    </>
  );

  const gpaValue = Number(data?.gpa ?? transcript.academic_summary?.cumulative_gpa);
  const gpaPercent = Number.isFinite(gpaValue) ? Math.max(0, Math.min(100, Math.round((gpaValue / 4) * 100))) : null;
  const rankLabel = (rank: unknown, total: unknown) =>
    rank ? `${displayValue(rank)}/${displayValue(total ?? '—')}` : '—';
  const percentColor = (pct: number) => (pct >= 80 ? colors.success : pct >= 60 ? colors.warning : colors.danger);

  const renderScoreBar = (score: unknown, max?: unknown) => {
    const pct = scorePercent(score, max);
    if (pct === null) return null;
    return (
      <View style={{ marginTop: 10 }}>
        <ProgressBar value={pct} color={percentColor(pct)} height={7} />
        <Text style={[styles.itemMeta, { marginTop: 4 }]}>{pct}%</Text>
      </View>
    );
  };

  const renderGrades = () => (
    <>
      <Chips
        options={[
          { id: 'grades', label: 'Grades', icon: icons.star },
          { id: 'marks', label: 'Marks', icon: icons.chart },
          { id: 'transcript', label: 'Transcript', icon: icons.file },
        ]}
        selected={gradeTab}
        onSelect={(id) => setGradeTab(id as 'grades' | 'marks' | 'transcript')}
      />
      {gradeTab !== 'transcript' ? (
        <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradeHeroCard}>
          <View style={styles.heroOrbTop} />
          <View style={styles.heroOrbBottom} />
          <View style={styles.heroContent}>
            <View style={styles.gradeHeroTop}>
              <View style={styles.flex}>
                <Text style={styles.gradeHeroEyebrow}>ACADEMIC PERFORMANCE</Text>
                <Text style={styles.gradeHeroGpa}>{Number.isFinite(gpaValue) ? gpaValue.toFixed(2) : '—'}</Text>
                <Text style={styles.gradeHeroSub}>Cumulative grade point average</Text>
              </View>
              <View style={styles.gradeHeroBadge}>
                <Icon {...icons.gradCap} size={26} color="#F4B942" />
              </View>
            </View>
            {gpaPercent !== null ? (
              <View style={styles.gradeHeroTrack}>
                <View style={[styles.gradeHeroFill, { width: `${gpaPercent}%` }]} />
              </View>
            ) : null}
            <View style={styles.heroStatsRow}>
              <HeroStat
                label="Average"
                value={displayValue(data?.overall_average ?? secondary?.performance?.average_score)}
              />
              <HeroStat
                label="Rank"
                value={rankLabel(data?.class_rank, data?.total_students_in_class)}
              />
              <HeroStat
                label="Standing"
                value={data?.academic_standing || secondary?.performance?.risk_level || '—'}
              />
            </View>
          </View>
        </LinearGradient>
      ) : null}
      {secondary?.performance ? (
        <Card>
          <SectionHeader title="Performance" subtitle="Academic standing insights" />
          <ListRow title="Predicted grade" right={<Badge tone="primary">{displayValue(secondary.performance.predicted_grade)}</Badge>} showChevron={false} />
          <ListRow title="Risk level" right={<Badge tone={String(secondary.performance.risk_level).toUpperCase() === 'HIGH' ? 'danger' : 'warning'}>{displayValue(secondary.performance.risk_level)}</Badge>} showChevron={false} />
          <Text style={styles.bodyText}>{displayValue(secondary.performance.recommendation)}</Text>
        </Card>
      ) : null}
      {gradeTab === 'grades' ? (
        <Card>
          <SectionHeader title="Assignment Grades" subtitle={`${gradeSubmissions.length} graded submissions`} />
          {gradeSubmissions.length ? (
            gradeSubmissions.map((submission) => {
              const subject = displayValue(submission.subject || 'General');
              return (
                <ListCard key={submission.submission_id}>
                  <View style={styles.rowBetween}>
                    <Badge tone={subjectTone(subject)}>{subject}</Badge>
                    <Badge tone={letterGradeTone(submission.grade)}>{displayValue(submission.grade)}</Badge>
                  </View>
                  <Text style={[styles.itemTitle, { marginTop: 10 }]}>{displayValue(submission.assignment_title)}</Text>
                  <Text style={styles.itemMeta}>
                    {displayValue(submission.teacher_name)}
                    {submission.score != null ? ` · ${displayValue(submission.score)}/${displayValue(submission.max_score ?? '—')} pts` : ''}
                  </Text>
                  {renderScoreBar(submission.score, submission.max_score)}
                  {submission.score != null && scorePercent(submission.score, submission.max_score) === null ? (
                    <Text style={styles.itemMeta}>Score: {displayValue(submission.score)}</Text>
                  ) : null}
                  {submission.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(submission.feedback)}</Text> : null}
                </ListCard>
              );
            })
          ) : (
            <EmptyState icon={icons.chart} title="No grades" message="No assignment grades recorded yet." />
          )}
        </Card>
      ) : null}
      {gradeTab === 'marks' ? (
        <Card>
          <SectionHeader title="Student Marks" subtitle={`${studentMarks.length} recorded marks`} />
          {studentMarks.length ? (
            studentMarks.map((mark, index) => {
              const subject = displayValue(mark.subject || 'Subject');
              const max = mark.max_score ?? mark.max_marks ?? 100;
              return (
                <ListCard key={`${mark.mark_id || mark.subject}-${index}`}>
                  <View style={styles.rowBetween}>
                    <Badge tone={subjectTone(subject)}>{subject}</Badge>
                    <Badge tone={letterGradeTone(mark.letter_grade)}>{displayValue(mark.letter_grade)}</Badge>
                  </View>
                  <Text style={[styles.itemMeta, { marginTop: 8 }]}>
                    {displayValue(mark.class_name)} · {displayValue(mark.type)} · {displayValue(mark.teacher_name)}
                  </Text>
                  <Text style={[styles.itemTitle, { marginTop: 6 }]}>
                    {displayValue(mark.score)} <Text style={styles.itemMeta}>/ {displayValue(max)}</Text>
                  </Text>
                  {renderScoreBar(mark.score, max)}
                  <Text style={[styles.itemMeta, { marginTop: 6 }]}>Graded {formatDateTime(mark.graded_at)}</Text>
                </ListCard>
              );
            })
          ) : (
            <EmptyState icon={icons.chart} title="No marks" message="No student marks recorded yet." />
          )}
        </Card>
      ) : null}
      {gradeTab === 'transcript' ? (
        <>
          <Card>
            <View style={styles.transcriptHead}>
              <Avatar name={displayValue(transcript.student?.name || studentName)} size={56} />
              <View style={styles.flex}>
                <Text style={styles.transcriptName}>{displayValue(transcript.student?.name || studentName)}</Text>
                <Text style={styles.itemMeta}>
                  {displayValue(transcript.student?.class)} · {displayValue(transcript.student?.grade_level)}
                </Text>
              </View>
              {transcript.verification_code ? (
                <View style={[styles.verifyChip, { backgroundColor: colors.goldSoft, borderColor: 'rgba(244,185,66,0.4)' }]}>
                  <Icon ios="checkmark.seal" android="verified" size={12} color={colors.mode === 'dark' ? colors.gold : '#8a5b00'} />
                  <Text style={[styles.verifyChipText, { color: colors.mode === 'dark' ? colors.gold : '#8a5b00' }]} numberOfLines={1}>
                    {displayValue(transcript.verification_code)}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={[styles.statsGrid, { marginTop: 14 }]}>
              <StatCard label="Cumulative GPA" value={displayValue(transcript.academic_summary?.cumulative_gpa)} icon={icons.gradCap} tint="primary" />
              <StatCard label="Credits" value={displayValue(transcript.academic_summary?.total_credit_hours)} icon={icons.folder} tint="navy" />
              <StatCard
                label="Rank"
                value={rankLabel(transcript.academic_summary?.class_rank, transcript.academic_summary?.total_class_students)}
                icon={icons.trophy}
                tint="gold"
              />
              <StatCard label="Standing" value={displayValue(transcript.academic_summary?.academic_standing)} icon={icons.check} tint="success" />
            </View>
          </Card>
          <Card>
            <SectionHeader title="Subjects" subtitle={`${transcriptSubjects.length} subjects on record`} />
            {transcriptSubjects.length ? (
              transcriptSubjects.map((subject) => {
                const name = displayValue(subject.subject_name || 'Subject');
                const max = subject.max_score ?? subject.credit_hour ?? 100;
                return (
                  <ListCard key={subject.subject_id || subject.subject_name}>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={styles.itemTitle}>{name}</Text>
                        <Text style={styles.itemMeta}>
                          {displayValue(subject.subject_code)} · {displayValue(subject.teacher_name)} · {displayValue(subject.credit_hour)} credits
                        </Text>
                      </View>
                      <Badge tone={letterGradeTone(subject.letter_grade)}>{displayValue(subject.letter_grade)}</Badge>
                    </View>
                    <View style={[styles.rowBetween, { marginTop: 10 }]}>
                      <Text style={styles.itemTitle}>
                        {displayValue(subject.final_score)} <Text style={styles.itemMeta}>pts</Text>
                      </Text>
                      <Text style={styles.itemMeta}>
                        GPA {displayValue(subject.grade_points)} · Earned {displayValue(subject.earned_points)}
                      </Text>
                    </View>
                    {renderScoreBar(subject.final_score, max)}
                  </ListCard>
                );
              })
            ) : (
              <EmptyState icon={icons.file} title="No subjects" message="No transcript subjects available." />
            )}
          </Card>
        </>
      ) : null}
    </>
  );

  const examDateParts = (value: unknown) => {
    if (!value) return null;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return null;
    return {
      day: date.getDate(),
      month: date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
      time: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    };
  };
  const examSubject = (exam: Row) =>
    displayValue(exam.subject || exam.class_name || exam.class_subject?.subject?.subject_name || 'Exam');
  const resultScores = examResults
    .map((r) => scorePercent(r.score ?? r.marks, r.max_score ?? r.total_marks ?? 100))
    .filter((p): p is number => p !== null);
  const avgExamScore = resultScores.length ? Math.round(resultScores.reduce((a, b) => a + b, 0) / resultScores.length) : null;

  const renderExams = () => (
    <>
      <View style={styles.statsGrid}>
        <StatCard label="Scheduled" value={examSchedule.length} icon={icons.calendar} tint="warning" />
        <StatCard label="Completed" value={examResults.length} icon={icons.check} tint="success" />
        <StatCard label="Avg Score" value={avgExamScore !== null ? `${avgExamScore}%` : '—'} icon={icons.percent} tint="primary" />
        <StatCard label="Next Exam" value={examSchedule.length ? formatDate(examSchedule[0]?.exam_date || examSchedule[0]?.date || examSchedule[0]?.scheduled_at) : '—'} icon={icons.clock} tint="navy" />
      </View>
      <Card>
        <SectionHeader title="Exam Schedule" subtitle="Upcoming and recent exams" />
        {examSchedule.length ? (
          examSchedule.map((exam, index) => {
            const dateParts = examDateParts(exam.exam_date || exam.date || exam.scheduled_at);
            const subject = examSubject(exam);
            const due = dueInfo(exam.exam_date || exam.date || exam.scheduled_at);
            return (
              <ListCard key={exam.exam_id || exam.id || index}>
                <View style={styles.rowBetween}>
                  {dateParts ? (
                    <View style={[styles.examDateBlock, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}>
                      <Text style={[styles.examDateDay, { color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep }]}>{dateParts.day}</Text>
                      <Text style={[styles.examDateMonth, { color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep }]}>{dateParts.month}</Text>
                    </View>
                  ) : (
                    <View style={[styles.itemIconWrap, { backgroundColor: colors.warningSoft }]}>
                      <Icon {...icons.calendar} size={16} color={colors.warning} />
                    </View>
                  )}
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle}>{displayValue(exam.title || exam.exam_title || subject)}</Text>
                    <Text style={styles.itemMeta}>{subject}</Text>
                  </View>
                  <StatusBadge value={exam.status || 'SCHEDULED'} />
                </View>
                <View style={[styles.rowBetween, { marginTop: 10, gap: 12 }]}>
                  {due ? (
                    <View style={styles.rowBetween}>
                      <Icon {...icons.clock} size={11} color={due.urgent ? colors.danger : colors.muted} />
                      <Text style={[styles.dueText, { color: due.tone === 'danger' ? colors.danger : due.tone === 'warning' ? colors.warning : colors.muted }]}>
                        {due.label}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.rowBetween}>
                    {dateParts ? <Text style={styles.itemMeta}>{dateParts.time} · </Text> : null}
                    {exam.venue || exam.room ? (
                      <View style={styles.rowBetween}>
                        <Icon ios="mappin" android="location_on" size={11} color={colors.muted} />
                        <Text style={styles.itemMeta}>{displayValue(exam.venue || exam.room)}</Text>
                      </View>
                    ) : null}
                    {exam.duration ? <Text style={styles.itemMeta}> · {displayValue(exam.duration)}</Text> : null}
                  </View>
                </View>
              </ListCard>
            );
          })
        ) : (
          <EmptyState icon={icons.calendar} title="No exams" message="No exam schedule available." />
        )}
      </Card>
      <Card>
        <SectionHeader title="Exam Results" subtitle={avgExamScore !== null ? `Class average ${avgExamScore}%` : undefined} />
        {examResults.length ? (
          examResults.map((result, index) => {
            const subject = displayValue(result.subject || result.class_name || 'Exam');
            const grade = result.grade || result.letter_grade;
            const max = result.max_score ?? result.total_marks ?? 100;
            return (
              <ListCard key={result.result_id || result.exam_id || index}>
                <View style={styles.rowBetween}>
                  <Badge tone={subjectTone(subject)}>{subject}</Badge>
                  <Badge tone={letterGradeTone(grade)}>{displayValue(grade)}</Badge>
                </View>
                <Text style={[styles.itemTitle, { marginTop: 10 }]}>
                  {displayValue(result.title || result.exam_title || subject)}
                </Text>
                <Text style={styles.itemMeta}>
                  {formatDate(result.exam_date || result.date)}
                  {result.score != null || result.marks != null ? ` · ${displayValue(result.score ?? result.marks)}/${displayValue(max)} pts` : ''}
                </Text>
                {renderScoreBar(result.score ?? result.marks, max)}
                {result.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(result.feedback)}</Text> : null}
              </ListCard>
            );
          })
        ) : (
          <EmptyState icon={icons.trophy} title="No results" message="No exam results available." />
        )}
      </Card>
    </>
  );

  const renderAttendance = () => {
    const summaryRows = asArray<Row>(secondary?.summary);
    const statusColor = (status: unknown) => {
      const value = String(status || '').toUpperCase();
      if (value === 'PRESENT') return colors.success;
      if (value === 'ABSENT') return colors.danger;
      if (value === 'LATE') return colors.warning;
      return colors.faint;
    };
    const recordByDate = new Map(
      attendanceRecords.map((item) => [new Date(String(item.date)).toISOString().slice(0, 10), item]),
    );
    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const day = new Date();
      day.setDate(day.getDate() - (6 - i));
      return day;
    });
    return (
      <>
        <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradeHeroCard}>
          <View style={styles.heroOrbTop} />
          <View style={styles.heroOrbBottom} />
          <View style={styles.heroContent}>
            <View style={styles.gradeHeroTop}>
              <View style={styles.flex}>
                <Text style={styles.gradeHeroEyebrow}>ATTENDANCE RATE</Text>
                <Text style={styles.gradeHeroGpa}>{attendanceRate}%</Text>
                <Text style={styles.gradeHeroSub}>
                  {presentDays} present · {absentDays} absent · {lateDays} late
                </Text>
              </View>
              <View style={styles.gradeHeroBadge}>
                <Icon ios="checkmark.circle.fill" android="fact_check" size={26} color="#F4B942" />
              </View>
            </View>
            <View style={styles.gradeHeroTrack}>
              <View
                style={[
                  styles.gradeHeroFill,
                  {
                    width: `${Math.min(attendanceRate, 100)}%`,
                    backgroundColor: attendanceRate >= 80 ? '#4ADE80' : attendanceRate >= 60 ? '#FBBF24' : '#F87171',
                  },
                ]}
              />
            </View>
            <View style={styles.heroStatsRow}>
              <HeroStat label="Present" value={presentDays} />
              <HeroStat label="Absent" value={absentDays} />
              <HeroStat label="Late" value={lateDays} />
            </View>
          </View>
        </LinearGradient>

        <Card>
          <SectionHeader title="Last 7 Days" subtitle="Your recent attendance pattern" />
          <View style={styles.weekRow}>
            {weekDays.map((day) => {
              const key = day.toISOString().slice(0, 10);
              const record = recordByDate.get(key);
              const status = record ? String(record.status).toUpperCase() : null;
              return (
                <View key={key} style={styles.weekDay}>
                  <Text style={[styles.weekDayLabel, { color: colors.muted }]}>
                    {day.toLocaleDateString(undefined, { weekday: 'narrow' })}
                  </Text>
                  <View
                    style={[
                      styles.weekDot,
                      {
                        backgroundColor: status ? statusColor(status) : 'transparent',
                        borderColor: status ? statusColor(status) : colors.borderStrong,
                        borderWidth: status ? 0 : 1.5,
                      },
                    ]}
                  />
                  <Text style={[styles.weekDayNum, { color: colors.faint }]}>{day.getDate()}</Text>
                </View>
              );
            })}
          </View>
          <View style={[styles.rowBetween, { marginTop: 14, gap: 14 }]}>
            <View style={styles.rowBetween}>
              <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
              <Text style={styles.itemMeta}>Present</Text>
            </View>
            <View style={styles.rowBetween}>
              <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
              <Text style={styles.itemMeta}>Absent</Text>
            </View>
            <View style={styles.rowBetween}>
              <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
              <Text style={styles.itemMeta}>Late</Text>
            </View>
            <View style={styles.rowBetween}>
              <View style={[styles.legendDot, { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.borderStrong }]} />
              <Text style={styles.itemMeta}>No record</Text>
            </View>
          </View>
        </Card>

        <Chips
          options={[
            { id: 'daily', label: 'Daily Record', icon: icons.calendar },
            { id: 'summary', label: 'Monthly Summary', icon: icons.chart },
          ]}
          selected={attendanceView}
          onSelect={(id) => setAttendanceView(id as 'daily' | 'summary')}
        />
        <Card>
          <SectionHeader title={attendanceView === 'daily' ? 'Daily Attendance' : 'Monthly Summary'} />
          {attendanceView === 'daily' ? (
            attendanceRecords.length ? (
              attendanceRecords.map((item, index) => {
                const day = new Date(String(item.date));
                const valid = !Number.isNaN(day.getTime());
                return (
                  <View
                    key={`${item.attendance_id}-${item.date}-${index}`}
                    style={[styles.rowBetween, { paddingVertical: 11, borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                  >
                    <View style={[styles.examDateBlock, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <Text style={[styles.examDateDay, { color: colors.text, fontSize: 15 }]}>
                        {valid ? day.getDate() : '—'}
                      </Text>
                      <Text style={[styles.examDateMonth, { color: colors.muted }]}>
                        {valid ? day.toLocaleDateString(undefined, { month: 'short' }).toUpperCase() : ''}
                      </Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{formatDate(item.date)}</Text>
                      {item.remark && String(item.remark).toLowerCase() !== 'none' ? (
                        <Text style={styles.itemMeta}>Remark: {displayValue(item.remark)}</Text>
                      ) : null}
                    </View>
                    <StatusBadge value={item.status} />
                  </View>
                );
              })
            ) : (
              <EmptyState icon={icons.calendar} title="No records" message="No attendance records available." />
            )
          ) : summaryRows.length ? (
            summaryRows.map((month) => {
              const pct = Number(month.percentage) || 0;
              const tone = pct >= 80 ? 'success' : pct >= 60 ? 'warning' : 'danger';
              const barColor = pct >= 80 ? colors.success : pct >= 60 ? colors.warning : colors.danger;
              return (
                <ListCard key={month.month}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.itemTitle}>{displayValue(month.month)}</Text>
                    <Badge tone={tone}>{displayValue(month.percentage)}%</Badge>
                  </View>
                  <View style={{ marginTop: 10 }}>
                    <ProgressBar value={pct} color={barColor} />
                  </View>
                  <View style={[styles.rowBetween, { marginTop: 10, gap: 14 }]}>
                    <View style={styles.rowBetween}>
                      <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
                      <Text style={styles.itemMeta}>Present {displayValue(month.present)}</Text>
                    </View>
                    <View style={styles.rowBetween}>
                      <View style={[styles.legendDot, { backgroundColor: colors.danger }]} />
                      <Text style={styles.itemMeta}>Absent {displayValue(month.absent)}</Text>
                    </View>
                    <View style={styles.rowBetween}>
                      <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
                      <Text style={styles.itemMeta}>Late {displayValue(month.late)}</Text>
                    </View>
                  </View>
                </ListCard>
              );
            })
          ) : (
            <EmptyState icon={icons.chart} title="No summary" message="No attendance summary available." />
          )}
        </Card>
      </>
    );
  };

  const planSubject = (plan: Row) =>
    displayValue(plan.subject || plan.class_name || 'General');
  const planSubjects = [...new Set(records.map((plan) => planSubject(plan)))];

  const filteredPlans = records.filter((plan) => planFilter === 'all' || planSubject(plan) === planFilter);
  const upcomingPlans = filteredPlans
    .map((plan) => ({ plan, time: new Date(String(plan.date || plan.scheduled_date || plan.created_at)).getTime() }))
    .filter((entry) => !Number.isNaN(entry.time) && entry.time >= new Date().setHours(0, 0, 0, 0))
    .sort((a, b) => a.time - b.time);
  const nextPlan = upcomingPlans[0]?.plan || null;

  const renderLessonPlans = () => (
    <>
      <View style={styles.statsGrid}>
        <StatCard label="Plans" value={records.length} icon={icons.book} tint="primary" />
        <StatCard label="Subjects" value={planSubjects.length} icon={icons.folder} tint="navy" />
        <StatCard label="Upcoming" value={upcomingPlans.length} icon={icons.calendar} tint="gold" />
      </View>
      {nextPlan ? (
        <LinearGradient colors={['#0A1A2F', '#0F2E44', '#0F5257']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.nextPlanCard}>
          <View style={styles.nextPlanBadge}>
            <Icon ios="bolt.fill" android="bolt" size={13} color="#1B2A4A" />
            <Text style={styles.nextPlanBadgeText}>NEXT UP</Text>
          </View>
          <Text style={styles.nextPlanTitle} numberOfLines={2}>
            {displayValue(nextPlan.title || nextPlan.topic || planSubject(nextPlan))}
          </Text>
          <Text style={styles.nextPlanMeta}>
            {planSubject(nextPlan)} · {displayValue(nextPlan.teacher_name || nextPlan.teacher?.user?.full_name)} · {formatDate(nextPlan.date || nextPlan.scheduled_date || nextPlan.created_at)}
          </Text>
        </LinearGradient>
      ) : null}
      {planSubjects.length > 1 ? (
        <Chips
          options={[
            { id: 'all', label: `All (${records.length})`, icon: icons.book },
            ...planSubjects.map((subject) => ({
              id: subject,
              label: subject,
            })),
          ]}
          selected={planFilter}
          onSelect={(id) => setPlanFilter(String(id))}
        />
      ) : null}
      <Card>
        <SectionHeader title="Lesson Plans" subtitle="Published plans for your classes" />
        {filteredPlans.length ? (
          filteredPlans.map((plan, index) => {
            const subject = planSubject(plan);
            const teacher = displayValue(plan.teacher_name || plan.teacher?.user?.full_name);
            const dateValue = plan.date || plan.scheduled_date || plan.created_at;
            const parts = examDateParts(dateValue);
            return (
              <ListCard key={plan.lesson_plan_id || plan.id || index}>
                <View style={styles.rowBetween}>
                  <Badge tone={subjectTone(subject)}>{subject}</Badge>
                  <StatusBadge value={plan.status || 'PUBLISHED'} />
                </View>
                <Text style={[styles.itemTitle, { marginTop: 10, fontSize: 15 }]}>
                  {displayValue(plan.title || plan.topic || subject)}
                </Text>
                <View style={[styles.rowBetween, { marginTop: 8 }]}>
                  {parts ? (
                    <View style={[styles.examDateBlock, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, width: 40, height: 46 }]}>
                      <Text style={[styles.examDateDay, { color: colors.text, fontSize: 14 }]}>{parts.day}</Text>
                      <Text style={[styles.examDateMonth, { color: colors.muted }]}>{parts.month}</Text>
                    </View>
                  ) : null}
                  <View style={styles.flex}>
                    <Text style={styles.itemMeta}>Teacher: {teacher}</Text>
                    <Text style={styles.itemMeta}>
                      {parts ? `${parts.month} ${parts.day} · ${parts.time}` : formatDate(dateValue)}
                    </Text>
                  </View>
                </View>
                {plan.description ? <Text style={styles.bodyText}>{displayValue(plan.description)}</Text> : null}
                {plan.objectives ? (
                  <View style={[styles.detailBlock, { borderLeftColor: colors.primaryBorder }]}>
                    <Text style={styles.detailLabel}>Objectives</Text>
                    <Text style={styles.bodyText}>{displayValue(plan.objectives)}</Text>
                  </View>
                ) : null}
                {plan.activities ? (
                  <View style={[styles.detailBlock, { borderLeftColor: colors.gold }]}>
                    <Text style={[styles.detailLabel, { color: '#B07E10' }]}>Activities</Text>
                    <Text style={styles.bodyText}>{displayValue(plan.activities)}</Text>
                  </View>
                ) : null}
              </ListCard>
            );
          })
        ) : (
          <EmptyState icon={icons.book} title="No lesson plans" message="No lesson plans available." />
        )}
      </Card>
    </>
  );

  const renderConduct = () => {
    const latest = records[0];
    const latestGrade = latest ? displayValue(latest.conduct || latest.grade) : '—';
    const latestRating = latest ? Number(latest.rating) : null;
    const ratingPercent = latestRating !== null && Number.isFinite(latestRating) ? Math.max(0, Math.min(100, latestRating)) : null;
    return (
      <>
        <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradeHeroCard}>
          <View style={styles.heroOrbTop} />
          <View style={styles.heroOrbBottom} />
          <View style={styles.heroContent}>
            <View style={styles.gradeHeroTop}>
              <View style={styles.flex}>
                <Text style={styles.gradeHeroEyebrow}>CURRENT CONDUCT</Text>
                <Text style={styles.gradeHeroGpa}>{latestGrade}</Text>
                <Text style={styles.gradeHeroSub}>
                  {latest ? `${displayValue(latest.term)} ${displayValue(latest.academic_year)}` : 'No assessment yet'}
                </Text>
              </View>
              <View style={styles.gradeHeroBadge}>
                <Icon ios="hand.raised" android="gpp_good" size={26} color="#F4B942" />
              </View>
            </View>
            {ratingPercent !== null ? (
              <>
                <View style={styles.gradeHeroTrack}>
                  <View style={[styles.gradeHeroFill, { width: `${ratingPercent}%`, backgroundColor: ratingPercent >= 80 ? '#4ADE80' : ratingPercent >= 60 ? '#FBBF24' : '#F87171' }]} />
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.gradeHeroSub}>Rating {displayValue(latest?.rating)}/100</Text>
                  {latest?.notes ? <Text style={styles.gradeHeroSub} numberOfLines={1}>“{displayValue(latest.notes)}”</Text> : null}
                </View>
              </>
            ) : null}
          </View>
        </LinearGradient>

        <Card>
          <SectionHeader title="Conduct History" subtitle={`${conductHistory.length} past assessments`} />
          {conductHistory.length ? (
            conductHistory.map((item, index) => {
              const rating = Number(item.rating);
              const pct = Number.isFinite(rating) ? Math.max(0, Math.min(100, rating)) : null;
              const barColor = pct === null ? colors.faint : pct >= 80 ? colors.success : pct >= 60 ? colors.warning : colors.danger;
              return (
                <View
                  key={item.conduct_id || index}
                  style={{ paddingVertical: 12, borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth, borderTopColor: colors.border }}
                >
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>
                        {displayValue(item.term)} {displayValue(item.academic_year)}
                      </Text>
                      <Text style={styles.itemMeta}>{formatDateTime(item.graded_at)}</Text>
                    </View>
                    <View style={styles.rowBetween}>
                      <StatusBadge value={item.grade || item.conduct} />
                      <Text style={[styles.itemTitle, { marginLeft: 8 }]}>{displayValue(item.rating)}/100</Text>
                    </View>
                  </View>
                  {pct !== null ? (
                    <View style={{ marginTop: 9 }}>
                      <ProgressBar value={pct} color={barColor} height={6} />
                    </View>
                  ) : null}
                </View>
              );
            })
          ) : (
            <EmptyState icon={icons.user} title="No history" message="No conduct history available." />
          )}
        </Card>
        <Card>
          <SectionHeader title="Peer Evaluations" subtitle={`${peerEvaluations.length} evaluations`} />
          {peerEvaluations.length ? (
            peerEvaluations.map((evaluation) => {
              const results = asArray<Row>(evaluation.results);
              return (
                <ListCard key={evaluation.evaluation_id}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{displayValue(evaluation.title)}</Text>
                      <Text style={styles.itemMeta}>Due {formatDate(evaluation.due_date)}</Text>
                    </View>
                    <StatusBadge value={evaluation.status || (evaluation.released ? 'Released' : 'Pending')} />
                  </View>
                  {results.length ? (
                    results.map((result, index) => (
                      <View
                        key={index}
                        style={[styles.submissionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, marginTop: 8 }]}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={styles.itemTitle}>{displayValue(result.reviewee_name || result.reviewer_name)}</Text>
                          {result.score != null ? <Badge tone={letterGradeTone(result.score >= 8 ? 'A' : result.score >= 6 ? 'B' : result.score >= 4 ? 'C' : 'F')}>{displayValue(result.score)}/10</Badge> : null}
                        </View>
                        {result.score != null ? renderScoreBar(result.score, 10) : null}
                        {result.comments ? <Text style={styles.bodyText}>“{displayValue(result.comments)}”</Text> : null}
                      </View>
                    ))
                  ) : (
                    <Text style={[styles.itemMeta, { marginTop: 8 }]}>No peer evaluation results released yet.</Text>
                  )}
                </ListCard>
              );
            })
          ) : (
            <EmptyState icon={icons.users} title="No evaluations" message="No peer evaluations available." />
          )}
        </Card>
      </>
    );
  };

  const renderMessages = () => (
    <Card padded={!selectedContact} style={selectedContact ? { flex: 1 } : undefined}>
      {!selectedContact ? (
        <>
          <SectionHeader title="Messages" subtitle="Teachers, parents and classmates" />
          {contacts.length ? (
            contacts
              .map((contact) => {
                const contactMsgs = messages.filter(
                  (message) => Number(message.sender_id) === Number(contact.user_id) || Number(message.receiver_id) === Number(contact.user_id),
                );
                const lastMessage = contactMsgs[contactMsgs.length - 1];
                const unreadCount = contactMsgs.filter(
                  (message) => Number(message.sender_id) === Number(contact.user_id) && !message.is_read,
                ).length;
                const lastTime = lastMessage?.timestamp ? new Date(String(lastMessage.timestamp)).getTime() : 0;
                const isMine = lastMessage ? Number(lastMessage.sender_id) !== Number(contact.user_id) : false;
                return { contact, lastMessage, unreadCount, lastTime, isMine };
              })
              .sort((a, b) => b.lastTime - a.lastTime)
              .map(({ contact, lastMessage, unreadCount, isMine }) => (
                <Pressable key={contact.user_id} onPress={() => setSelectedContact(contact)}>
                  <View style={styles.contactRow}>
                    <Avatar name={contact.full_name} size={48} />
                    <View style={styles.flex}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.itemTitle, unreadCount > 0 && { fontWeight: '800' }]} numberOfLines={1}>
                          {displayValue(contact.full_name)}
                        </Text>
                        {lastMessage?.timestamp ? (
                          <Text style={[styles.chatListTime, { color: unreadCount > 0 ? colors.primary : colors.faint }]}>
                            {chatListTime(lastMessage.timestamp)}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.itemMeta, { flex: 1 }]} numberOfLines={1}>
                          {isMine ? 'You: ' : ''}
                          {lastMessage?.attachment && !lastMessage?.content?.trim() ? 'Attachment' : displayValue(lastMessage?.content || (lastMessage ? 'Attachment' : 'No messages yet'))}
                        </Text>
                        {unreadCount > 0 ? (
                          <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
                            <Text style={styles.unreadBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.itemMeta} numberOfLines={1}>
                        {displayValue(contact.type || contact.role)} · {displayValue(contact.class_name || contact.subject)}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              ))
          ) : (
            <EmptyState icon={{ ios: 'bubble.left.and.bubble.right', android: 'forum' }} title="No contacts" message="No contacts available." />
          )}
        </>
      ) : (
        <View style={{ flex: 1 }}>
          <View style={[styles.chatHeader, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => setSelectedContact(null)} style={styles.chatBack} hitSlop={8}>
              <Icon {...icons.back} size={18} color={colors.primary} />
              <Text style={[styles.linkText, { color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep }]}>Contacts</Text>
            </Pressable>
            <Avatar name={selectedContact.full_name} size={36} />
            <View style={styles.flex}>
              <Text style={styles.itemTitle}>{displayValue(selectedContact.full_name)}</Text>
              <Text style={styles.itemMeta}>{displayValue(selectedContact.type || selectedContact.role)}</Text>
            </View>
          </View>
          <ScrollView style={styles.chatScroll} contentContainerStyle={styles.chatContent}>
            {contactMessages.length ? (
              contactMessages.map((message) => {
                const mine = Number(message.sender_id) !== Number(selectedContact.user_id);
                const unreadIncoming = Number(message.sender_id) === Number(selectedContact.user_id) && !message.is_read;
                return (
                  <View key={message.message_id} style={[styles.messageBubbleWrap, mine && styles.messageBubbleWrapMine]}>
                    <View
                      style={[
                        styles.messageBubble,
                        mine
                          ? { backgroundColor: colors.primary, borderBottomRightRadius: 6 }
                          : { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
                      ]}>
                      {message.content && message.content !== ' ' ? (
                        <Text style={mine ? styles.messageTextMine : { color: colors.text, fontSize: 13.5, lineHeight: 20 }}>
                          {displayValue(message.content)}
                        </Text>
                      ) : null}
                      {message.attachment ? (
                        <Text style={mine ? styles.messageTextMine : [styles.linkText, { color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep }]}>
                          Attachment: {displayValue(message.attachment)}
                        </Text>
                      ) : null}
                      <View style={styles.bubbleMetaRow}>
                        <Text style={mine ? styles.messageTimeMine : [styles.messageTime, { color: colors.faint }]}>
                          {formatDateTime(message.timestamp)}
                        </Text>
                        {mine ? (
                          <Text style={[styles.tickText, { color: message.is_read ? '#9BE29B' : 'rgba(255,255,255,0.75)' }]}>
                            {message.is_read ? '✓✓' : '✓'}
                          </Text>
                        ) : null}
                      </View>
                      {unreadIncoming ? (
                        <Pressable
                          onPress={() =>
                            void saveAction(async () => {
                              await studentApi(`/student/messages/${message.message_id}/read`, token!, { method: 'PUT' });
                            }, 'Message marked as read.')
                          }>
                          <Text style={[styles.linkText, { color: colors.mode === 'dark' ? colors.primary : colors.primaryDeep, marginTop: 2 }]}>
                            Mark read
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })
            ) : (
              <EmptyState icon={{ ios: 'bubble.left', android: 'chat_bubble_outline' }} title="No messages" message="No messages yet. Start the conversation." />
            )}
          </ScrollView>
          {messageFile ? (
            <View style={[styles.attachmentPreview, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Icon {...icons.paperclip} size={14} color={colors.muted} />
                <Text style={[styles.itemMeta, { flex: 1, marginLeft: 8 }]} numberOfLines={1}>
                  Attachment: {messageFile.name}
                </Text>
                <Pressable onPress={() => setMessageFile(null)} hitSlop={8}>
                  <Icon {...icons.close} size={14} color={colors.muted} />
                </Pressable>
              </View>
            </View>
          ) : null}
          <View style={[styles.messageComposer, { borderTopColor: colors.border }]}>
            <Pressable
              onPress={() => void selectDocument(true)}
              style={[styles.attachButton, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              accessibilityLabel="Attach file">
              <Icon {...icons.paperclip} size={17} color={colors.muted} />
            </Pressable>
            <TextInput
              value={messageDraft}
              onChangeText={setMessageDraft}
              placeholder="Type a message…"
              placeholderTextColor={colors.faint}
              style={[styles.messageInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={saving || (!messageDraft.trim() && !messageFile)}
              onPress={() =>
                void saveAction(async () => {
                  let attachment: string | undefined;
                  if (messageFile) attachment = await uploadMessageFile(messageFile);
                  await studentApi('/student/messages', token!, {
                    method: 'POST',
                    body: jsonBody({ receiver_id: selectedContact.user_id, content: messageDraft.trim() || ' ', attachment }),
                  });
                  setMessageDraft('');
                  setMessageFile(null);
                }, 'Message sent.')
              }
              style={({ pressed }) => [
                styles.sendButton,
                { backgroundColor: colors.primary, opacity: saving || (!messageDraft.trim() && !messageFile) ? 0.45 : pressed ? 0.85 : 1 },
              ]}>
              {saving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon {...icons.send} size={16} color={colors.onPrimary} />}
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );

  const renderNotifications = () => {
    const unreadCount = unreadNotifications.length;
    return (
      <Card>
        <SectionHeader
          title="Notifications"
          subtitle={unreadCount ? `${unreadCount} unread` : 'You are all caught up'}
          right={
            unreadCount ? (
              <Button
                label="Mark all read"
                variant="secondary"
                disabled={saving}
                onPress={() =>
                  void saveAction(async () => {
                    for (const notification of unreadNotifications) {
                      await studentApi('/student/notifications/read', token!, {
                        method: 'POST',
                        body: jsonBody({ notificationId: notification.id }),
                      });
                    }
                  }, 'Notifications marked as read.')
                }
              />
            ) : undefined
          }
        />
        {filteredNotifications.length ? (
          filteredNotifications.map((notification) => (
            <View
              key={notification.id}
              style={[
                styles.notificationCard,
                {
                  backgroundColor: notification.read ? colors.surfaceAlt : colors.primarySoft,
                  borderColor: notification.read ? colors.border : colors.primaryBorder,
                },
              ]}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.itemTitle}>{displayValue(notification.title)}</Text>
                    {!notification.read ? <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} /> : null}
                  </View>
                  <Text style={styles.bodyText}>{displayValue(notification.body)}</Text>
                  <Text style={styles.itemMeta}>{formatDateTime(notification.created_at)}</Text>
                </View>
                {!notification.read ? (
                  <Button
                    label="Read"
                    variant="secondary"
                    disabled={saving}
                    onPress={() =>
                      void saveAction(async () => {
                        await studentApi('/student/notifications/read', token!, {
                          method: 'POST',
                          body: jsonBody({ notificationId: notification.id }),
                        });
                      }, 'Notification marked as read.')
                    }
                  />
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <EmptyState icon={icons.bell} title="No notifications" message="No notifications yet." />
        )}
      </Card>
    );
  };

  const renderNotes = () => (
    <>
      <Chips
        options={noteTabs.map((tab) => ({
          id: tab,
          label: tab === 'notes' ? 'Notes' : tab === 'materials' ? 'Materials' : tab === 'books' ? 'Books' : 'Reading History',
          icon: tab === 'notes' ? icons.note : tab === 'materials' ? icons.folder : tab === 'books' ? icons.book : icons.chart,
        }))}
        selected={noteTab}
        onSelect={(id) => setNoteTab(id as (typeof noteTabs)[number])}
      />
      {noteTab === 'notes' ? (
        <>
          <Card>
            <SectionHeader title="Create Note" subtitle="Save a personal study note" />
            <Field label="Title" value={noteForm.title} onChangeText={(value) => setNoteField('title', value)} placeholder="Note title" />
            <Field label="Subject" value={noteForm.subject} onChangeText={(value) => setNoteField('subject', value)} placeholder="e.g. Mathematics" />
            <Field label="Tags (comma separated)" value={noteForm.tags} onChangeText={(value) => setNoteField('tags', value)} placeholder="exam, revision" />
            <Field label="Content" value={noteForm.content} onChangeText={(value) => setNoteField('content', value)} multiline placeholder="Write your note…" />
            <Button
              label={saving ? 'Saving…' : 'Save Note'}
              icon={icons.note}
              disabled={saving || !noteForm.title.trim() || !noteForm.content.trim()}
              onPress={() =>
                void saveAction(async () => {
                  await studentApi('/student/notes', token!, {
                    method: 'POST',
                    body: jsonBody({
                      title: noteForm.title.trim(),
                      content: noteForm.content.trim(),
                      subject: noteForm.subject.trim() || null,
                      tags: noteForm.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
                    }),
                  });
                  setNoteForm({ title: '', content: '', subject: '', tags: '' });
                }, 'Note saved.')
              }
            />
          </Card>
          <Card>
            <SectionHeader title="My Notes" subtitle={`${records.length} saved`} />
            {records.length ? (
              records.map((note) => (
                <ListCard key={note.note_id}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{displayValue(note.title)}</Text>
                      <Text style={styles.itemMeta}>
                        {displayValue(note.subject)} · Updated {formatDateTime(note.updated_at)}
                      </Text>
                    </View>
                    <Button
                      label="Delete"
                      variant="danger"
                      disabled={saving}
                      onPress={() =>
                        void saveAction(async () => {
                          await studentApi(`/student/notes/${note.note_id}`, token!, { method: 'DELETE' });
                        }, 'Note deleted.')
                      }
                    />
                  </View>
                  <Text style={styles.bodyText}>{displayValue(note.content)}</Text>
                  {note.tags?.length ? <Text style={styles.itemMeta}>Tags: {noteTags(note.tags)}</Text> : null}
                </ListCard>
              ))
            ) : (
              <EmptyState icon={icons.note} title="No notes" message="No notes yet." />
            )}
          </Card>
        </>
      ) : null}
      {noteTab === 'materials' ? (
        <Card>
          <SectionHeader title="Course Materials" subtitle={`${materials.length} files`} />
          {materials.length ? (
            materials.map((material) => (
              <ListCard key={material.material_id}>
                <View style={styles.rowBetween}>
                  <View style={[styles.itemIconWrap, { backgroundColor: colors.infoSoft }]}>
                    <Icon ios="doc" android="description" size={16} color={colors.info} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle}>{displayValue(material.title)}</Text>
                    <Text style={styles.itemMeta}>
                      {displayValue(material.subject_name)} · {displayValue(material.class_name)} · {displayValue(material.category)}
                    </Text>
                  </View>
                  <StatusBadge value={material.file_type || 'FILE'} />
                </View>
                {material.description ? <Text style={styles.bodyText}>{displayValue(material.description)}</Text> : null}
                {material.file_url ? <Text style={styles.linkText}>File: {displayValue(material.file_url)}</Text> : null}
                <Text style={styles.itemMeta}>Uploaded {formatDateTime(material.uploaded_at)}</Text>
              </ListCard>
            ))
          ) : (
            <EmptyState icon={icons.folder} title="No materials" message="No materials available." />
          )}
        </Card>
      ) : null}
      {noteTab === 'books' ? (
        <Card>
          <SectionHeader title="AI Books" subtitle={`${books.length} titles`} />
          {books.length ? (
            books.map((book) => (
              <ListCard key={book.book_id}>
                <View style={styles.rowBetween}>
                  <View style={[styles.itemIconWrap, { backgroundColor: colors.goldSoft }]}>
                    <Icon ios="book.closed" android="auto_stories" size={16} color={colors.mode === 'dark' ? colors.gold : '#B07E10'} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle}>{displayValue(book.title)}</Text>
                    <Text style={styles.itemMeta}>
                      {displayValue(book.subject_name)} · {displayValue(book.author)} · Grade {displayValue(book.grade_level)}
                    </Text>
                  </View>
                </View>
                {book.description ? <Text style={styles.bodyText}>{displayValue(book.description)}</Text> : null}
                <Button
                  label="Mark as read"
                  variant="secondary"
                  disabled={saving}
                  onPress={() =>
                    void saveAction(async () => {
                      await studentApi(`/student/books/${book.book_id}/access`, token!, { method: 'POST' });
                    }, 'Book access recorded.')
                  }
                />
              </ListCard>
            ))
          ) : (
            <EmptyState icon={icons.book} title="No books" message="No books available." />
          )}
        </Card>
      ) : null}
      {noteTab === 'history' ? (
        <Card>
          <SectionHeader title="Reading History" subtitle="Books you have opened" />
          {accessLog.length ? (
            accessLog.map((entry) => (
              <View
                key={entry.access_id}
                style={[styles.rowBetween, { paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
              >
                <View style={styles.flex}>
                  <Text style={styles.itemTitle}>{displayValue(entry.book?.title)}</Text>
                  <Text style={styles.itemMeta}>
                    {displayValue(entry.book?.subject_name)} · Page {displayValue(entry.current_page)} · {displayValue(entry.completion_percentage)}%
                  </Text>
                </View>
                <Text style={styles.itemMeta}>{formatDateTime(entry.accessed_at)}</Text>
              </View>
            ))
          ) : (
            <EmptyState icon={icons.book} title="No history" message="No reading history yet." />
          )}
        </Card>
      ) : null}
    </>
  );

  const renderProfile = () => (
    <>
      <Card>
        <View style={styles.profileHero}>
          <Avatar name={studentName} size={72} />
          <Text style={[styles.profileName, { color: colors.text }]}>{displayValue(profile?.full_name || 'Student')}</Text>
          <Text style={styles.itemMeta}>{displayValue(profile?.email)}</Text>
          <View style={styles.rowBetween}>
            <Badge tone="primary">{profile?.class || 'Student'}</Badge>
            <Text style={styles.itemMeta}>{displayValue(profile?.student_number)}</Text>
          </View>
        </View>
        <Divider />
        <Field label="Full Name" value={profileForm.full_name} onChangeText={(value) => setProfileField('full_name', value)} />
        <Field label="Phone Number" value={profileForm.phone_number} onChangeText={(value) => setProfileField('phone_number', value)} keyboardType="phone-pad" />
        <Button
          label={saving ? 'Saving…' : 'Save Profile'}
          icon={icons.check}
          disabled={saving}
          onPress={() =>
            void saveAction(async () => {
              const updated = await studentApi<Row>('/student/profile', token!, {
                method: 'PUT',
                body: jsonBody(profileForm),
              });
              setProfile((current) => ({ ...(current || {}), ...updated }));
            }, 'Profile updated successfully.')
          }
        />
      </Card>
      <Card>
        <SectionHeader title="Student Information" />
        <ListRow title="Student Number" right={<Text style={styles.itemTitle}>{displayValue(profile?.student_number)}</Text>} showChevron={false} />
        <ListRow title="Class" right={<Text style={styles.itemTitle}>{displayValue(profile?.class)}</Text>} showChevron={false} />
        <ListRow title="Email" right={<Text style={styles.itemTitle}>{displayValue(profile?.email)}</Text>} showChevron={false} />
      </Card>
      <Card>
        <SectionHeader title="Change Password" subtitle="Keep your account secure" />
        <Field label="Current Password" value={passwordForm.currentPassword} onChangeText={(value) => setPasswordField('currentPassword', value)} secureTextEntry />
        <Field label="New Password" value={passwordForm.newPassword} onChangeText={(value) => setPasswordField('newPassword', value)} secureTextEntry />
        <Field label="Confirm New Password" value={passwordForm.confirmPassword} onChangeText={(value) => setPasswordField('confirmPassword', value)} secureTextEntry />
        <Button
          label={saving ? 'Updating…' : 'Update Password'}
          icon={icons.lock}
          disabled={saving}
          onPress={() => {
            if (passwordForm.newPassword !== passwordForm.confirmPassword) {
              notify('New passwords do not match.', 'error');
              return;
            }
            if (passwordForm.newPassword.length < 6) {
              notify('Password must be at least 6 characters.', 'error');
              return;
            }
            void saveAction(async () => {
              await studentApi('/student/change-password', token!, {
                method: 'POST',
                body: jsonBody({ currentPassword: passwordForm.currentPassword, newPassword: passwordForm.newPassword }),
              });
              setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            }, 'Password changed successfully.');
          }}
        />
      </Card>
    </>
  );

  const bodyForSection = () => {
    if (loading && token) {
      return (
        <View style={{ gap: 14 }}>
          <Card>
            <View style={{ gap: 10, paddingVertical: 10 }}>
              <Skeleton width="60%" height={22} />
              <Skeleton width="85%" height={13} />
              <Skeleton width="45%" height={13} />
            </View>
          </Card>
          <View style={styles.statsGrid}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} width="47.5%" height={86} radius={18} />
            ))}
          </View>
          <Card>
            <SkeletonCard />
            <SkeletonCard />
          </Card>
        </View>
      );
    }
    switch (section) {
      case 'dashboard': return renderDashboard();
      case 'assignments': return renderAssignments();
      case 'grades': return renderGrades();
      case 'exams': return renderExams();
      case 'attendance': return renderAttendance();
      case 'lesson-plans': return renderLessonPlans();
      case 'conduct': return renderConduct();
      case 'messages': return renderMessages();
      case 'notifications': return renderNotifications();
      case 'notes': return renderNotes();
      case 'profile': return renderProfile();
      default: return <EmptyState icon={icons.inbox} title="Unavailable" message="This student section is not available yet." />;
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <LinearGradient colors={colors.headerGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open student menu"
          onPress={() => setMenuOpen(true)}
          style={styles.headerIconButton}>
          <Icon {...icons.menu} size={19} color="#FFFFFF" />
        </Pressable>
        <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={styles.headerLogo} />
        <View style={styles.headerTitle}>
          <Text numberOfLines={1} style={styles.headerSchool}>Yekatit 25/67</Text>
          <Text numberOfLines={1} style={styles.headerSection}>{sectionInfo.title}</Text>
        </View>
        <Pressable
          onPress={() => navigate('profile')}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          style={styles.headerAvatarButton}>
          <Avatar name={studentName} size={30} />
        </Pressable>
        <Pressable
          onPress={() => navigate('notifications')}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={styles.headerIconButton}>
          <Icon {...icons.bell} size={18} color="#FFFFFF" />
          {unreadNotifications.length ? (
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>{unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          onPress={toggleTheme}
          accessibilityRole="button"
          accessibilityLabel={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          style={styles.headerIconButton}>
          <Icon {...(mode === 'dark' ? icons.sun : icons.moon)} size={17} color="#FFFFFF" />
        </Pressable>
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}>
        {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}
        {bodyForSection()}
      </ScrollView>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerOverlay}>
          <SafeAreaView edges={['top', 'bottom']} style={[styles.drawer, { backgroundColor: '#0F5257' }]}>
            <LinearGradient
              colors={['#0C3B40', '#0F5257', '#0F5257']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.drawerHeader}>
              <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={styles.drawerLogo} />
              <View style={styles.flex}>
                <Text style={styles.drawerSchool}>የካቲት 25/67</Text>
                <Text style={styles.drawerRole}>Smart School Connect</Text>
              </View>
              <Pressable onPress={() => setMenuOpen(false)} style={styles.drawerClose} accessibilityLabel="Close menu">
                <Icon {...icons.close} size={17} color="#FFFFFF" />
              </Pressable>
            </View>

            <ScrollView style={styles.drawerNav} showsVerticalScrollIndicator={false}>
              {navGroups.map((group) => {
                const items = navigation.filter((item) => item.group === group);
                if (!items.length) return null;
                return (
                  <View key={group} style={styles.drawerGroup}>
                    <Text style={styles.drawerGroupLabel}>{group}</Text>
                    {items.map((item) => {
                      const active = section === item.id;
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => navigate(item.id)}
                          style={({ pressed }) => [
                            styles.drawerItem,
                            active && { backgroundColor: 'rgba(255,255,255,0.14)' },
                            pressed && { backgroundColor: 'rgba(255,255,255,0.1)' },
                          ]}>
                          <View style={[styles.drawerItemIconWrap, active && { backgroundColor: 'rgba(244,185,66,0.2)' }]}>
                            <Icon {...item.icon} size={17} color={active ? '#F4B942' : '#CFE3E4'} />
                          </View>
                          <Text style={[styles.drawerItemText, active && { color: '#F4B942', fontWeight: '700' }]}>{item.title}</Text>
                          {active ? <Text style={styles.drawerItemArrow}>›</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>

            <View style={[styles.drawerFooter, { borderTopColor: 'rgba(255,255,255,0.12)' }]}>
              <View style={styles.drawerProfile}>
                <Avatar name={studentName} size={40} />
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={styles.drawerUser}>{studentName}</Text>
                  <Text numberOfLines={1} style={styles.drawerEmail}>{profile?.student_number || profile?.class || 'STUDENT'}</Text>
                </View>
                <Pressable
                  onPress={() => void signOutStudent()}
                  style={styles.drawerLogoutButton}
                  accessibilityRole="button"
                  accessibilityLabel="Sign out">
                  <Icon {...icons.logout} size={17} color="#F4B942" />
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
          <Pressable style={styles.drawerBackdrop} onPress={() => setMenuOpen(false)} accessibilityLabel="Close menu" />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function QuickTile({
  icon,
  tint,
  label,
  subtitle,
  onPress,
}: {
  icon: IconName;
  tint: 'primary' | 'gold' | 'success' | 'info';
  label: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useStudentTheme();
  const tints = {
    primary: { bg: colors.primarySoft, fg: colors.mode === 'dark' ? colors.primary : colors.primaryDeep },
    gold: { bg: colors.goldSoft, fg: colors.mode === 'dark' ? colors.gold : '#B07E10' },
    success: { bg: colors.successSoft, fg: colors.success },
    info: { bg: colors.infoSoft, fg: colors.info },
  }[tint];
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        baseStyles.quickTile,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={[baseStyles.quickTileIcon, { backgroundColor: tints.bg }]}>
        <Icon {...icon} size={18} color={tints.fg} />
      </View>
      <Text style={[baseStyles.quickTileLabel, { color: colors.text }]} numberOfLines={1}>{label}</Text>
      <Text style={[baseStyles.quickTileSubtitle, { color: colors.muted }]} numberOfLines={1}>{subtitle}</Text>
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  header: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  headerAvatarButton: { borderRadius: 15, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)' },
  headerBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#F4B942',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  headerBadgeText: { color: '#1B2A4A', fontSize: 9, fontWeight: '800' },
  headerLogo: { width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.15)' },
  headerTitle: { flex: 1, minWidth: 0 },
  headerSchool: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  headerSection: { color: '#F4B942', fontSize: 10.5, fontWeight: '600', marginTop: 1 },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 860, alignSelf: 'center', padding: 16, paddingBottom: 44, gap: 14 },

  heroCard: { borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  heroOrbTop: {
    position: 'absolute',
    top: -70,
    right: -50,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  heroOrbBottom: {
    position: 'absolute',
    bottom: -60,
    left: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(244,185,66,0.12)',
  },
  heroContent: { padding: 20 },
  heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroBadgeWrap: { width: 106, height: 106 },
  heroIllustration: {
    width: 106,
    height: 106,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroAvatarRing: {
    position: 'absolute',
    bottom: -8,
    right: -8,
    borderRadius: 27,
    padding: 3,
    backgroundColor: '#0F2E44',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  heroEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  heroEyebrowDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#F4B942' },
  heroEyebrowText: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  heroTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', letterSpacing: -0.4 },
  heroSubtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, marginTop: 5, lineHeight: 17 },
  heroStatsRow: { flexDirection: 'row', gap: 8, marginTop: 18 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  heroButtonPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#F4B942',
    borderRadius: 14,
    paddingVertical: 12,
  },
  heroButtonPrimaryText: { color: '#1B2A4A', fontSize: 13.5, fontWeight: '800' },
  heroButtonGhost: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 14,
    paddingVertical: 12,
  },
  heroButtonGhostText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },

  gradeHeroCard: { borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  gradeHeroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  gradeHeroEyebrow: { color: 'rgba(255,255,255,0.7)', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.4, marginBottom: 6 },
  gradeHeroGpa: { color: '#FFFFFF', fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  gradeHeroSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 4 },
  gradeHeroBadge: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeHeroTrack: { height: 8, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden', marginTop: 16 },
  gradeHeroFill: { height: '100%', borderRadius: 5, backgroundColor: '#F4B942' },

  examDateBlock: {
    width: 46,
    height: 52,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  examDateDay: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  examDateMonth: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8, marginTop: 1 },
  transcriptHead: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  transcriptName: { color: '#17233D', fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  verifyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: 130,
  },
  verifyChipText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickTile: {
    width: '48.5%',
    flexGrow: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 2,
  },
  quickTileIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  quickTileLabel: { fontSize: 13.5, fontWeight: '800' },
  quickTileSubtitle: { fontSize: 11, marginTop: 1 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#17233D' },
  itemMeta: { color: '#5C6B87', fontSize: 12, lineHeight: 17, marginTop: 2 },
  bodyText: { color: '#3E4C66', fontSize: 13, lineHeight: 20, marginTop: 8 },
  linkText: { color: '#0F5257', fontSize: 12.5, fontWeight: '700' },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  duePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  dueText: { fontSize: 11, fontWeight: '700' },
  itemIconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  announceIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  expandedBox: { marginTop: 14, borderTopWidth: 1, paddingTop: 14, gap: 8 },
  submissionBox: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 6 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  fileChipText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#3E4C66' },

  nextPlanCard: { borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  nextPlanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: '#F4B942',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  nextPlanBadgeText: { color: '#1B2A4A', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  nextPlanTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  nextPlanMeta: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 5 },
  detailBlock: { borderLeftWidth: 3, borderRadius: 4, paddingLeft: 12, marginTop: 12, gap: 4 },
  detailLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: '#0F5257' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  weekDay: { alignItems: 'center', gap: 7, flex: 1 },
  weekDayLabel: { fontSize: 10, fontWeight: '800' },
  weekDot: { width: 14, height: 14, borderRadius: 7 },
  weekDayNum: { fontSize: 10, fontWeight: '700' },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  attendanceHero: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  attendanceRate: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  notificationCard: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 10 },
  unreadDot: { width: 9, height: 9, borderRadius: 5 },

  profileHero: { alignItems: 'center', paddingVertical: 12, gap: 6 },
  profileName: { fontSize: 19, fontWeight: '800', marginTop: 8, letterSpacing: -0.3 },

  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E4E9F2' },
  chatListTime: { fontSize: 11, fontWeight: '700' },
  unreadBadge: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  unreadBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  bubbleMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5, marginTop: 4 },
  tickText: { fontSize: 11, fontWeight: '800', letterSpacing: -1 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 4 },
  chatBack: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  chatScroll: { maxHeight: 380, flexGrow: 0 },
  chatContent: { gap: 9, paddingVertical: 10, paddingHorizontal: 14 },
  messageBubbleWrap: { alignItems: 'flex-start' },
  messageBubbleWrapMine: { alignItems: 'flex-end' },
  messageBubble: { maxWidth: '84%', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9 },
  messageTextMine: { color: '#FFFFFF', fontSize: 13.5, lineHeight: 20 },
  messageTime: { fontSize: 10, marginTop: 5 },
  messageTimeMine: { color: 'rgba(255,255,255,0.7)', fontSize: 10, marginTop: 5 },
  attachmentPreview: { borderRadius: 14, borderWidth: 1, padding: 11, marginBottom: 10, marginHorizontal: 14 },
  messageComposer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingHorizontal: 14, borderTopWidth: StyleSheet.hairlineWidth },
  attachButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  messageInput: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, fontSize: 14 },
  sendButton: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },

  drawerOverlay: { flex: 1, flexDirection: 'row' },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  drawer: { width: '55%', maxWidth: 280, borderRightWidth: 1, borderRightColor: '#0C4246' },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.16)' },
  drawerLogo: { width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.15)' },
  drawerSchool: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  drawerRole: { color: '#F4B942', fontSize: 10.5, fontWeight: '700', letterSpacing: 1.1, marginTop: 3 },
  drawerClose: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  drawerNav: { flex: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
  drawerGroup: { marginBottom: 10 },
  drawerGroupLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', paddingHorizontal: 10, marginBottom: 6, marginTop: 6 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 9, marginBottom: 2 },
  drawerItemIconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  drawerItemText: { flex: 1, color: '#CFE3E4', fontSize: 13.5, fontWeight: '500' },
  drawerItemArrow: { color: '#F4B942', fontSize: 18, fontWeight: '700' },
  drawerFooter: { paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  drawerProfile: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  drawerUser: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  drawerEmail: { color: '#CFE3E4', fontSize: 11, marginTop: 2 },
  drawerLogoutButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
});
