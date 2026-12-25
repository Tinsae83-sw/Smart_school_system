import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';

import { useStudentAuth } from '@/contexts/student-auth';
import { resolveFileUrl } from '@/lib/file-url';
import { API_BASE, jsonBody, studentApi, StudentApiError } from '@/lib/student-api';

import type { StudentSectionContext } from './context';
import { asArray, navigation, uploadAsset, type Notice, type Row } from './shared';

export function useStudentSection(section: string): StudentSectionContext {
  const router = useRouter();
  const { token, loading: authLoading, signOut } = useStudentAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadId, setReloadId] = useState(0);
  const [profile, setProfile] = useState<Row | null>(null);
  const [records, setRecords] = useState<Row[]>([]);
  const [data, setData] = useState<Row | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [messageFile, setMessageFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const sectionInfo = navigation.find((item) => item.id === section) || navigation[0];

  const setField = useCallback((key: string, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const notify = useCallback((text: string, tone: Notice['tone'] = 'info') => {
    setNotice({ text, tone });
  }, []);

  const handleError = useCallback(
    async (error: unknown) => {
      if (error instanceof StudentApiError && error.status === 401) {
        await signOut();
        router.replace({ pathname: '/login', params: { reason: 'expired' } });
        return;
      }
      const message = error instanceof Error ? error.message : 'Something went wrong.';
      notify(message, 'error');
    },
    [router, signOut, notify],
  );

  useEffect(() => {
    if (!authLoading && !token) router.replace('/login');
  }, [authLoading, token, router]);

  // Load the student profile once per session.
  useEffect(() => {
    if (!token) return;
    let active = true;
    studentApi<Row>('/student/profile', token)
      .then((profileData) => {
        if (!active) return;
        setProfile(profileData);
        setField('profile_name', String(profileData.full_name || profileData.name || ''));
        setField('profile_phone', String(profileData.phone_number || ''));
      })
      .catch((error: unknown) => {
        if (active) void handleError(error);
      });
    return () => {
      active = false;
    };
  }, [token, handleError, setField]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        if (section === 'dashboard') {
          const [dashboardData, announcementData, notificationData] = await Promise.all([
            studentApi<Row>('/student/dashboard', token),
            studentApi<unknown>('/student/announcements', token),
            studentApi<unknown>('/student/notifications', token),
          ]);
          if (!active) return;
          setData({ dashboard: dashboardData, announcements: asArray<Row>(announcementData) });
          setRecords(asArray<Row>(notificationData));
          setUnreadCount(asArray<Row>(notificationData).filter((n) => !n.read && !n.is_read).length);
        } else if (section === 'assignments') {
          const assignmentData = await studentApi<unknown>('/student/assignments', token);
          if (!active) return;
          setRecords(asArray<Row>(assignmentData));
        } else if (section === 'grades') {
          const [gradesData, performanceData, transcriptData] = await Promise.all([
            studentApi<unknown>('/student/grades', token),
            studentApi<unknown>('/student/performance', token),
            studentApi<unknown>('/student/transcript', token),
          ]);
          if (!active) return;
          setData({ grades: gradesData, performance: performanceData, transcript: transcriptData });
        } else if (section === 'exams') {
          const [scheduleData, resultsData] = await Promise.all([
            studentApi<unknown>('/student/exams/schedule', token),
            studentApi<unknown>('/student/exams/results', token),
          ]);
          if (!active) return;
          setData({ schedule: asArray<Row>(scheduleData), results: asArray<Row>(resultsData) });
        } else if (section === 'lesson-plans') {
          const planData = await studentApi<unknown>('/student/lesson-plans', token);
          if (!active) return;
          setRecords(asArray<Row>(planData));
        } else if (section === 'evaluations') {
          const [evalData, peerData] = await Promise.all([
            studentApi<unknown>('/student/evaluations', token),
            studentApi<unknown>('/student/peer-evaluations', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(evalData));
          setData({ peer_evaluations: peerData });
        } else if (section === 'attendance') {
          const [attendanceData, summaryData] = await Promise.all([
            studentApi<unknown>('/student/attendance', token),
            studentApi<unknown>('/student/attendance/summary', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(attendanceData));
          setData({ summary: summaryData });
        } else if (section === 'conduct') {
          const [conductData, historyData, peerData] = await Promise.all([
            studentApi<unknown>('/student/conduct', token),
            studentApi<unknown>('/student/conduct/history', token),
            studentApi<unknown>('/student/peer-evaluations', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(conductData));
          setData({ history: asArray<Row>(historyData), peer_evaluations: peerData });
        } else if (section === 'messages') {
          const [messageData, contactData] = await Promise.all([
            studentApi<unknown>('/student/messages', token),
            studentApi<unknown>('/student/contacts', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(messageData));
          setData({ contacts: contactData });
        } else if (section === 'notifications') {
          const notificationData = await studentApi<unknown>('/student/notifications', token);
          if (!active) return;
          setRecords(asArray<Row>(notificationData));
          setUnreadCount(asArray<Row>(notificationData).filter((n) => !n.read && !n.is_read).length);
        } else if (section === 'notes') {
          const [noteData, materialData, bookData, accessData] = await Promise.all([
            studentApi<unknown>('/student/notes', token),
            studentApi<unknown>('/student/materials', token),
            studentApi<unknown>('/student/books', token),
            studentApi<unknown>('/student/books/access-log', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(noteData));
          setData({
            materials: asArray<Row>(materialData),
            books: asArray<Row>(bookData),
            access_log: asArray<Row>(accessData),
          });
        } else if (section === 'profile') {
          setData(profile);
        }
      } catch (error) {
        if (active) await handleError(error);
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, section, reloadId, profile, handleError, setField]);

  // Loading data must not clear the notice: every save reloads the section, and
  // the student would never see that it worked.
  const refresh = useCallback(() => {
    setNotice(null);
    setRefreshing(true);
    setReloadId((value) => value + 1);
  }, []);

  const navigate = useCallback(
    (id: string) => {
      setMenuOpen(false);
      router.push({ pathname: '/student/[section]', params: { section: id } });
    },
    [router],
  );

  const request = useCallback(
    async (path: string, method: string, payload?: unknown) => {
      if (!token) throw new Error('Your student session has expired. Please sign in again.');
      return studentApi<unknown>(path, token, {
        method,
        ...(payload === undefined ? {} : { body: jsonBody(payload) }),
      });
    },
    [token],
  );

  const saveAction = useCallback(
    async (action: () => Promise<void>, successMessage: string) => {
      setSaving(true);
      setNotice(null);
      try {
        await action();
        notify(successMessage, 'success');
        setReloadId((value) => value + 1);
      } catch (error) {
        await handleError(error);
      } finally {
        setSaving(false);
      }
    },
    [handleError, notify],
  );

  const selectDocument = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (result.canceled) return;
      setMessageFile(result.assets[0]);
    } catch (error) {
      await handleError(error);
    }
  }, [handleError]);

  const openFile = useCallback(
    async (path: unknown) => {
      const url = resolveFileUrl(path, API_BASE, token);
      try {
        if (!url) throw new Error('The file has no address.');
        await Linking.openURL(url);
      } catch {
        notify('Could not open the file.', 'error');
      }
    },
    [token, notify],
  );

  const signOutStudent = useCallback(async () => {
    try {
      if (token) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (error) {
      console.error('Student logout request failed:', error);
    } finally {
      await signOut();
      router.replace({ pathname: '/login', params: { reason: 'logged-out' } });
    }
  }, [token, signOut, router]);

  return {
    section,
    sectionInfo,
    token,
    authLoading,
    loading,
    refreshing,
    saving,
    notice,
    menuOpen,
    profile,
    records,
    data,
    form,
    messageFile,
    unreadCount,
    setNotice,
    setMenuOpen,
    setSaving,
    setRecords,
    setData,
    setForm,
    setMessageFile,
    setField,
    notify,
    handleError,
    request,
    saveAction,
    selectDocument,
    openFile,
    uploadAsset,
    signOutStudent,
    refresh,
    navigate,
  };
}
