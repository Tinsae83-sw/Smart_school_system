import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';

import { useParentAuth } from '@/contexts/parent-auth';
import { API_BASE, jsonBody, parentApi, ParentApiError } from '@/lib/parent-api';

import type { ParentSectionContext } from './context';
import { localizedNavigation, useParentT } from './i18n';
import {
  asArray,
  childName,
  uploadAsset,
  type Notice,
  type ParentChild,
  type Row,
} from './shared';

export function useParentSection(section: string): ParentSectionContext {
  const router = useRouter();
  const { token, loading: authLoading, signOut } = useParentAuth();
  const t = useParentT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadId, setReloadId] = useState(0);
  const [profile, setProfile] = useState<Row | null>(null);
  const [children, setChildren] = useState<ParentChild[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [records, setRecords] = useState<Row[]>([]);
  const [data, setData] = useState<Row | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [messageFile, setMessageFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);

  const selectedChild =
    children.find((child) => Number(child.student_id) === Number(selectedChildId)) || null;
  const navItems = localizedNavigation(t);
  const sectionInfo = navItems.find((item) => item.id === section) || navItems[0];
  const childId = selectedChildId ?? undefined;

  const setField = useCallback((key: string, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const notify = useCallback((text: string, tone: Notice['tone'] = 'info') => {
    setNotice({ text, tone });
  }, []);

  const handleError = useCallback(
    async (error: unknown) => {
      if (error instanceof ParentApiError && error.status === 401) {
        await signOut();
        router.replace({ pathname: '/login', params: { reason: 'expired' } });
        return;
      }
      const message = error instanceof Error ? error.message : t.errors.generic;
      notify(message, 'error');
    },
    [router, signOut, notify, t],
  );

  useEffect(() => {
    if (!authLoading && !token) router.replace('/login');
  }, [authLoading, token, router]);

  // Load the parent profile once per session.
  useEffect(() => {
    if (!token) return;
    let active = true;
    parentApi<Row>('/parent/profile', token)
      .then((profileData) => {
        if (!active) return;
        setProfile(profileData);
        setField('profile_name', String(profileData.full_name || profileData.name || ''));
        setField('profile_email', String(profileData.email || ''));
        setField('profile_phone', String(profileData.phone_number || ''));
        setField('profile_relationship', String(profileData.relationship || ''));
        setField('profile_address', String(profileData.address || ''));
        setField('profile_language', String(profileData.preferred_language || ''));
      })
      .catch((error: unknown) => {
        if (active) void handleError(error);
      });
    return () => {
      active = false;
    };
  }, [token, handleError, setField]);

  // Load linked children; default to the first one.
  useEffect(() => {
    if (!token) return;
    let active = true;
    parentApi<unknown>('/parent/children', token)
      .then((response) => {
        if (!active) return;
        const payload = response as Row;
        const list = asArray<ParentChild>(
          Array.isArray(response) ? response : payload?.children ?? payload,
        );
        setChildren(list);
        setSelectedChildId((current) => {
          if (current && list.some((child) => Number(child.student_id) === Number(current))) {
            return current;
          }
          return list[0]?.student_id ?? null;
        });
      })
      .catch((error: unknown) => {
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
          if (childId) {
            const [dashboardData, notificationData] = await Promise.all([
              parentApi<Row>(`/parent/children/${childId}/dashboard`, token),
              parentApi<unknown>('/parent/notifications', token),
            ]);
            if (!active) return;
            setData(dashboardData);
            setRecords(asArray<Row>(notificationData));
          } else {
            setData(null);
            setRecords([]);
          }
        } else if (section === 'grades') {
          if (childId) {
            const [gradesData, transcriptData, distributionData] = await Promise.all([
              parentApi<unknown>(`/parent/children/${childId}/grades`, token),
              parentApi<unknown>(`/parent/children/${childId}/transcript`, token),
              parentApi<unknown>(`/parent/children/${childId}/grade-distribution`, token),
            ]);
            if (!active) return;
            setData({
              grades: gradesData,
              transcript: transcriptData,
              grade_distribution: distributionData,
            });
          } else {
            setData(null);
          }
        } else if (section === 'attendance') {
          if (childId) {
            const [attendanceData, summaryData] = await Promise.all([
              parentApi<unknown>(`/parent/children/${childId}/attendance`, token),
              parentApi<unknown>(`/parent/children/${childId}/attendance/summary`, token),
            ]);
            if (!active) return;
            setRecords(asArray<Row>(attendanceData));
            setData({ summary: summaryData });
          } else {
            setRecords([]);
            setData(null);
          }
        } else if (section === 'assignments') {
          if (childId) {
            const assignmentData = await parentApi<unknown>(
              `/parent/children/${childId}/assignments`,
              token,
            );
            if (!active) return;
            setRecords(asArray<Row>(assignmentData));
          } else {
            setRecords([]);
          }
        } else if (section === 'conduct') {
          if (childId) {
            const [conductData, peerData] = await Promise.all([
              parentApi<unknown>(`/parent/children/${childId}/conduct`, token),
              parentApi<unknown>(`/parent/children/${childId}/peer-evaluations`, token),
            ]);
            if (!active) return;
            setRecords(asArray<Row>(conductData));
            setData({ peer_evaluations: peerData });
          } else {
            setRecords([]);
            setData(null);
          }
        } else if (section === 'messages') {
          const [messageData, contactData] = await Promise.all([
            parentApi<unknown>('/parent/messages', token),
            parentApi<unknown>('/parent/contacts', token),
          ]);
          if (!active) return;
          setRecords(asArray<Row>(messageData));
          setData({ contacts: contactData });
        } else if (section === 'notifications') {
          const notificationData = await parentApi<unknown>('/parent/notifications', token);
          if (!active) return;
          setRecords(asArray<Row>(notificationData));
        } else if (section === 'conferences') {
          const [scheduleData, historyData] = await Promise.all([
            parentApi<Row>('/parent/conferences/schedule', token),
            parentApi<Row>('/parent/conferences/history', token),
          ]);
          if (!active) return;
          setData({
            conferences: asArray<Row>(scheduleData?.conferences),
            teachers_by_student: scheduleData?.teachers_by_student ?? {},
            history: asArray<Row>(historyData?.history),
          });
          setRecords(asArray<Row>(historyData?.history));
        } else if (section === 'support') {
          const grievancesData = await parentApi<Row>('/parent/grievances', token).catch(() => ({ grievances: [] }));
          if (!active) return;
          setRecords(asArray<Row>(grievancesData?.grievances ?? grievancesData));
          setData(null);
        } else if (section === 'child-association') {
          setData(null);
          setRecords([]);
        } else if (section === 'profile') {
          setData(profile);
        } else if (section === 'payments') {
          setData(null);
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
  }, [token, section, childId, reloadId, profile, handleError, setField]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    setReloadId((value) => value + 1);
  }, []);

  const navigate = useCallback(
    (id: string) => {
      setMenuOpen(false);
      router.push({ pathname: '/parent/[section]', params: { section: id } });
    },
    [router],
  );

  const request = useCallback(
    async (path: string, method: string, payload?: unknown) => {
      if (!token) throw new Error(t.errors.sessionExpired);
      return parentApi<unknown>(path, token, {
        method,
        ...(payload === undefined ? {} : { body: jsonBody(payload) }),
      });
    },
    [token, t],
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

  const signOutParent = useCallback(async () => {
    try {
      if (token) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (error) {
      console.error('Parent logout request failed:', error);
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
    children,
    selectedChildId,
    selectedChild,
    records,
    data,
    form,
    messageFile,
    setNotice,
    setMenuOpen,
    setSaving,
    setSelectedChildId,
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
    uploadAsset,
    signOutParent,
    refresh,
    navigate,
  };
}

export { childName };
