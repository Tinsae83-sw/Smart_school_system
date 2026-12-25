import { useCallback, useEffect, useState, type SetStateAction } from 'react';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';

import { useParentAuth } from '@/contexts/parent-auth';
import { downloadPdf } from '@/lib/download-pdf';
import { resolveFileUrl } from '@/lib/file-url';
import { API_BASE, jsonBody, parentApi, ParentApiError } from '@/lib/parent-api';

import type { ParentSectionContext } from './context';
import { localizedNavigation, useParentT } from './i18n';
import {
  asArray,
  attendanceRows,
  childName,
  profileFormValues,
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

  const showProfile = useCallback((profileData: Row) => {
    setProfile(profileData);
    setForm((current) => ({ ...current, ...profileFormValues(profileData) }));
  }, []);

  const reloadProfile = useCallback(async () => {
    if (token) showProfile(await parentApi<Row>('/parent/profile', token));
  }, [token, showProfile]);

  // Load the parent profile once per session.
  useEffect(() => {
    if (!token) return;
    let active = true;
    parentApi<Row>('/parent/profile', token)
      .then((profileData) => {
        if (active) showProfile(profileData);
      })
      .catch((error: unknown) => {
        if (active) void handleError(error);
      });
    return () => {
      active = false;
    };
  }, [token, showProfile, handleError]);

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
            setRecords(attendanceRows(attendanceData));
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
        } else {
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
  }, [token, section, childId, reloadId, handleError]);

  // Loading data must not clear the notice: every save reloads the section, and
  // the parent would never see that it worked.
  const selectChild = useCallback((value: SetStateAction<number | null>) => {
    setNotice(null);
    setSelectedChildId(value);
  }, []);

  const refresh = useCallback(() => {
    setNotice(null);
    setRefreshing(true);
    setReloadId((value) => value + 1);
    if (section === 'profile') reloadProfile().catch(handleError);
  }, [section, reloadProfile, handleError]);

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

  const openFile = useCallback(
    async (path: unknown) => {
      const url = resolveFileUrl(path, API_BASE, token);
      try {
        if (!url) throw new Error('The file has no address.');
        await Linking.openURL(url);
      } catch {
        notify(t.errors.couldNotOpenFile, 'error');
      }
    },
    [token, notify, t],
  );

  const downloadDocument = useCallback(
    async (path: string, fileName: string) => {
      // Only paths of our own server: the token must not reach another site.
      const url = path.startsWith('/') ? resolveFileUrl(path, API_BASE, null) : null;
      setNotice(null);
      setSaving(true);
      try {
        if (!token || !url) throw new Error('The document has no address on the school server.');
        await downloadPdf(url, token, fileName);
      } catch {
        notify(t.errors.downloadFailed, 'error');
      } finally {
        setSaving(false);
      }
    },
    [token, notify, t],
  );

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
    setSelectedChildId: selectChild,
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
    downloadDocument,
    uploadAsset,
    signOutParent,
    refresh,
    reloadProfile,
    navigate,
  };
}

export { childName };
