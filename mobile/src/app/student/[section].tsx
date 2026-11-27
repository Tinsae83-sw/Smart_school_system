import { useCallback, useEffect, useState, type PropsWithChildren } from 'react';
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
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStudentAuth } from '@/contexts/student-auth';
import { API_BASE, jsonBody, StudentApiError, studentApi } from '@/lib/student-api';

type Row = Record<string, any>;
type Notice = { text: string; tone: 'success' | 'error' | 'info' };

const navigation = [
  { id: 'dashboard', title: 'Dashboard', icon: '▦' },
  { id: 'assignments', title: 'Assignments', icon: '▧' },
  { id: 'grades', title: 'Grades & Transcript', icon: '▥' },
  { id: 'exams', title: 'Exams', icon: '▣' },
  { id: 'attendance', title: 'Attendance', icon: '✓' },
  { id: 'lesson-plans', title: 'Lesson Plans', icon: '▤' },
  { id: 'conduct', title: 'Conduct', icon: '◇' },
  { id: 'messages', title: 'Messages', icon: '✉' },
  { id: 'notifications', title: 'Notifications', icon: '♧' },
  { id: 'notes', title: 'Notes & Books', icon: '▨' },
  { id: 'profile', title: 'Profile', icon: '●' },
];

const noteTabs = ['notes', 'materials', 'books', 'history'] as const;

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

function statusStyle(status: unknown) {
  const value = String(status || '').toUpperCase();
  if (['PRESENT', 'GRADED', 'COMPLETED', 'SUBMITTED', 'A', 'A+', 'A-', 'B+', 'B', 'B-', 'OPEN', 'PUBLISHED'].includes(value)) {
    return { backgroundColor: '#E6F0F0', color: '#0F5257', borderColor: '#B9D2D3' };
  }
  if (['ABSENT', 'CLOSED', 'FAILED', 'F', 'C-', 'C', 'OVERDUE'].includes(value)) {
    return { backgroundColor: '#FEF2F2', color: '#B91C1C', borderColor: '#FECACA' };
  }
  if (['LATE', 'PENDING', 'DRAFT', 'SCHEDULED', 'MEDIUM', 'HIGH'].includes(value)) {
    return { backgroundColor: '#FEF9E8', color: '#926F28', borderColor: '#F9D57F' };
  }
  return { backgroundColor: '#F0F2F6', color: '#46536E', borderColor: '#CDD4E0' };
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'email-address' | 'phone-pad';
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor="#9AA4B8"
        multiline={multiline}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[styles.input, multiline && styles.multilineInput]}
      />
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        secondary ? styles.secondaryButton : styles.primaryButton,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}>
      <Text style={secondary ? styles.secondaryButtonText : styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

function Panel({ children }: PropsWithChildren) {
  return <View style={styles.panel}>{children}</View>;
}

function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>▤</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function Chips({
  options,
  selected,
  onSelect,
}: {
  options: { id: string | number; label: string }[];
  selected: string | number;
  onSelect: (id: string | number) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {options.map((option) => (
        <Pressable
          key={String(option.id)}
          onPress={() => onSelect(option.id)}
          style={[styles.chip, String(selected) === String(option.id) && styles.chipSelected]}>
          <Text style={[styles.chipText, String(selected) === String(option.id) && styles.chipTextSelected]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Badge({ value }: { value: unknown }) {
  const style = statusStyle(value);
  return (
    <View style={[styles.badge, { backgroundColor: style.backgroundColor, borderColor: style.borderColor }]}>
      <Text style={[styles.badgeText, { color: style.color }]}>{displayValue(value)}</Text>
    </View>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: unknown; icon: string; color: string }) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIconWrap, { backgroundColor: `${color}18` }]}>
        <Text style={[styles.statIcon, { color }]}>{icon}</Text>
      </View>
      <Text style={styles.statValue}>{displayValue(value)}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function QuickAction({ label, subtitle, icon, color, onPress }: { label: string; subtitle: string; icon: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.quickAction}>
      <View style={[styles.quickIconWrap, { backgroundColor: `${color}18` }]}>
        <Text style={[styles.quickIcon, { color }]}>{icon}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.quickLabel}>{label}</Text>
        <Text style={styles.quickSubtitle}>{subtitle}</Text>
      </View>
      <Text style={styles.quickChevron}>›</Text>
    </Pressable>
  );
}

export default function StudentSectionScreen() {
  const router = useRouter();
  const { section: rawSection } = useLocalSearchParams<{ section: string }>();
  const section = Array.isArray(rawSection) ? rawSection[0] : rawSection || 'dashboard';
  const { token, loading: authLoading, signOut } = useStudentAuth();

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

  const renderDashboard = () => {
    const firstName = String(profile?.full_name || 'Student').split(' ')[0];
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return (
      <>
        <Panel>
          <Text style={styles.heroTitle}>{greeting}, {firstName}!</Text>
          <Text style={styles.heroText}>Here is what is happening with your studies today.</Text>
        </Panel>
        <View style={styles.statsGrid}>
          <StatCard label="Upcoming" value={upcomingAssignments.length} icon="▧" color="#926F28" />
          <StatCard label="Graded" value={recentGrades.filter((grade) => grade.score != null).length} icon="▥" color="#0F5257" />
          <StatCard label="Attendance" value={`${dashboardAttendance.percentage ?? attendanceRate}%`} icon="✓" color="#1B2A4A" />
          <StatCard label="Alerts" value={unreadNotifications.length} icon="♧" color="#1B2A4A" />
        </View>
        <View style={styles.twoColumn}>
          <Panel>
            <Text style={styles.panelTitle}>Upcoming Deadlines</Text>
            {upcomingAssignments.length ? upcomingAssignments.slice(0, 5).map((assignment, index) => (
              <View key={assignment.assignment_id || index} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(assignment.title)}</Text>
                    <Text style={styles.muted}>{displayValue(assignment.subject || assignment.class_subject?.subject?.subject_name)}</Text>
                  </View>
                  <Text style={styles.tealText}>{formatDate(assignment.due_date)}</Text>
                </View>
                {assignment.max_score ? <Text style={styles.muted}>{displayValue(assignment.max_score)} pts</Text> : null}
              </View>
            )) : <Empty text="No upcoming deadlines" />}
          </Panel>
          <Panel>
            <Text style={styles.panelTitle}>Recent Grades</Text>
            {recentGrades.length ? recentGrades.slice(0, 5).map((grade) => (
              <View key={grade.submission_id} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(grade.assignment_title)}</Text>
                    <Text style={styles.muted}>{displayValue(grade.subject)}</Text>
                  </View>
                  <Badge value={grade.grade || grade.score || 'Pending'} />
                </View>
                {grade.score != null ? <Text style={styles.muted}>{displayValue(grade.score)} pts</Text> : null}
              </View>
            )) : <Empty text="No graded submissions yet" />}
          </Panel>
        </View>
        <Panel>
          <Text style={styles.panelTitle}>Announcements</Text>
          {announcements.length ? announcements.map((announcement) => (
            <View key={announcement.announcement_id || announcement.id} style={styles.listCard}>
              <Text style={styles.rowTitle}>{displayValue(announcement.title)}</Text>
              <Text style={styles.bodyText}>{displayValue(announcement.body || announcement.content)}</Text>
              <Text style={styles.muted}>{formatDate(announcement.created_at)}</Text>
            </View>
          )) : <Empty text="No announcements available" />}
        </Panel>
        <Panel>
          <Text style={styles.panelTitle}>Attendance Summary</Text>
          <View style={styles.statsGrid}>
            <StatCard label="Present" value={dashboardAttendance.present ?? presentDays} icon="＋" color="#0F5257" />
            <StatCard label="Total" value={dashboardAttendance.total ?? attendanceRecords.length} icon="▦" color="#1B2A4A" />
            <StatCard label="Rate" value={`${dashboardAttendance.percentage ?? attendanceRate}%`} icon="✓" color="#1B2A4A" />
          </View>
        </Panel>
        <Panel>
          <Text style={styles.panelTitle}>Quick Actions</Text>
          <View style={styles.quickList}>
            <QuickAction label="Assignments" subtitle="View deadlines and submit work" icon="▧" color="#926F28" onPress={() => navigate('assignments')} />
            <QuickAction label="Grades" subtitle="Scores, GPA, and transcript" icon="▥" color="#0F5257" onPress={() => navigate('grades')} />
            <QuickAction label="Messages" subtitle="Contact teachers and staff" icon="✉" color="#1B2A4A" onPress={() => navigate('messages')} />
            <QuickAction label="Notes" subtitle="Notes, materials, and books" icon="▨" color="#1B2A4A" onPress={() => navigate('notes')} />
          </View>
        </Panel>
      </>
    );
  };

  const renderAssignments = () => (
    <>
      <Chips
        options={[
          { id: 'all', label: 'All' },
          { id: 'open', label: 'Open' },
          { id: 'submitted', label: 'Submitted' },
          { id: 'graded', label: 'Graded' },
        ]}
        selected={assignmentFilter}
        onSelect={(id) => setAssignmentFilter(String(id))}
      />
      <Panel>
        <Text style={styles.panelTitle}>Assignments</Text>
        {filteredAssignments.length ? filteredAssignments.map((assignment) => {
          const assignmentId = Number(assignment.assignment_id || assignment.id);
          const expanded = expandedAssignmentId === assignmentId;
          const submission = assignment.submission;
          const canSubmit = String(assignment.status || submission?.status || '').toUpperCase() !== 'GRADED';
          return (
            <Pressable key={assignmentId} onPress={() => setExpandedAssignmentId(expanded ? null : assignmentId)} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(assignment.title)}</Text>
                  <Text style={styles.muted}>{displayValue(assignment.subject || assignment.class_subject?.subject?.subject_name)} · Due {formatDate(assignment.due_date)}</Text>
                </View>
                <Badge value={assignment.status || submission?.status || 'OPEN'} />
              </View>
              {expanded ? (
                <View style={styles.assignmentDetails}>
                  {assignment.description ? <Text style={styles.bodyText}>{displayValue(assignment.description)}</Text> : null}
                  {assignment.max_score ? <Text style={styles.muted}>Max score: {displayValue(assignment.max_score)}</Text> : null}
                  {submission ? (
                    <View style={styles.submissionBox}>
                      <Text style={styles.rowTitle}>Submission</Text>
                      <Text style={styles.bodyText}>Submitted {formatDateTime(submission.submitted_at)}{submission.is_late ? ' (Late)' : ''}</Text>
                      {submission.file_url ? <Text style={styles.tealText}>File: {displayValue(submission.file_url)}</Text> : null}
                      {submission.score != null ? <Text style={styles.rowTitle}>Grade: {displayValue(submission.score)}/{displayValue(assignment.max_score)} {submission.grade ? `(${submission.grade})` : ''}</Text> : null}
                      {submission.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(submission.feedback)}</Text> : null}
                    </View>
                  ) : null}
                  {canSubmit ? (
                    <View style={styles.submitBox}>
                      <PrimaryButton label="Choose file" secondary onPress={() => void selectDocument(false, true)} />
                      {assignmentFile && assignmentFileId === assignmentId ? (
                        <Text style={styles.muted}>Selected: {assignmentFile.name}</Text>
                      ) : null}
                      <PrimaryButton
                        label="Submit assignment"
                        disabled={saving || !assignmentFile || assignmentFileId !== assignmentId}
                        onPress={() => void saveAction(async () => {
                          await submitAssignmentFile(assignmentId, assignmentFile!);
                          setAssignmentFile(null);
                          setAssignmentFileId(null);
                        }, 'Assignment submitted.')}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        }) : <Empty text="No assignments available for this filter." />}
      </Panel>
    </>
  );

  const renderGrades = () => (
    <>
      <Chips
        options={[
          { id: 'grades', label: 'Grades' },
          { id: 'marks', label: 'Marks' },
          { id: 'transcript', label: 'Transcript' },
        ]}
        selected={gradeTab}
        onSelect={(id) => setGradeTab(id as 'grades' | 'marks' | 'transcript')}
      />
      {gradeTab !== 'transcript' ? (
        <>
          <View style={styles.statsGrid}>
            <StatCard label="GPA" value={displayValue(data?.gpa)} icon="▥" color="#0F5257" />
            <StatCard label="Average" value={displayValue(data?.overall_average ?? secondary?.performance?.average_score)} icon="%" color="#1B2A4A" />
            <StatCard label="Rank" value={data?.class_rank ? `${data.class_rank}/${data.total_students_in_class || '—'}` : '—'} icon="♧" color="#1B2A4A" />
            <StatCard label="Standing" value={data?.academic_standing || secondary?.performance?.risk_level || '—'} icon="✓" color="#926F28" />
          </View>
          {secondary?.performance ? (
            <Panel>
              <Text style={styles.panelTitle}>Performance</Text>
              <Text style={styles.bodyText}>Predicted grade: <Text style={styles.tealText}>{displayValue(secondary.performance.predicted_grade)}</Text></Text>
              <Text style={styles.bodyText}>Risk level: <Text style={styles.tealText}>{displayValue(secondary.performance.risk_level)}</Text></Text>
              <Text style={styles.bodyText}>{displayValue(secondary.performance.recommendation)}</Text>
            </Panel>
          ) : null}
        </>
      ) : null}
      {gradeTab === 'grades' ? (
        <Panel>
          <Text style={styles.panelTitle}>Assignment Grades</Text>
          {gradeSubmissions.length ? gradeSubmissions.map((submission) => (
            <View key={submission.submission_id} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(submission.assignment_title)}</Text>
                  <Text style={styles.muted}>{displayValue(submission.subject)} · {displayValue(submission.teacher_name)}</Text>
                </View>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreValue}>{submission.score ?? '—'}</Text>
                  <Text style={styles.scoreGrade}>{submission.grade || '—'}</Text>
                </View>
              </View>
              {submission.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(submission.feedback)}</Text> : null}
            </View>
          )) : <Empty text="No assignment grades recorded yet." />}
        </Panel>
      ) : null}
      {gradeTab === 'marks' ? (
        <Panel>
          <Text style={styles.panelTitle}>Student Marks</Text>
          {studentMarks.length ? studentMarks.map((mark, index) => (
            <View key={`${mark.mark_id || mark.subject}-${index}`} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(mark.subject)}</Text>
                  <Text style={styles.muted}>{displayValue(mark.class_name)} · {displayValue(mark.type)} · {displayValue(mark.teacher_name)}</Text>
                </View>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreValue}>{displayValue(mark.score)}</Text>
                  <Text style={styles.scoreGrade}>{displayValue(mark.letter_grade)}</Text>
                </View>
              </View>
              <Text style={styles.muted}>Graded {formatDateTime(mark.graded_at)}</Text>
            </View>
          )) : <Empty text="No student marks recorded yet." />}
        </Panel>
      ) : null}
      {gradeTab === 'transcript' ? (
        <>
          <Panel>
            <Text style={styles.panelTitle}>Transcript Summary</Text>
            <Text style={styles.bodyText}>Student: <Text style={styles.tealText}>{displayValue(transcript.student?.name)}</Text></Text>
            <Text style={styles.bodyText}>Class: {displayValue(transcript.student?.class)} · {displayValue(transcript.student?.grade_level)}</Text>
            <View style={styles.statsGrid}>
              <StatCard label="Cumulative GPA" value={displayValue(transcript.academic_summary?.cumulative_gpa)} icon="▥" color="#0F5257" />
              <StatCard label="Credits" value={displayValue(transcript.academic_summary?.total_credit_hours)} icon="▦" color="#1B2A4A" />
              <StatCard label="Rank" value={transcript.academic_summary?.class_rank ? `${transcript.academic_summary.class_rank}/${transcript.academic_summary.total_class_students || '—'}` : '—'} icon="♧" color="#1B2A4A" />
              <StatCard label="Standing" value={displayValue(transcript.academic_summary?.academic_standing)} icon="✓" color="#926F28" />
            </View>
            <Text style={styles.muted}>Verification: {displayValue(transcript.verification_code)}</Text>
          </Panel>
          <Panel>
            <Text style={styles.panelTitle}>Subjects</Text>
            {transcriptSubjects.length ? transcriptSubjects.map((subject) => (
              <View key={subject.subject_id || subject.subject_name} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(subject.subject_name)}</Text>
                    <Text style={styles.muted}>{displayValue(subject.subject_code)} · {displayValue(subject.teacher_name)} · {displayValue(subject.credit_hour)} credits</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreValue}>{displayValue(subject.final_score)}</Text>
                    <Text style={styles.scoreGrade}>{displayValue(subject.letter_grade)}</Text>
                  </View>
                </View>
                <Text style={styles.muted}>GPA points: {displayValue(subject.grade_points)} · Earned: {displayValue(subject.earned_points)}</Text>
              </View>
            )) : <Empty text="No transcript subjects available." />}
          </Panel>
        </>
      ) : null}
    </>
  );

  const renderExams = () => (
    <>
      <Panel>
        <Text style={styles.panelTitle}>Exam Schedule</Text>
        {examSchedule.length ? examSchedule.map((exam, index) => (
          <View key={exam.exam_id || exam.id || index} style={styles.listCard}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{displayValue(exam.title || exam.exam_title || exam.subject)}</Text>
                <Text style={styles.muted}>{displayValue(exam.subject || exam.class_name)} · {displayValue(exam.exam_date || exam.date || exam.scheduled_at)}</Text>
              </View>
              <Badge value={exam.status || 'SCHEDULED'} />
            </View>
            {exam.venue || exam.room ? <Text style={styles.muted}>Venue: {displayValue(exam.venue || exam.room)}</Text> : null}
            {exam.duration ? <Text style={styles.muted}>Duration: {displayValue(exam.duration)}</Text> : null}
          </View>
        )) : <Empty text="No exam schedule available." />}
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Exam Results</Text>
        {examResults.length ? examResults.map((result, index) => (
          <View key={result.result_id || result.exam_id || index} style={styles.listCard}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{displayValue(result.title || result.exam_title || result.subject)}</Text>
                <Text style={styles.muted}>{displayValue(result.subject || result.class_name)} · {formatDate(result.exam_date || result.date)}</Text>
              </View>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreValue}>{displayValue(result.score ?? result.marks)}</Text>
                <Text style={styles.scoreGrade}>{displayValue(result.grade || result.letter_grade)}</Text>
              </View>
            </View>
            {result.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(result.feedback)}</Text> : null}
          </View>
        )) : <Empty text="No exam results available." />}
      </Panel>
    </>
  );

  const renderAttendance = () => (
    <>
      <View style={styles.statsGrid}>
        <StatCard label="Overall Rate" value={`${attendanceRate}%`} icon="✓" color="#0F5257" />
        <StatCard label="Present" value={presentDays} icon="＋" color="#1B2A4A" />
        <StatCard label="Absent" value={absentDays} icon="×" color="#B91C1C" />
        <StatCard label="Late" value={lateDays} icon="◷" color="#926F28" />
      </View>
      <Chips
        options={[{ id: 'daily', label: 'Daily Record' }, { id: 'summary', label: 'Monthly Summary' }]}
        selected={attendanceView}
        onSelect={(id) => setAttendanceView(id as 'daily' | 'summary')}
      />
      <Panel>
        <Text style={styles.panelTitle}>{attendanceView === 'daily' ? 'Daily Attendance' : 'Monthly Summary'}</Text>
        {attendanceView === 'daily' ? (
          attendanceRecords.length ? attendanceRecords.map((item, index) => (
            <View key={`${item.attendance_id}-${item.date}-${index}`} style={styles.listRow}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{formatDate(item.date)}</Text>
                {item.remark && String(item.remark).toLowerCase() !== 'none' ? <Text style={styles.muted}>Remark: {displayValue(item.remark)}</Text> : null}
              </View>
              <Badge value={item.status} />
            </View>
          )) : <Empty text="No attendance records available." />
        ) : (
          asArray<Row>(secondary?.summary).length ? asArray<Row>(secondary?.summary).map((month) => (
            <View key={month.month} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.rowTitle}>{displayValue(month.month)}</Text>
                <Badge value={`${month.percentage}%`} />
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.min(Number(month.percentage) || 0, 100)}%` }]} />
              </View>
              <View style={styles.monthStats}>
                <Text style={styles.muted}>Present {displayValue(month.present)}</Text>
                <Text style={styles.muted}>Absent {displayValue(month.absent)}</Text>
                <Text style={styles.muted}>Late {displayValue(month.late)}</Text>
              </View>
            </View>
          )) : <Empty text="No attendance summary available." />
        )}
      </Panel>
    </>
  );

  const renderLessonPlans = () => (
    <Panel>
      <Text style={styles.panelTitle}>Lesson Plans</Text>
      {records.length ? records.map((plan, index) => (
        <View key={plan.lesson_plan_id || plan.id || index} style={styles.listCard}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{displayValue(plan.title || plan.topic || plan.subject)}</Text>
              <Text style={styles.muted}>{displayValue(plan.subject || plan.class_name)} · {displayValue(plan.teacher_name || plan.teacher?.user?.full_name)}</Text>
            </View>
            <Badge value={plan.status || 'PUBLISHED'} />
          </View>
          {plan.description ? <Text style={styles.bodyText}>{displayValue(plan.description)}</Text> : null}
          <Text style={styles.muted}>Date: {formatDate(plan.date || plan.scheduled_date || plan.created_at)}</Text>
          {plan.objectives ? <Text style={styles.bodyText}>Objectives: {displayValue(plan.objectives)}</Text> : null}
          {plan.activities ? <Text style={styles.bodyText}>Activities: {displayValue(plan.activities)}</Text> : null}
        </View>
      )) : <Empty text="No lesson plans available." />}
    </Panel>
  );

  const renderConduct = () => {
    const latest = records[0];
    return (
      <>
        <Panel>
          <Text style={styles.panelTitle}>Current Conduct</Text>
          {latest ? (
            <View style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(latest.term)} {displayValue(latest.academic_year)}</Text>
                  <Text style={styles.muted}>Graded {formatDateTime(latest.graded_at)}</Text>
                </View>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreValue}>{displayValue(latest.conduct || latest.grade)}</Text>
                  <Text style={styles.scoreGrade}>{displayValue(latest.rating)}/100</Text>
                </View>
              </View>
              {latest.notes ? <Text style={styles.bodyText}>{displayValue(latest.notes)}</Text> : null}
            </View>
          ) : <Empty text="No conduct grade recorded yet." />}
        </Panel>
        <Panel>
          <Text style={styles.panelTitle}>Conduct History</Text>
          {conductHistory.length ? conductHistory.map((item, index) => (
            <View key={item.conduct_id || index} style={styles.listRow}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{displayValue(item.term)} {displayValue(item.academic_year)}</Text>
                <Text style={styles.muted}>{formatDateTime(item.graded_at)}</Text>
              </View>
              <View style={styles.rowBetween}>
                <Badge value={item.grade || item.conduct} />
                <Text style={styles.tealText}>{displayValue(item.rating)}/100</Text>
              </View>
            </View>
          )) : <Empty text="No conduct history available." />}
        </Panel>
        <Panel>
          <Text style={styles.panelTitle}>Peer Evaluations</Text>
          {peerEvaluations.length ? peerEvaluations.map((evaluation) => {
            const results = asArray<Row>(evaluation.results);
            return (
              <View key={evaluation.evaluation_id} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(evaluation.title)}</Text>
                    <Text style={styles.muted}>Due {formatDate(evaluation.due_date)}</Text>
                  </View>
                  <Badge value={evaluation.status || (evaluation.released ? 'Released' : 'Pending')} />
                </View>
                {results.length ? results.map((result, index) => (
                  <View key={index} style={styles.submissionBox}>
                    <Text style={styles.rowTitle}>{displayValue(result.reviewee_name || result.reviewer_name)}</Text>
                    {result.score != null ? <Text style={styles.tealText}>Score: {displayValue(result.score)}/10</Text> : null}
                    {result.comments ? <Text style={styles.bodyText}>“{displayValue(result.comments)}”</Text> : null}
                  </View>
                )) : <Text style={styles.muted}>No peer evaluation results released yet.</Text>}
              </View>
            );
          }) : <Empty text="No peer evaluations available." />}
        </Panel>
      </>
    );
  };

  const renderMessages = () => (
    <Panel>
      <Text style={styles.panelTitle}>Messages</Text>
      {!selectedContact ? (
        contacts.length ? contacts.map((contact) => {
          const contactMessages = messages.filter((message) => Number(message.sender_id) === Number(contact.user_id) || Number(message.receiver_id) === Number(contact.user_id));
          const lastMessage = contactMessages[contactMessages.length - 1];
          const unread = contactMessages.some((message) => Number(message.sender_id) === Number(contact.user_id) && !message.is_read);
          return (
            <Pressable key={contact.user_id} onPress={() => setSelectedContact(contact)} style={styles.contactRow}>
              <View style={[styles.avatar, { backgroundColor: '#0F5257' }]}>
                <Text style={styles.avatarText}>{String(contact.full_name || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowTitle}>{displayValue(contact.full_name)}</Text>
                  {unread ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.muted}>{displayValue(contact.type || contact.role)} · {displayValue(contact.class_name || contact.subject)}</Text>
                <Text style={styles.muted}>{lastMessage ? displayValue(lastMessage.content || 'Attachment') : 'No messages yet'}</Text>
              </View>
            </Pressable>
          );
        }) : <Empty text="No contacts available." />
      ) : (
        <>
          <View style={styles.chatHeader}>
            <Pressable onPress={() => setSelectedContact(null)}><Text style={styles.tealText}>‹ Contacts</Text></Pressable>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{displayValue(selectedContact.full_name)}</Text>
              <Text style={styles.muted}>{displayValue(selectedContact.type || selectedContact.role)}</Text>
            </View>
          </View>
          <ScrollView style={styles.chatScroll} contentContainerStyle={styles.chatContent}>
            {contactMessages.length ? contactMessages.map((message) => {
              const mine = Number(message.sender_id) !== Number(selectedContact.user_id);
              const unreadIncoming = Number(message.sender_id) === Number(selectedContact.user_id) && !message.is_read;
              return (
                <View key={message.message_id} style={[styles.messageBubbleWrap, mine && styles.messageBubbleWrapMine]}>
                  <View style={[styles.messageBubble, mine ? styles.messageBubbleMine : styles.messageBubbleOther]}>
                    {message.content && message.content !== ' ' ? <Text style={mine ? styles.messageTextMine : styles.messageText}>{displayValue(message.content)}</Text> : null}
                    {message.attachment ? <Text style={mine ? styles.messageTextMine : styles.tealText}>Attachment: {displayValue(message.attachment)}</Text> : null}
                    <Text style={mine ? styles.messageTimeMine : styles.messageTime}>{formatDateTime(message.timestamp)}</Text>
                    {unreadIncoming ? (
                      <Pressable onPress={() => void saveAction(async () => {
                        await studentApi(`/student/messages/${message.message_id}/read`, token!, { method: 'PUT' });
                      }, 'Message marked as read.')}>
                        <Text style={styles.tealText}>Mark read</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            }) : <Empty text="No messages yet. Start the conversation." />}
          </ScrollView>
          {messageFile ? (
            <View style={styles.attachmentPreview}>
              <Text style={styles.muted}>Attachment: {messageFile.name}</Text>
              <Pressable onPress={() => setMessageFile(null)}><Text style={styles.noticeClose}>×</Text></Pressable>
            </View>
          ) : null}
          <View style={styles.messageComposer}>
            <Pressable onPress={() => void selectDocument(true)} style={styles.attachButton}><Text style={styles.attachIcon}>📎</Text></Pressable>
            <TextInput
              value={messageDraft}
              onChangeText={setMessageDraft}
              placeholder="Type a message"
              placeholderTextColor="#9AA4B8"
              style={styles.messageInput}
            />
            <PrimaryButton
              label="Send"
              disabled={saving || (!messageDraft.trim() && !messageFile)}
              onPress={() => void saveAction(async () => {
                let attachment: string | undefined;
                if (messageFile) attachment = await uploadMessageFile(messageFile);
                await studentApi('/student/messages', token!, {
                  method: 'POST',
                  body: jsonBody({ receiver_id: selectedContact.user_id, content: messageDraft.trim() || ' ', attachment }),
                });
                setMessageDraft('');
                setMessageFile(null);
              }, 'Message sent.')}
            />
          </View>
        </>
      )}
    </Panel>
  );

  const renderNotifications = () => {
    const unreadCount = unreadNotifications.length;
    return (
      <Panel>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.panelTitle}>Notifications</Text>
            <Text style={styles.muted}>{unreadCount} unread notification{unreadCount === 1 ? '' : 's'}</Text>
          </View>
          {unreadCount ? (
            <PrimaryButton
              label="Mark all read"
              secondary
              disabled={saving}
              onPress={() => void saveAction(async () => {
                for (const notification of unreadNotifications) {
                  await studentApi('/student/notifications/read', token!, {
                    method: 'POST',
                    body: jsonBody({ notificationId: notification.id }),
                  });
                }
              }, 'Notifications marked as read.')}
            />
          ) : null}
        </View>
        {filteredNotifications.length ? filteredNotifications.map((notification) => (
          <View key={notification.id} style={[styles.listCard, !notification.read && styles.unreadCard]}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowTitle}>{displayValue(notification.title)}</Text>
                  {!notification.read ? <View style={styles.unreadDot} /> : null}
                </View>
                <Text style={styles.bodyText}>{displayValue(notification.body)}</Text>
                <Text style={styles.muted}>{formatDateTime(notification.created_at)}</Text>
              </View>
              {!notification.read ? (
                <PrimaryButton
                  label="Read"
                  secondary
                  disabled={saving}
                  onPress={() => void saveAction(async () => {
                    await studentApi('/student/notifications/read', token!, {
                      method: 'POST',
                      body: jsonBody({ notificationId: notification.id }),
                    });
                  }, 'Notification marked as read.')}
                />
              ) : null}
            </View>
          </View>
        )) : <Empty text="No notifications yet" />}
      </Panel>
    );
  };

  const renderNotes = () => (
    <>
      <Chips
        options={noteTabs.map((tab) => ({ id: tab, label: tab === 'notes' ? 'Notes' : tab === 'materials' ? 'Materials' : tab === 'books' ? 'Books' : 'Reading History' }))}
        selected={noteTab}
        onSelect={(id) => setNoteTab(id as (typeof noteTabs)[number])}
      />
      {noteTab === 'notes' ? (
        <>
          <Panel>
            <Text style={styles.panelTitle}>Create Note</Text>
            <Field label="Title" value={noteForm.title} onChangeText={(value) => setNoteField('title', value)} />
            <Field label="Subject" value={noteForm.subject} onChangeText={(value) => setNoteField('subject', value)} />
            <Field label="Tags (comma separated)" value={noteForm.tags} onChangeText={(value) => setNoteField('tags', value)} />
            <Field label="Content" value={noteForm.content} onChangeText={(value) => setNoteField('content', value)} multiline />
            <PrimaryButton
              label="Save Note"
              disabled={saving || !noteForm.title.trim() || !noteForm.content.trim()}
              onPress={() => void saveAction(async () => {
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
              }, 'Note saved.')}
            />
          </Panel>
          <Panel>
            <Text style={styles.panelTitle}>My Notes</Text>
            {records.length ? records.map((note) => (
              <View key={note.note_id} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(note.title)}</Text>
                    <Text style={styles.muted}>{displayValue(note.subject)} · Updated {formatDateTime(note.updated_at)}</Text>
                  </View>
                  <PrimaryButton
                    label="Delete"
                    secondary
                    disabled={saving}
                    onPress={() => void saveAction(async () => {
                      await studentApi(`/student/notes/${note.note_id}`, token!, { method: 'DELETE' });
                    }, 'Note deleted.')}
                  />
                </View>
                <Text style={styles.bodyText}>{displayValue(note.content)}</Text>
                {note.tags?.length ? <Text style={styles.muted}>Tags: {noteTags(note.tags)}</Text> : null}
              </View>
            )) : <Empty text="No notes yet." />}
          </Panel>
        </>
      ) : null}
      {noteTab === 'materials' ? (
        <Panel>
          <Text style={styles.panelTitle}>Course Materials</Text>
          {materials.length ? materials.map((material) => (
            <View key={material.material_id} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(material.title)}</Text>
                  <Text style={styles.muted}>{displayValue(material.subject_name)} · {displayValue(material.class_name)} · {displayValue(material.category)}</Text>
                </View>
                <Badge value={material.file_type || 'FILE'} />
              </View>
              {material.description ? <Text style={styles.bodyText}>{displayValue(material.description)}</Text> : null}
              {material.file_url ? <Text style={styles.tealText}>File: {displayValue(material.file_url)}</Text> : null}
              <Text style={styles.muted}>Uploaded {formatDateTime(material.uploaded_at)}</Text>
            </View>
          )) : <Empty text="No materials available." />}
        </Panel>
      ) : null}
      {noteTab === 'books' ? (
        <Panel>
          <Text style={styles.panelTitle}>AI Books</Text>
          {books.length ? books.map((book) => (
            <View key={book.book_id} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(book.title)}</Text>
                  <Text style={styles.muted}>{displayValue(book.subject_name)} · {displayValue(book.author)} · Grade {displayValue(book.grade_level)}</Text>
                </View>
                <Badge value="Book" />
              </View>
              {book.description ? <Text style={styles.bodyText}>{displayValue(book.description)}</Text> : null}
              <PrimaryButton
                label="Mark as read"
                secondary
                disabled={saving}
                onPress={() => void saveAction(async () => {
                  await studentApi(`/student/books/${book.book_id}/access`, token!, { method: 'POST' });
                }, 'Book access recorded.')}
              />
            </View>
          )) : <Empty text="No books available." />}
        </Panel>
      ) : null}
      {noteTab === 'history' ? (
        <Panel>
          <Text style={styles.panelTitle}>Reading History</Text>
          {accessLog.length ? accessLog.map((entry) => (
            <View key={entry.access_id} style={styles.listCard}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{displayValue(entry.book?.title)}</Text>
                  <Text style={styles.muted}>{displayValue(entry.book?.subject_name)} · Page {displayValue(entry.current_page)} · {displayValue(entry.completion_percentage)}%</Text>
                </View>
                <Text style={styles.muted}>{formatDateTime(entry.accessed_at)}</Text>
              </View>
            </View>
          )) : <Empty text="No reading history yet." />}
        </Panel>
      ) : null}
    </>
  );

  const renderProfile = () => (
    <>
      <Panel>
        <View style={styles.profileHero}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>{String(profile?.full_name || 'S').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.profileName}>{displayValue(profile?.full_name || 'Student')}</Text>
          <Text style={styles.muted}>{displayValue(profile?.email)}</Text>
          <View style={styles.rowBetween}>
            <Badge value={profile?.class || 'Student'} />
            <Text style={styles.muted}>{displayValue(profile?.student_number)}</Text>
          </View>
        </View>
        <Field label="Full Name" value={profileForm.full_name} onChangeText={(value) => setProfileField('full_name', value)} />
        <Field label="Phone Number" value={profileForm.phone_number} onChangeText={(value) => setProfileField('phone_number', value)} keyboardType="phone-pad" />
        <PrimaryButton
          label="Save Profile"
          disabled={saving}
          onPress={() => void saveAction(async () => {
            const updated = await studentApi<Row>('/student/profile', token!, {
              method: 'PUT',
              body: jsonBody(profileForm),
            });
            setProfile((current) => ({ ...(current || {}), ...updated }));
          }, 'Profile updated successfully.')}
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Student Information</Text>
        <View style={styles.listRow}><Text style={styles.muted}>Student Number</Text><Text style={styles.rowTitle}>{displayValue(profile?.student_number)}</Text></View>
        <View style={styles.listRow}><Text style={styles.muted}>Class</Text><Text style={styles.rowTitle}>{displayValue(profile?.class)}</Text></View>
        <View style={styles.listRow}><Text style={styles.muted}>Email</Text><Text style={styles.rowTitle}>{displayValue(profile?.email)}</Text></View>
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Change Password</Text>
        <Field label="Current Password" value={passwordForm.currentPassword} onChangeText={(value) => setPasswordField('currentPassword', value)} secureTextEntry />
        <Field label="New Password" value={passwordForm.newPassword} onChangeText={(value) => setPasswordField('newPassword', value)} secureTextEntry />
        <Field label="Confirm New Password" value={passwordForm.confirmPassword} onChangeText={(value) => setPasswordField('confirmPassword', value)} secureTextEntry />
        <PrimaryButton
          label="Update Password"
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
      </Panel>
    </>
  );

  const bodyForSection = () => {
    if (loading && token) {
      return (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0F5257" />
          <Text style={styles.muted}>Loading student portal…</Text>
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
      default: return <Empty text="This student section is not available yet." />;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open student menu" onPress={() => setMenuOpen(true)} style={styles.menuButton}>
          <Text style={styles.menuIcon}>☰</Text>
        </Pressable>
        <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={styles.headerLogo} />
        <View style={styles.headerTitle}>
          <Text numberOfLines={1} style={styles.headerSchool}>Yekatit 25/67</Text>
          <Text numberOfLines={1} style={styles.headerSection}>{sectionInfo.title}</Text>
        </View>
        <Pressable onPress={refresh} accessibilityRole="button" accessibilityLabel="Refresh screen" style={styles.refreshButton}>
          <Text style={styles.refreshIcon}>↻</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#0F5257" />}>
        <View style={styles.pageHeading}>
          <Text style={styles.pageTitle}>{sectionInfo.title}</Text>
          <Text style={styles.pageDate}>{new Date().toLocaleDateString()}</Text>
        </View>
        {notice ? (
          <View style={[styles.notice, notice.tone === 'error' ? styles.noticeError : notice.tone === 'success' ? styles.noticeSuccess : styles.noticeInfo]}>
            <Text style={styles.noticeText}>{notice.text}</Text>
            <Pressable onPress={() => setNotice(null)}><Text style={styles.noticeClose}>×</Text></Pressable>
          </View>
        ) : null}
        {bodyForSection()}
      </ScrollView>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.drawerOverlay}>
          <Pressable style={styles.drawerBackdrop} onPress={() => setMenuOpen(false)} accessibilityLabel="Close menu" />
          <SafeAreaView edges={['top', 'bottom']} style={styles.drawer}>
            <View style={styles.drawerBrand}>
              <Image source={require('../../../assets/images/school-logo.jpg')} contentFit="cover" style={styles.drawerLogo} />
              <View style={styles.flex}>
                <Text style={styles.drawerSchool}>Yekatit 25/67</Text>
                <Text style={styles.drawerRole}>Student Panel</Text>
              </View>
              <Pressable onPress={() => setMenuOpen(false)} style={styles.drawerClose} accessibilityLabel="Close menu">
                <Text style={styles.drawerCloseText}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.drawerNav} showsVerticalScrollIndicator={false}>
              {navigation.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => navigate(item.id)}
                  style={[styles.drawerItem, section === item.id && styles.drawerItemActive]}>
                  <Text style={[styles.drawerItemIcon, section === item.id && styles.drawerItemIconActive]}>{item.icon}</Text>
                  <Text style={[styles.drawerItemText, section === item.id && styles.drawerItemTextActive]}>{item.title}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.drawerFooter}>
              <View style={styles.drawerProfile}>
                <View style={styles.drawerAvatar}>
                  <Text style={styles.drawerAvatarText}>{String(profile?.full_name || 'S').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={styles.drawerUser}>{profile?.full_name || 'Student'}</Text>
                  <Text numberOfLines={1} style={styles.drawerEmail}>{profile?.student_number || profile?.class || 'STUDENT'}</Text>
                </View>
                <Pressable onPress={() => void signOutStudent()} style={styles.drawerLogoutButton} accessibilityRole="button" accessibilityLabel="Sign out">
                  <Text style={styles.drawerLogoutIcon}>↪</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F7F8FA' },
  flex: { flex: 1 },
  header: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    backgroundColor: '#1B2A4A',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.10)',
  },
  menuButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)' },
  menuIcon: { color: '#FFFFFF', fontSize: 22 },
  headerLogo: { width: 38, height: 38, borderRadius: 10 },
  headerTitle: { flex: 1 },
  headerSchool: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  headerSection: { color: '#F4B942', fontSize: 11, fontWeight: '700', marginTop: 2 },
  refreshButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  refreshIcon: { color: '#F4B942', fontSize: 21, fontWeight: '700' },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 800, alignSelf: 'center', padding: 16, paddingBottom: 42 },
  pageHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 },
  pageTitle: { color: '#16233E', fontSize: 24, fontWeight: '800' },
  pageDate: { color: '#5B6781', fontSize: 12 },
  chips: { gap: 8, paddingVertical: 2, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: '#CDD4E0', backgroundColor: '#FFFFFF' },
  chipSelected: { backgroundColor: '#0F5257', borderColor: '#0F5257' },
  chipText: { color: '#46536E', fontSize: 11, fontWeight: '600' },
  chipTextSelected: { color: '#FFFFFF' },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E3E7EE', padding: 16, marginBottom: 14 },
  panelTitle: { color: '#16233E', fontSize: 16, fontWeight: '800', marginBottom: 12 },
  heroTitle: { color: '#16233E', fontSize: 22, fontWeight: '800' },
  heroText: { color: '#5B6781', fontSize: 13, marginTop: 6 },
  muted: { color: '#5B6781', fontSize: 12, lineHeight: 18 },
  bodyText: { color: '#46536E', fontSize: 13, lineHeight: 20, marginTop: 6 },
  tealText: { color: '#0F5257', fontSize: 12, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  statCard: { width: '47%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 13, borderWidth: 1, borderColor: '#E3E7EE' },
  statIconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statIcon: { fontSize: 18 },
  statValue: { color: '#1B2A4A', fontSize: 22, fontWeight: '800' },
  statLabel: { color: '#5B6781', fontSize: 12, fontWeight: '600', marginTop: 3 },
  twoColumn: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#F0F2F6' },
  listCard: { backgroundColor: '#F0F2F6', borderRadius: 14, borderWidth: 1, borderColor: '#E3E7EE', padding: 13, marginBottom: 10 },
  rowTitle: { color: '#1B2A4A', fontSize: 14, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 5 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  progressTrack: { height: 10, borderRadius: 6, backgroundColor: '#F0F2F6', overflow: 'hidden', marginVertical: 10 },
  progressFill: { height: '100%', borderRadius: 6, backgroundColor: '#0F5257' },
  monthStats: { flexDirection: 'row', gap: 12 },
  quickList: { gap: 10 },
  quickAction: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: '#F0F2F6', padding: 12, borderWidth: 1, borderColor: '#E3E7EE' },
  quickIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickIcon: { fontSize: 17 },
  quickLabel: { color: '#1B2A4A', fontSize: 13, fontWeight: '700' },
  quickSubtitle: { color: '#5B6781', fontSize: 11, marginTop: 2 },
  quickChevron: { color: '#9AA4B8', fontSize: 24, fontWeight: '700' },
  scoreBox: { minWidth: 62, borderRadius: 12, backgroundColor: '#E6F0F0', borderWidth: 1, borderColor: '#B9D2D3', padding: 8, alignItems: 'center' },
  scoreValue: { color: '#0F5257', fontSize: 18, fontWeight: '800' },
  scoreGrade: { color: '#0F5257', fontSize: 11, fontWeight: '800' },
  assignmentDetails: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#E3E7EE', paddingTop: 12, gap: 8 },
  submissionBox: { borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3E7EE', padding: 11, gap: 6 },
  submitBox: { gap: 8 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#F0F2F6' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0F5257', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#0F5257' },
  unreadCard: { borderColor: '#B9D2D3', backgroundColor: '#E6F0F0' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  chatScroll: { maxHeight: 360 },
  chatContent: { gap: 9, paddingBottom: 8 },
  messageBubbleWrap: { alignItems: 'flex-start' },
  messageBubbleWrapMine: { alignItems: 'flex-end' },
  messageBubble: { maxWidth: '86%', borderRadius: 14, padding: 10 },
  messageBubbleMine: { backgroundColor: '#0F5257' },
  messageBubbleOther: { backgroundColor: '#F0F2F6' },
  messageText: { color: '#16233E', fontSize: 13, lineHeight: 19 },
  messageTextMine: { color: '#FFFFFF', fontSize: 13, lineHeight: 19 },
  messageTime: { color: '#9AA4B8', fontSize: 10, marginTop: 6 },
  messageTimeMine: { color: '#CFE3E4', fontSize: 10, marginTop: 6 },
  attachmentPreview: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, backgroundColor: '#F0F2F6', padding: 10, marginBottom: 9 },
  messageComposer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  attachButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F0F2F6', alignItems: 'center', justifyContent: 'center' },
  attachIcon: { fontSize: 17 },
  messageInput: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: '#CDD4E0', backgroundColor: '#F7F8FA', paddingHorizontal: 12, color: '#16233E', fontSize: 14 },
  profileHero: { alignItems: 'center', paddingVertical: 10, marginBottom: 18 },
  profileAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#0F5257', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  profileAvatarText: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
  profileName: { color: '#16233E', fontSize: 18, fontWeight: '800' },
  field: { marginBottom: 13 },
  fieldLabel: { color: '#34415D', fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 46, borderRadius: 11, borderWidth: 1, borderColor: '#CDD4E0', backgroundColor: '#F7F8FA', paddingHorizontal: 12, color: '#16233E', fontSize: 14 },
  multilineInput: { minHeight: 86, paddingTop: 11 },
  primaryButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F5257', borderRadius: 12, paddingHorizontal: 14, marginTop: 8 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E6F0F0', borderRadius: 11, paddingHorizontal: 12 },
  secondaryButtonText: { color: '#0F5257', fontSize: 12, fontWeight: '700' },
  buttonDisabled: { opacity: 0.48 },
  buttonPressed: { opacity: 0.82 },
  empty: { alignItems: 'center', paddingVertical: 24 },
  emptyIcon: { color: '#9AA4B8', fontSize: 25, marginBottom: 6 },
  emptyText: { color: '#5B6781', fontSize: 13, textAlign: 'center', lineHeight: 19 },
  loadingWrap: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  notice: { borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  noticeError: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1 },
  noticeSuccess: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', borderWidth: 1 },
  noticeInfo: { backgroundColor: '#E6F0F0', borderColor: '#B9D2D3', borderWidth: 1 },
  noticeText: { flex: 1, color: '#34415D', fontSize: 12, lineHeight: 18 },
  noticeClose: { color: '#5B6781', fontSize: 20, paddingHorizontal: 4 },
  drawerOverlay: { flex: 1 },
  drawerBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)' },
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, width: '84%', maxWidth: 340, backgroundColor: '#0F5257', borderRightWidth: 1, borderRightColor: '#0C4246', paddingHorizontal: 14 },
  drawerBrand: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' },
  drawerLogo: { width: 42, height: 42, borderRadius: 11 },
  drawerSchool: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  drawerRole: { color: '#F4B942', fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginTop: 4 },
  drawerClose: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  drawerCloseText: { color: '#FFFFFF', fontSize: 25 },
  drawerNav: { flex: 1, paddingTop: 12, paddingBottom: 8 },
  drawerItem: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, paddingHorizontal: 12, marginBottom: 4, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  drawerItemActive: { backgroundColor: 'rgba(255,255,255,0.14)', borderLeftColor: '#F4B942' },
  drawerItemIcon: { width: 23, color: '#CFE3E4', fontSize: 16, textAlign: 'center' },
  drawerItemIconActive: { color: '#F4B942' },
  drawerItemText: { flex: 1, color: '#CFE3E4', fontSize: 13, fontWeight: '500' },
  drawerItemTextActive: { color: '#FFFFFF', fontWeight: '700' },
  drawerFooter: { paddingVertical: 13, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' },
  drawerProfile: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  drawerAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  drawerAvatarText: { color: '#CFE3E4', fontSize: 14, fontWeight: '800' },
  drawerUser: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  drawerEmail: { color: '#CFE3E4', fontSize: 11, marginTop: 2 },
  drawerLogoutButton: { width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  drawerLogoutIcon: { color: '#F4B942', fontSize: 18, fontWeight: '800' },
});
