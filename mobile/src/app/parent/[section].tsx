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

import { useParentAuth } from '@/contexts/parent-auth';
import { API_BASE, jsonBody, ParentApiError, parentApi } from '@/lib/parent-api';

type Row = Record<string, any>;
type Notice = { text: string; tone: 'success' | 'error' | 'info' };

const navigation = [
  { id: 'dashboard', title: 'Dashboard', icon: '▦' },
  { id: 'grades', title: 'Grades', icon: '▥' },
  { id: 'attendance', title: 'Attendance', icon: '✓' },
  { id: 'assignments', title: 'Assignments', icon: '▧' },
  { id: 'conduct', title: 'Conduct', icon: '◇' },
  { id: 'messages', title: 'Messages', icon: '✉' },
  { id: 'notifications', title: 'Notifications', icon: '♧' },
  { id: 'payments', title: 'Payments', icon: '▣' },
  { id: 'profile', title: 'Profile', icon: '●' },
];

const childSections = new Set(['dashboard', 'grades', 'attendance', 'assignments', 'conduct', 'payments']);
const paymentMethods = ['Chapa', 'Telebirr', 'CBE Birr', 'Bank Transfer'];
const languages = ['English', 'Amharic', 'Oromo', 'Tigrinya', 'Somali'];
const relationships = ['Father', 'Mother', 'Guardian'];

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

function childName(child: Row | null | undefined) {
  return child?.full_name || child?.student?.user?.full_name || 'Student';
}

function statusStyle(status: unknown) {
  const value = String(status || '').toUpperCase();
  if (['PRESENT', 'GRADED', 'COMPLETED', 'A', 'A+', 'A-', 'B+', 'B', 'B-', 'OPEN'].includes(value)) {
    return { backgroundColor: '#E6F0F0', color: '#0F5257', borderColor: '#B9D2D3' };
  }
  if (['ABSENT', 'CLOSED', 'FAILED', 'F', 'C-', 'C'].includes(value)) {
    return { backgroundColor: '#FEF2F2', color: '#B91C1C', borderColor: '#FECACA' };
  }
  if (['LATE', 'SUBMITTED', 'PENDING', 'D', 'MEDIUM', 'HIGH'].includes(value)) {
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

export default function ParentSectionScreen() {
  const router = useRouter();
  const { section: rawSection } = useLocalSearchParams<{ section: string }>();
  const section = Array.isArray(rawSection) ? rawSection[0] : rawSection || 'dashboard';
  const { token, loading: authLoading, signOut } = useParentAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadId, setReloadId] = useState(0);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [profile, setProfile] = useState<Row | null>(null);
  const [children, setChildren] = useState<Row[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [data, setData] = useState<Row | null>(null);
  const [records, setRecords] = useState<Row[]>([]);
  const [secondary, setSecondary] = useState<Row | null>(null);
  const [notifications, setNotifications] = useState<Row[]>([]);
  const [contacts, setContacts] = useState<Row[]>([]);
  const [messages, setMessages] = useState<Row[]>([]);
  const [selectedContact, setSelectedContact] = useState<Row | null>(null);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageFile, setMessageFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [attendanceView, setAttendanceView] = useState<'daily' | 'summary'>('daily');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [expandedAssignmentId, setExpandedAssignmentId] = useState<number | null>(null);
  const [conductTab, setConductTab] = useState<'conduct' | 'peer'>('conduct');
  const [notificationFilter, setNotificationFilter] = useState<'all' | 'unread'>('all');
  const [paymentTab, setPaymentTab] = useState<'balance' | 'pay' | 'history'>('balance');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState(paymentMethods[0]);
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone_number: '',
    preferred_language: 'English',
    relationship: 'Guardian',
    address: '',
  });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const sectionInfo = navigation.find((item) => item.id === section) || navigation[0];
  const selectedChild = children.find((child) => Number(child.student_id) === Number(selectedChildId)) || null;
  const needsChild = childSections.has(section);
  const canLoadChildSection = !needsChild || Boolean(selectedChildId);

  const setField = (key: keyof typeof profileForm, value: string) =>
    setProfileForm((current) => ({ ...current, [key]: value }));
  const setPasswordField = (key: keyof typeof passwordForm, value: string) =>
    setPasswordForm((current) => ({ ...current, [key]: value }));
  const notify = (text: string, tone: Notice['tone'] = 'info') => setNotice({ text, tone });

  const handleError = useCallback(
    async (error: unknown) => {
      if (error instanceof ParentApiError && error.status === 401) {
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
    router.push({ pathname: '/parent/[section]', params: { section: id } });
  };

  useEffect(() => {
    if (!authLoading && !token) router.replace('/login');
  }, [authLoading, token, router]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const loadBase = async () => {
      const [profileData, childrenData] = await Promise.all([
        parentApi<Row>('/parent/profile', token),
        parentApi<Row>('/parent/children', token),
      ]);
      if (!active) return;
      setProfile(profileData);
      const childList = asArray<Row>(childrenData?.children ?? childrenData);
      setChildren(childList);
      setSelectedChildId((current) =>
        current && childList.some((child) => Number(child.student_id) === Number(current))
          ? current
          : Number(childList[0]?.student_id) || null,
      );
      setProfileForm({
        full_name: String(profileData?.full_name || profileData?.name || ''),
        phone_number: String(profileData?.phone_number || ''),
        preferred_language: String(profileData?.preferred_language || 'English'),
        relationship: String(profileData?.relationship || 'Guardian'),
        address: String(profileData?.address || ''),
      });
    };
    loadBase()
      .catch((error: unknown) => {
        if (active) void handleError(error);
      })
      .finally(() => {
        if (active) setBootstrapped(true);
      });
    return () => {
      active = false;
    };
  }, [token, handleError]);

  useEffect(() => {
    if (!token || !bootstrapped || !canLoadChildSection) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setNotice(null);
      try {
        if (section === 'dashboard') {
          const [dashboardData, notificationData] = await Promise.all([
            parentApi<Row>(`/parent/children/${selectedChildId}/dashboard`, token),
            parentApi<Row[]>('/parent/notifications', token),
          ]);
          if (!active) return;
          setData(dashboardData);
          setNotifications(asArray<Row>(notificationData));
        } else if (section === 'grades') {
          const [gradesData, performanceData] = await Promise.all([
            parentApi<Row>(`/parent/children/${selectedChildId}/grades`, token),
            parentApi<Row>(`/parent/children/${selectedChildId}/grade-distribution`, token),
          ]);
          if (!active) return;
          setData(gradesData);
          setSecondary(performanceData);
        } else if (section === 'attendance') {
          const [attendanceData, summaryData] = await Promise.all([
            parentApi<Row[]>(`/parent/children/${selectedChildId}/attendance`, token),
            parentApi<Row[]>(`/parent/children/${selectedChildId}/attendance/summary`, token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(attendanceData));
          setSecondary({ summary: asArray<Row>(summaryData) });
        } else if (section === 'assignments') {
          const assignmentData = await parentApi<Row[]>(`/parent/children/${selectedChildId}/assignments`, token);
          if (!active) return;
          setRecords(asArray<Row>(assignmentData));
        } else if (section === 'conduct') {
          const [conductData, peerData] = await Promise.all([
            parentApi<Row[]>(`/parent/children/${selectedChildId}/conduct`, token),
            parentApi<Row[]>(`/parent/children/${selectedChildId}/peer-evaluations`, token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(conductData));
          setSecondary({ peer_evaluations: asArray<Row>(peerData) });
        } else if (section === 'messages') {
          const [contactData, messageData] = await Promise.all([
            parentApi<Row>('/parent/contacts', token),
            parentApi<Row[]>('/parent/messages', token),
          ]);
          if (!active) return;
          const teacherContacts = asArray<Row>(contactData?.teachers);
          const studentContacts = asArray<Row>(contactData?.students);
          setContacts([...teacherContacts, ...studentContacts]);
          setMessages(asArray<Row>(messageData).sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))));
        } else if (section === 'notifications') {
          const notificationData = await parentApi<Row[]>('/parent/notifications', token);
          if (!active) return;
          setNotifications(asArray<Row>(notificationData));
        } else if (section === 'payments') {
          const [feeData, paymentData] = await Promise.all([
            parentApi<Row>(`/parent/children/${selectedChildId}/fees`, token),
            parentApi<Row[]>(`/parent/children/${selectedChildId}/payments`, token),
          ]);
          if (!active) return;
          setData(feeData);
          setRecords(asArray<Row>(paymentData));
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
  }, [token, section, selectedChildId, reloadId, canLoadChildSection, bootstrapped, handleError]);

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

  const signOutParent = async () => {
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

  const selectDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (!result.canceled) setMessageFile(result.assets[0]);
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
    const uploaded = await parentApi<{ url: string }>('/parent/messages/upload-attachment', token!, {
      method: 'POST',
      body,
    });
    return uploaded.url;
  };

  const filteredAssignments = records.filter((assignment) => {
    if (assignmentFilter === 'all') return true;
    return String(assignment.status).toUpperCase() === assignmentFilter.toUpperCase();
  });
  const attendanceRecords = asArray<Row>(records);
  const presentDays = attendanceRecords.filter((item) => String(item.status).toUpperCase() === 'PRESENT').length;
  const absentDays = attendanceRecords.filter((item) => String(item.status).toUpperCase() === 'ABSENT').length;
  const lateDays = attendanceRecords.filter((item) => String(item.status).toUpperCase() === 'LATE').length;
  const attendanceRate = attendanceRecords.length ? Math.round((presentDays / attendanceRecords.length) * 100) : 0;
  const unexcusedAbsences = attendanceRecords.filter(
    (item) => String(item.status).toUpperCase() === 'ABSENT' && !String(item.remark || '').trim(),
  );
  const assignmentGrades = asArray<Row>(data?.assignment_grades);
  const studentMarks = asArray<Row>(data?.student_marks);
  const gradedAssignments = assignmentGrades.filter((grade) => grade.score !== null && grade.score !== undefined);
  const averageScore = gradedAssignments.length
    ? Math.round(gradedAssignments.reduce((sum, grade) => sum + Number(grade.score || 0), 0) / gradedAssignments.length)
    : 0;
  const filteredNotifications = notifications.filter((item) => notificationFilter === 'all' || !item.read);
  const unreadNotifications = notifications.filter((item) => !item.read);
  const contactMessages = selectedContact
    ? messages.filter((message) => Number(message.sender_id) === Number(selectedContact.user_id) || Number(message.receiver_id) === Number(selectedContact.user_id))
    : [];
  const paymentProgress = data?.totalFees ? Math.min(100, Math.round((Number(data.totalPaid || 0) / Number(data.totalFees)) * 100)) : 0;
  const gradeLetter = (score: number | null | undefined) => {
    if (score === null || score === undefined) return '—';
    if (score >= 90) return 'A';
    if (score >= 85) return 'A-';
    if (score >= 80) return 'B+';
    if (score >= 75) return 'B';
    if (score >= 70) return 'B-';
    if (score >= 65) return 'C+';
    if (score >= 60) return 'C';
    if (score >= 55) return 'C-';
    if (score >= 50) return 'D';
    return 'F';
  };

  const childSelector = needsChild ? (
    <View style={styles.childSelectorWrap}>
      <Text style={styles.childSelectorLabel}>Viewing</Text>
      <Chips
        options={children.map((child) => ({ id: Number(child.student_id), label: `${childName(child)} · ${child.class_name || 'Class'}` }))}
        selected={selectedChildId ?? ''}
        onSelect={(id) => setSelectedChildId(Number(id))}
      />
    </View>
  ) : null;

  const renderDashboard = () => {
    const summary = data?.summary || {};
    const alerts = asArray<Row>(data?.alerts);
    const trend = asArray<Row>(data?.performance_trend);
    const announcements = asArray<Row>(data?.announcements);
    return (
      <>
        {!selectedChild ? <Empty text="No child is linked to this parent account yet." /> : null}
        {selectedChild ? (
          <>
            <Panel>
              <Text style={styles.panelTitle}>Overview</Text>
              <Text style={styles.bodyText}>
                {childName(selectedChild)} · {selectedChild.class_name || 'Class not assigned'}
              </Text>
            </Panel>
            <View style={styles.statsGrid}>
              <StatCard label="Avg Grade" value={summary.average_grade ?? '—'} icon="▥" color="#0F5257" />
              <StatCard label="Attendance" value={`${summary.attendance_rate ?? 0}%`} icon="✓" color="#1B2A4A" />
              <StatCard label="Submitted" value={`${summary.assignments_submitted ?? 0}/${summary.total_assignments ?? 0}`} icon="▧" color="#926F28" />
              <StatCard label="Alerts" value={unreadNotifications.length || alerts.length} icon="♧" color="#1B2A4A" />
            </View>
            {alerts.length ? (
              <Panel>
                <Text style={styles.panelTitle}>Recent Alerts</Text>
                {alerts.slice(0, 4).map((alert, index) => (
                  <View key={index} style={styles.alertCard}>
                    <Badge value={alert.type === 'ABSENCE' ? 'ABSENT' : alert.type === 'LOW_GRADE' ? 'LATE' : 'PENDING'} />
                    <Text style={styles.bodyText}>{displayValue(alert.message)}</Text>
                  </View>
                ))}
              </Panel>
            ) : null}
            <View style={styles.twoColumn}>
              <Panel>
                <Text style={styles.panelTitle}>Performance Trend</Text>
                {trend.length ? trend.map((point) => (
                  <View key={point.month} style={styles.trendRow}>
                    <Text style={styles.trendLabel}>{displayValue(point.month)}</Text>
                    <View style={styles.trendTrack}>
                      <View style={[styles.trendFill, { width: `${Math.max(Number(point.score) || 0, 8)}%` }]} />
                    </View>
                    <Text style={styles.trendValue}>{displayValue(point.score)}%</Text>
                  </View>
                )) : <Empty text="No performance data available." />}
              </Panel>
              <Panel>
                <Text style={styles.panelTitle}>Announcements</Text>
                {announcements.length ? announcements.map((announcement) => (
                  <View key={announcement.announcement_id} style={styles.listCard}>
                    <Text style={styles.rowTitle}>{displayValue(announcement.title)}</Text>
                    <Text style={styles.bodyText}>{displayValue(announcement.body)}</Text>
                    <Text style={styles.muted}>{formatDate(announcement.created_at)}</Text>
                  </View>
                )) : <Empty text="No announcements available." />}
              </Panel>
            </View>
            <Panel>
              <Text style={styles.panelTitle}>Quick Actions</Text>
              <View style={styles.quickList}>
                <QuickAction label="View Grades" subtitle="Assignment and subject performance" icon="▥" color="#0F5257" onPress={() => navigate('grades')} />
                <QuickAction label="Attendance" subtitle="Daily record and monthly summary" icon="✓" color="#1B2A4A" onPress={() => navigate('attendance')} />
                <QuickAction label="Message Teacher" subtitle="Contact school staff" icon="✉" color="#1B2A4A" onPress={() => navigate('messages')} />
                <QuickAction label="Pay Fees" subtitle="Balances, payments, and receipts" icon="▣" color="#926F28" onPress={() => navigate('payments')} />
              </View>
            </Panel>
          </>
        ) : null}
      </>
    );
  };

  const renderGrades = () => (
    <>
      {childSelector}
      {!selectedChild ? <Empty text="Select a linked child to view grades." /> : (
        <>
          <Panel>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.panelTitle}>Overall Average</Text>
                <Text style={styles.muted}>{childName(selectedChild)} · {selectedChild.class_name || ''}</Text>
              </View>
              <View style={styles.averageBox}>
                <Text style={styles.averageValue}>{averageScore}%</Text>
                <Text style={styles.averageGrade}>{gradeLetter(averageScore)}</Text>
              </View>
            </View>
            {secondary ? (
              <View style={styles.performanceRow}>
                <Text style={styles.muted}>Predicted grade: <Text style={styles.tealText}>{displayValue(secondary.predicted_grade)}</Text></Text>
                <Text style={styles.muted}>Risk: <Text style={styles.tealText}>{displayValue(secondary.risk_level)}</Text></Text>
                <Text style={styles.bodyText}>{displayValue(secondary.recommendation)}</Text>
              </View>
            ) : null}
          </Panel>
          <Panel>
            <Text style={styles.panelTitle}>Assignment Grades</Text>
            {assignmentGrades.length ? assignmentGrades.map((grade) => (
              <View key={grade.submission_id} style={styles.listCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(grade.assignment_title)}</Text>
                    <Text style={styles.muted}>{displayValue(grade.subject)} · {displayValue(grade.status)}</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreValue}>{grade.score ?? '—'}</Text>
                    <Text style={styles.scoreGrade}>{gradeLetter(Number(grade.score))}</Text>
                  </View>
                </View>
                {grade.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(grade.feedback)}</Text> : null}
              </View>
            )) : <Empty text="No grade records found." />}
          </Panel>
          <Panel>
            <Text style={styles.panelTitle}>Student Marks</Text>
            {studentMarks.length ? studentMarks.map((mark, index) => {
              const total = Number(mark.total) || ['test', 'mid', 'final', 'assignment', 'other'].reduce((sum, key) => sum + Number(mark[key] || 0), 0);
              const average = total / 5;
              return (
                <View key={`${mark.subject}-${index}`} style={styles.markRow}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{displayValue(mark.subject)}</Text>
                    <Text style={styles.muted}>{displayValue(mark.class_name)}</Text>
                  </View>
                  <View style={styles.markNumbers}>
                    <Text style={styles.muted}>T {displayValue(mark.test)}</Text>
                    <Text style={styles.muted}>M {displayValue(mark.mid)}</Text>
                    <Text style={styles.muted}>F {displayValue(mark.final)}</Text>
                    <Text style={styles.muted}>A {displayValue(mark.assignment)}</Text>
                    <Text style={styles.muted}>O {displayValue(mark.other)}</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreValue}>{total ? total.toFixed(1) : '—'}</Text>
                    <Text style={styles.scoreGrade}>{mark.letter_grade || gradeLetter(average)}</Text>
                  </View>
                </View>
              );
            }) : <Empty text="No student marks recorded yet." />}
          </Panel>
        </>
      )}
    </>
  );

  const renderAttendance = () => (
    <>
      {childSelector}
      {!selectedChild ? <Empty text="Select a linked child to view attendance." /> : (
        <>
          {unexcusedAbsences.length ? (
            <View style={styles.alertPanel}>
              <Text style={styles.alertTitle}>Absence Alert</Text>
              <Text style={styles.alertText}>
                {childName(selectedChild)} has {unexcusedAbsences.length} unexcused absence{unexcusedAbsences.length > 1 ? 's' : ''} on record.
              </Text>
            </View>
          ) : null}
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
                    {item.remark && String(item.remark).toLowerCase() !== 'none' ? (
                      <Text style={styles.muted}>Remark: {displayValue(item.remark)}</Text>
                    ) : null}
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
      )}
    </>
  );

  const renderAssignments = () => {
    const openCount = records.filter((item) => String(item.status).toUpperCase() === 'OPEN').length;
    const submittedCount = records.filter((item) => String(item.status).toUpperCase() === 'SUBMITTED').length;
    const gradedCount = records.filter((item) => String(item.status).toUpperCase() === 'GRADED').length;
    const missed = records.filter((item) => String(item.status).toUpperCase() === 'CLOSED' && !item.submission);
    return (
      <>
        {childSelector}
        {!selectedChild ? <Empty text="Select a linked child to view assignments." /> : (
          <>
            {missed.length ? (
              <View style={styles.alertPanel}>
                <Text style={styles.alertTitle}>Missed Assignment Deadlines</Text>
                <Text style={styles.alertText}>{missed.length} assignment{missed.length > 1 ? 's' : ''} past due without submission.</Text>
              </View>
            ) : null}
            <View style={styles.statsGrid}>
              <StatCard label="Open" value={openCount} icon="○" color="#1B2A4A" />
              <StatCard label="Submitted" value={submittedCount} icon="✓" color="#926F28" />
              <StatCard label="Graded" value={gradedCount} icon="▥" color="#0F5257" />
            </View>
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
                const expanded = expandedAssignmentId === Number(assignment.assignment_id);
                const submission = assignment.submission;
                return (
                  <Pressable key={assignment.assignment_id} onPress={() => setExpandedAssignmentId(expanded ? null : Number(assignment.assignment_id))} style={styles.listCard}>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={styles.rowTitle}>{displayValue(assignment.title)}</Text>
                        <Text style={styles.muted}>{displayValue(assignment.subject)} · Due {formatDate(assignment.due_date)}</Text>
                      </View>
                      <Badge value={assignment.status} />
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
                            {submission.score !== null && submission.score !== undefined ? (
                              <Text style={styles.rowTitle}>Grade: {displayValue(submission.score)}/{displayValue(assignment.max_score)} {submission.grade ? `(${submission.grade})` : ''}</Text>
                            ) : null}
                            {submission.feedback ? <Text style={styles.bodyText}>Feedback: {displayValue(submission.feedback)}</Text> : null}
                          </View>
                        ) : <Text style={styles.muted}>No submission recorded.</Text>}
                      </View>
                    ) : null}
                  </Pressable>
                );
              }) : <Empty text="No assignments available for this filter." />}
            </Panel>
          </>
        )}
      </>
    );
  };

  const renderConduct = () => {
    const peerEvaluations = asArray<Row>(secondary?.peer_evaluations);
    return (
      <>
        {childSelector}
        {!selectedChild ? <Empty text="Select a linked child to view conduct." /> : (
          <>
            <Chips
              options={[{ id: 'conduct', label: 'Conduct Grade' }, { id: 'peer', label: 'Peer Evaluations' }]}
              selected={conductTab}
              onSelect={(id) => setConductTab(id as 'conduct' | 'peer')}
            />
            <Panel>
              <Text style={styles.panelTitle}>{conductTab === 'conduct' ? 'Conduct Grade' : 'Peer Evaluations'}</Text>
              {conductTab === 'conduct' ? (
                records.length ? records.map((record, index) => (
                  <View key={`${record.student_id}-${record.class_id}-${index}`} style={styles.listCard}>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={styles.rowTitle}>{displayValue(record.student_name)}</Text>
                        <Text style={styles.muted}>Class ID: {displayValue(record.class_id)}</Text>
                      </View>
                      <Badge value={record.conduct} />
                    </View>
                    {record.notes ? <Text style={styles.bodyText}>Notes: {displayValue(record.notes)}</Text> : null}
                  </View>
                )) : <Empty text="No conduct records available." />
              ) : (
                peerEvaluations.length ? peerEvaluations.map((evaluation) => {
                  const results = asArray<Row>(evaluation.results);
                  const average = results.length ? (results.reduce((sum, result) => sum + Number(result.score || 0), 0) / results.length).toFixed(1) : '—';
                  return (
                    <View key={evaluation.evaluation_id} style={styles.listCard}>
                      <View style={styles.rowBetween}>
                        <View style={styles.flex}>
                          <Text style={styles.rowTitle}>{displayValue(evaluation.title)}</Text>
                          <Text style={styles.muted}>Due {formatDate(evaluation.due_date)}</Text>
                        </View>
                        <Badge value={evaluation.released ? 'Released' : 'Pending'} />
                      </View>
                      {evaluation.questions?.length ? (
                        <View style={styles.chips}>
                          {asArray<string>(evaluation.questions).map((question) => (
                            <View key={question} style={styles.questionChip}><Text style={styles.questionChipText}>{question}</Text></View>
                          ))}
                        </View>
                      ) : null}
                      {evaluation.released && results.length ? (
                        <>
                          {results.map((result, index) => (
                            <View key={index} style={styles.submissionBox}>
                              <View style={styles.rowBetween}>
                                <Text style={styles.rowTitle}>{displayValue(result.reviewer_name)}</Text>
                                <Text style={styles.tealText}>{displayValue(result.score)}/10</Text>
                              </View>
                              {result.comments ? <Text style={styles.bodyText}>“{displayValue(result.comments)}”</Text> : null}
                            </View>
                          ))}
                          <Text style={styles.rowTitle}>Average Peer Score: {average}/10</Text>
                        </>
                      ) : <Text style={styles.muted}>Peer evaluation results have not been released yet.</Text>}
                    </View>
                  );
                }) : <Empty text="No peer evaluations available." />
              )}
            </Panel>
          </>
        )}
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
          const unreadCount = contactMessages.filter((message) => Number(message.sender_id) === Number(contact.user_id) && !message.is_read).length;
          const isMine = lastMessage ? Number(lastMessage.sender_id) !== Number(contact.user_id) : false;
          const lastDate = lastMessage?.timestamp ? new Date(String(lastMessage.timestamp)) : null;
          const listTime = lastDate && !Number.isNaN(lastDate.getTime())
            ? lastDate.toDateString() === new Date().toDateString()
              ? lastDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
              : lastDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
            : '';
          return (
            <Pressable key={contact.user_id} onPress={() => setSelectedContact(contact)} style={styles.contactRow}>
              <View style={[styles.avatar, { backgroundColor: contact.type === 'TEACHER' ? '#1B2A4A' : '#0F5257' }]}>
                <Text style={styles.avatarText}>{String(contact.full_name || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>{displayValue(contact.full_name)}</Text>
                  {listTime ? <Text style={[styles.muted, { fontSize: 10.5, fontWeight: '700' }]}>{listTime}</Text> : null}
                </View>
                <View style={styles.rowBetween}>
                  <Text style={[styles.muted, { flex: 1 }]} numberOfLines={1}>
                    {isMine ? 'You: ' : ''}
                    {lastMessage?.attachment && !String(lastMessage.content || '').trim() ? 'Attachment' : displayValue(lastMessage?.content || (lastMessage ? 'Attachment' : 'No messages yet'))}
                  </Text>
                  {unreadCount > 0 ? (
                    <View style={{ backgroundColor: '#0F5257', borderRadius: 999, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' }}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.muted}>{contact.type === 'TEACHER' ? `Teacher - ${displayValue(contact.class_name)}` : `${displayValue(contact.type)} - ${displayValue(contact.class_name)}`}</Text>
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
              <Text style={styles.muted}>{selectedContact.type === 'TEACHER' ? 'Teacher' : displayValue(selectedContact.type)}</Text>
            </View>
          </View>
          <ScrollView style={styles.chatScroll} contentContainerStyle={styles.chatContent}>
            {contactMessages.length ? contactMessages.map((message) => {
              const mine = Number(message.sender_id) !== Number(selectedContact.user_id);
              return (
                <View key={message.message_id} style={[styles.messageBubbleWrap, mine && styles.messageBubbleWrapMine]}>
                  <View style={[styles.messageBubble, mine ? [styles.messageBubbleMine, { borderBottomRightRadius: 5 }] : [styles.messageBubbleOther, { borderBottomLeftRadius: 5 }]]}>
                    {message.content && message.content !== ' ' ? <Text style={mine ? styles.messageTextMine : styles.messageText}>{displayValue(message.content)}</Text> : null}
                    {message.attachment ? <Text style={mine ? styles.messageTextMine : styles.tealText}>Attachment: {displayValue(message.attachment)}</Text> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5, marginTop: 3 }}>
                      <Text style={mine ? styles.messageTimeMine : styles.messageTime}>{formatDateTime(message.timestamp)}</Text>
                      {mine ? <Text style={[styles.messageTimeMine, { color: message.is_read ? '#9BE29B' : 'rgba(255,255,255,0.7)' }]}>{message.is_read ? '✓✓' : '✓'}</Text> : null}
                    </View>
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
            <Pressable onPress={() => void selectDocument()} style={[styles.attachButton, { borderRadius: 21, width: 42, height: 42 }]}><Text style={styles.attachIcon}>📎</Text></Pressable>
            <TextInput
              value={messageDraft}
              onChangeText={setMessageDraft}
              placeholder="Type a message"
              placeholderTextColor="#9AA4B8"
              multiline
              style={[styles.messageInput, { borderRadius: 22, minHeight: 44 }]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={saving || (!messageDraft.trim() && !messageFile)}
              onPress={() => void saveAction(async () => {
                let attachment: string | undefined;
                if (messageFile) attachment = await uploadMessageFile(messageFile);
                await parentApi('/parent/messages', token!, {
                  method: 'POST',
                  body: jsonBody({ receiver_id: selectedContact.user_id, content: messageDraft.trim() || ' ', attachment }),
                });
                setMessageDraft('');
                setMessageFile(null);
              }, 'Message sent.')}
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: '#0F5257',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: saving || (!messageDraft.trim() && !messageFile) ? 0.45 : 1,
              }}>
              {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }}>➤</Text>}
            </Pressable>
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
                  await parentApi('/parent/notifications/read', token!, {
                    method: 'POST',
                    body: jsonBody({ notificationId: notification.id }),
                  });
                }
              }, 'Notifications marked as read.')}
            />
          ) : null}
        </View>
        <Chips
          options={[{ id: 'all', label: `All (${notifications.length})` }, { id: 'unread', label: `Unread (${unreadCount})` }]}
          selected={notificationFilter}
          onSelect={(id) => setNotificationFilter(id as 'all' | 'unread')}
        />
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
                    await parentApi('/parent/notifications/read', token!, {
                      method: 'POST',
                      body: jsonBody({ notificationId: notification.id }),
                    });
                  }, 'Notification marked as read.')}
                />
              ) : null}
            </View>
          </View>
        )) : <Empty text={notificationFilter === 'unread' ? 'No unread notifications' : 'No notifications yet'} />}
      </Panel>
    );
  };

  const renderPayments = () => (
    <>
      {childSelector}
      {!selectedChild ? <Empty text="Select a linked child to view payments." /> : (
        <>
          <Chips
            options={[
              { id: 'balance', label: 'Fee Balance' },
              { id: 'pay', label: 'Make Payment' },
              { id: 'history', label: 'Payment History' },
            ]}
            selected={paymentTab}
            onSelect={(id) => setPaymentTab(id as 'balance' | 'pay' | 'history')}
          />
          {paymentTab === 'balance' ? (
            <>
              <View style={styles.statsGrid}>
                <StatCard label="Total Fees" value={displayValue(data?.totalFees)} icon="▣" color="#1B2A4A" />
                <StatCard label="Paid" value={displayValue(data?.totalPaid)} icon="✓" color="#0F5257" />
                <StatCard label="Balance Due" value={displayValue(data?.balance)} icon="!" color="#B91C1C" />
              </View>
              <Panel>
                <View style={styles.rowBetween}>
                  <Text style={styles.panelTitle}>Payment Progress</Text>
                  <Text style={styles.tealText}>{paymentProgress}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${paymentProgress}%` }]} />
                </View>
              </Panel>
              <Panel>
                <Text style={styles.panelTitle}>Fee Breakdown</Text>
                {asArray<Row>(data?.fees).length ? asArray<Row>(data?.fees).map((fee) => (
                  <View key={fee.fee_id} style={styles.listRow}>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle}>{displayValue(fee.name)}</Text>
                      <Text style={styles.muted}>{displayValue(fee.term)}</Text>
                    </View>
                    <Text style={styles.rowTitle}>{displayValue(fee.amount)} {displayValue(fee.currency)}</Text>
                  </View>
                )) : <Empty text="No fee structure available." />}
              </Panel>
            </>
          ) : null}
          {paymentTab === 'pay' ? (
            <Panel>
              <Text style={styles.panelTitle}>Make a Payment</Text>
              {Number(data?.balance) > 0 ? (
                <View style={styles.alertPanel}>
                  <Text style={styles.alertText}>Outstanding balance: {displayValue(data?.balance)} {displayValue(data?.currency || 'ETB')}</Text>
                </View>
              ) : null}
              <Field label={`Amount (${data?.currency || 'ETB'})`} value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" placeholder="Enter amount" />
              <Text style={styles.fieldLabel}>Payment Method</Text>
              <View style={styles.methodGrid}>
                {paymentMethods.map((method) => (
                  <Pressable key={method} onPress={() => setPayMethod(method)} style={[styles.methodButton, payMethod === method && styles.methodButtonActive]}>
                    <Text style={[styles.methodButtonText, payMethod === method && styles.methodButtonTextActive]}>{method}</Text>
                  </Pressable>
                ))}
              </View>
              <PrimaryButton
                label={`Pay ${payAmount ? Number(payAmount).toLocaleString() : ''} ${data?.currency || 'ETB'}`}
                disabled={saving || !payAmount || Number(payAmount) <= 0}
                onPress={() => void saveAction(async () => {
                  await parentApi(`/parent/children/${selectedChildId}/payments`, token!, {
                    method: 'POST',
                    body: jsonBody({ amount: Number(payAmount), payment_method: payMethod }),
                  });
                  setPayAmount('');
                }, 'Payment completed successfully.')}
              />
            </Panel>
          ) : null}
          {paymentTab === 'history' ? (
            <Panel>
              <Text style={styles.panelTitle}>Payment History</Text>
              {records.length ? records.map((payment) => (
                <View key={payment.payment_id} style={styles.listCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle}>{displayValue(payment.amount)} {displayValue(payment.currency)}</Text>
                      <Text style={styles.muted}>
                        {payment.payment_method ? `Via ${displayValue(payment.payment_method)} · ` : ''}
                        {payment.transaction_id ? `TXN ${displayValue(payment.transaction_id)} · ` : ''}
                        {formatDateTime(payment.created_at)}
                      </Text>
                    </View>
                    <Badge value={payment.status} />
                  </View>
                </View>
              )) : <Empty text="No payment history available." />}
            </Panel>
          ) : null}
        </>
      )}
    </>
  );

  const renderProfile = () => (
    <>
      <Panel>
        <View style={styles.profileHero}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>{String(profile?.full_name || 'P').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.profileName}>{displayValue(profile?.full_name || 'Parent')}</Text>
          <Text style={styles.muted}>{displayValue(profile?.email)}</Text>
          <Badge value={profile?.relationship || 'Guardian'} />
        </View>
        <Field label="Full Name" value={profileForm.full_name} onChangeText={(value) => setField('full_name', value)} />
        <Field label="Phone Number" value={profileForm.phone_number} onChangeText={(value) => setField('phone_number', value)} keyboardType="phone-pad" />
        <Text style={styles.fieldLabel}>Preferred Language</Text>
        <Chips options={languages.map((language) => ({ id: language, label: language }))} selected={profileForm.preferred_language} onSelect={(id) => setField('preferred_language', String(id))} />
        <Text style={styles.fieldLabel}>Relationship</Text>
        <Chips options={relationships.map((relationship) => ({ id: relationship, label: relationship }))} selected={profileForm.relationship} onSelect={(id) => setField('relationship', String(id))} />
        <Field label="Address" value={profileForm.address} onChangeText={(value) => setField('address', value)} multiline />
        <PrimaryButton
          label="Save Profile"
          disabled={saving}
          onPress={() => void saveAction(async () => {
            await parentApi('/parent/profile', token!, {
              method: 'PUT',
              body: jsonBody(profileForm),
            });
            setProfile((current) => ({ ...(current || {}), ...profileForm }));
          }, 'Profile updated successfully.')}
        />
      </Panel>
      <Panel>
        <Text style={styles.panelTitle}>Loved Ones</Text>
        {children.length ? children.map((child) => (
          <View key={child.student_id} style={styles.childCard}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{String(childName(child)).charAt(0).toUpperCase()}</Text></View>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{childName(child)}</Text>
              <Text style={styles.muted}>{displayValue(child.student_number || `Student ID: ${child.student_id}`)}</Text>
              <Text style={styles.tealText}>{displayValue(child.class_name || 'Class not assigned')}</Text>
            </View>
            <Badge value="Linked" />
          </View>
        )) : <Empty text="No children linked to your account yet." />}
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
              await parentApi('/parent/change-password', token!, {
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
    if (needsChild && bootstrapped && !selectedChildId) {
      return (
        <>
          {children.length ? childSelector : null}
          <Empty text="No child is linked to this parent account yet." />
        </>
      );
    }
    if (loading && token) {
      return (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0F5257" />
          <Text style={styles.muted}>Loading parent portal…</Text>
        </View>
      );
    }
    switch (section) {
      case 'dashboard': return renderDashboard();
      case 'grades': return renderGrades();
      case 'attendance': return renderAttendance();
      case 'assignments': return renderAssignments();
      case 'conduct': return renderConduct();
      case 'messages': return renderMessages();
      case 'notifications': return renderNotifications();
      case 'payments': return renderPayments();
      case 'profile': return renderProfile();
      default: return <Empty text="This parent section is not available yet." />;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open parent menu" onPress={() => setMenuOpen(true)} style={styles.menuButton}>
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
                <Text style={styles.drawerRole}>Parent Panel</Text>
              </View>
              <Pressable onPress={() => setMenuOpen(false)} style={styles.drawerClose} accessibilityLabel="Close menu">
                <Text style={styles.drawerCloseText}>×</Text>
              </Pressable>
            </View>
            {children.length ? (
              <View style={styles.drawerChild}>
                <Text style={styles.drawerChildLabel}>Selected child</Text>
                {children.map((child) => (
                  <Pressable
                    key={child.student_id}
                    onPress={() => {
                      setSelectedChildId(Number(child.student_id));
                      setMenuOpen(false);
                    }}
                    style={[styles.drawerChildButton, Number(child.student_id) === Number(selectedChildId) && styles.drawerChildButtonActive]}>
                    <Text style={[styles.drawerChildText, Number(child.student_id) === Number(selectedChildId) && styles.drawerChildTextActive]}>
                      {childName(child)} · {child.class_name || 'Class'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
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
                  <Text style={styles.drawerAvatarText}>{String(profile?.full_name || 'P').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={styles.drawerUser}>{profile?.full_name || 'Parent'}</Text>
                  <Text numberOfLines={1} style={styles.drawerEmail}>{profile?.relationship || profile?.email || 'PARENT'}</Text>
                </View>
                <Pressable onPress={() => void signOutParent()} style={styles.drawerLogoutButton} accessibilityRole="button" accessibilityLabel="Sign out">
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
  childSelectorWrap: { marginBottom: 14 },
  childSelectorLabel: { color: '#5B6781', fontSize: 11, fontWeight: '700', marginBottom: 7, textTransform: 'uppercase' },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, borderWidth: 1, borderColor: '#CDD4E0', backgroundColor: '#FFFFFF' },
  chipSelected: { backgroundColor: '#0F5257', borderColor: '#0F5257' },
  chipText: { color: '#46536E', fontSize: 11, fontWeight: '600' },
  chipTextSelected: { color: '#FFFFFF' },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E3E7EE', padding: 16, marginBottom: 14 },
  panelTitle: { color: '#16233E', fontSize: 16, fontWeight: '800', marginBottom: 12 },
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
  alertPanel: { borderRadius: 16, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', padding: 14, marginBottom: 14 },
  alertTitle: { color: '#B91C1C', fontSize: 14, fontWeight: '800', marginBottom: 5 },
  alertText: { color: '#B91C1C', fontSize: 12, lineHeight: 18 },
  alertCard: { borderRadius: 12, backgroundColor: '#F0F2F6', borderWidth: 1, borderColor: '#E3E7EE', padding: 11, marginBottom: 9, gap: 8 },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 10 },
  trendLabel: { width: 42, color: '#46536E', fontSize: 12, fontWeight: '700' },
  trendTrack: { flex: 1, height: 18, borderRadius: 9, backgroundColor: '#F0F2F6', overflow: 'hidden' },
  trendFill: { height: '100%', borderRadius: 9, backgroundColor: '#0F5257' },
  trendValue: { width: 38, color: '#1B2A4A', fontSize: 11, fontWeight: '800', textAlign: 'right' },
  quickList: { gap: 10 },
  quickAction: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: '#F0F2F6', padding: 12, borderWidth: 1, borderColor: '#E3E7EE' },
  quickIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickIcon: { fontSize: 17 },
  quickLabel: { color: '#1B2A4A', fontSize: 13, fontWeight: '700' },
  quickSubtitle: { color: '#5B6781', fontSize: 11, marginTop: 2 },
  quickChevron: { color: '#9AA4B8', fontSize: 24, fontWeight: '700' },
  averageBox: { minWidth: 78, borderRadius: 14, backgroundColor: '#E6F0F0', borderWidth: 1, borderColor: '#B9D2D3', padding: 10, alignItems: 'center' },
  averageValue: { color: '#0F5257', fontSize: 20, fontWeight: '800' },
  averageGrade: { color: '#0F5257', fontSize: 12, fontWeight: '800', marginTop: 2 },
  performanceRow: { marginTop: 12, gap: 5 },
  scoreBox: { minWidth: 62, borderRadius: 12, backgroundColor: '#E6F0F0', borderWidth: 1, borderColor: '#B9D2D3', padding: 8, alignItems: 'center' },
  scoreValue: { color: '#0F5257', fontSize: 18, fontWeight: '800' },
  scoreGrade: { color: '#0F5257', fontSize: 11, fontWeight: '800' },
  markRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#F0F2F6' },
  markNumbers: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, maxWidth: 190 },
  progressTrack: { height: 10, borderRadius: 6, backgroundColor: '#F0F2F6', overflow: 'hidden', marginVertical: 10 },
  progressFill: { height: '100%', borderRadius: 6, backgroundColor: '#0F5257' },
  monthStats: { flexDirection: 'row', gap: 12 },
  assignmentDetails: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#E3E7EE', paddingTop: 12, gap: 8 },
  submissionBox: { borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3E7EE', padding: 11, gap: 6 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: '#F0F2F6' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0F5257', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#0F5257' },
  unreadCard: { borderColor: '#B9D2D3', backgroundColor: '#E6F0F0' },
  questionChip: { borderRadius: 10, backgroundColor: '#F0F2F6', paddingHorizontal: 9, paddingVertical: 6, marginRight: 7, marginBottom: 7 },
  questionChipText: { color: '#46536E', fontSize: 11, fontWeight: '700' },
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
  methodGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 14 },
  methodButton: { minWidth: '47%', flexGrow: 1, borderRadius: 12, borderWidth: 1, borderColor: '#CDD4E0', backgroundColor: '#FFFFFF', paddingVertical: 11, alignItems: 'center' },
  methodButtonActive: { backgroundColor: '#E6F0F0', borderColor: '#0F5257' },
  methodButtonText: { color: '#46536E', fontSize: 12, fontWeight: '700' },
  methodButtonTextActive: { color: '#0F5257' },
  profileHero: { alignItems: 'center', paddingVertical: 10, marginBottom: 18 },
  profileAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#0F5257', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  profileAvatarText: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
  profileName: { color: '#16233E', fontSize: 18, fontWeight: '800' },
  childCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: '#E6F0F0', borderWidth: 1, borderColor: '#B9D2D3', padding: 12, marginBottom: 10 },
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
  drawerChild: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' },
  drawerChildLabel: { color: '#CFE3E4', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 8, textTransform: 'uppercase' },
  drawerChildButton: { borderRadius: 11, paddingHorizontal: 11, paddingVertical: 9, marginBottom: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
  drawerChildButtonActive: { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  drawerChildText: { color: '#CFE3E4', fontSize: 12, fontWeight: '600' },
  drawerChildTextActive: { color: '#FFFFFF' },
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
