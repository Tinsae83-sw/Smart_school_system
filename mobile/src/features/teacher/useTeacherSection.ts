import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';

import { useTeacherAuth } from '@/contexts/teacher-auth';
import { resolveFileUrl } from '@/lib/file-url';
import { API_BASE, jsonBody, teacherApi, TeacherApiError } from '@/lib/teacher-api';

import type { TeacherSectionContext } from './context';
import {
  asArray,
  getStudentRoster,
  navigation,
  uploadAsset,
  type Notice,
  type Row,
  type Student,
  type TeacherClass,
  type TeacherPreferences,
} from './shared';

export function useTeacherSection(section: string): TeacherSectionContext {
  const router = useRouter();
  const { token, loading: authLoading, signOut } = useTeacherAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadId, setReloadId] = useState(0);
  const [profile, setProfile] = useState<Row | null>(null);
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [selectedClassSubjectId, setSelectedClassSubjectId] = useState<number | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudentProfile, setSelectedStudentProfile] = useState<Row | null>(null);
  const [classTimetable, setClassTimetable] = useState<Row[]>([]);
  const [records, setRecords] = useState<Row[]>([]);
  const [data, setData] = useState<Row | null>(null);
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [historyDate, setHistoryDate] = useState(new Date().toISOString().slice(0, 10));
  const [historyRecords, setHistoryRecords] = useState<Row[]>([]);
  const [recordedAttendanceDates, setRecordedAttendanceDates] = useState<string[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<Row | null>(null);
  const [historyStudentFilter, setHistoryStudentFilter] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [attendanceStatusesByStudent, setAttendanceStatusesByStudent] = useState<Record<number, string>>({});
  const [allowStudentMark, setAllowStudentMark] = useState(false);
  const [attendanceLocked, setAttendanceLocked] = useState(false);
  const [giveAttendanceMark, setGiveAttendanceMark] = useState(false);
  const [attendanceMarkValue, setAttendanceMarkValue] = useState('10');
  const [assessmentType, setAssessmentType] = useState('TEST');
  const [gradeScores, setGradeScores] = useState<Record<number, string>>({});
  const [gradeMax, setGradeMax] = useState('20');
  const [gradeStatus, setGradeStatus] = useState<'DRAFT' | 'SUBMITTED'>('DRAFT');
  const [conductGradesByStudent, setConductGradesByStudent] = useState<Record<number, string>>({});
  const [conductComments, setConductComments] = useState<Record<number, string>>({});
  const [conductObservationDrafts, setConductObservationDrafts] = useState<Record<number, string>>({});
  const [conductTerm, setConductTerm] = useState('1');
  const [conductAcademicYear, setConductAcademicYear] = useState(String(new Date().getFullYear()));
  const [assignmentMode, setAssignmentMode] = useState<'class' | 'individual'>('class');
  const [assignmentClassIds, setAssignmentClassIds] = useState<number[]>([]);
  const [assignmentStudentIds, setAssignmentStudentIds] = useState<number[]>([]);
  const [individualAssignmentTitles, setIndividualAssignmentTitles] = useState<Record<number, string>>({});
  const [editingLessonPlanId, setEditingLessonPlanId] = useState<number | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [preferences, setPreferences] = useState<TeacherPreferences>({
    email_notifications: true,
    assignment_reminders: true,
    grade_notifications: true,
    attendance_alerts: false,
  });
  const [fileAsset, setFileAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [messageFile, setMessageFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [profileImageAsset, setProfileImageAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);

  const activeClass = classes.find((item) => item.class_subject_id === selectedClassSubjectId);
  const classId = activeClass?.class_id ?? activeClass?.school_class?.class_id;
  const sectionInfo = navigation.find((item) => item.id === section) || navigation[0];
  const contacts = useMemo(() => {
    const studentsList = asArray<Row>(data?.contacts?.students);
    const parentsList = asArray<Row>(data?.contacts?.parents);
    return [...studentsList, ...parentsList];
  }, [data]);

  const setField = useCallback((key: string, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const notify = useCallback((text: string, tone: Notice['tone'] = 'info') => {
    setNotice({ text, tone });
  }, []);

  const handleError = useCallback(
    async (error: unknown) => {
      if (error instanceof TeacherApiError && error.status === 401) {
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

  useEffect(() => {
    if (!token) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [profileData, classesData] = await Promise.all([
          teacherApi<Row>('/teacher/profile', token),
          teacherApi<TeacherClass[]>('/teacher/classes', token),
        ]);
        if (!active) return;
        setProfile(profileData);
        const classList = asArray<TeacherClass>(classesData);
        setClasses(classList);
        const chosenId =
          selectedClassSubjectId && classList.some((item) => item.class_subject_id === selectedClassSubjectId)
            ? selectedClassSubjectId
            : classList[0]?.class_subject_id ?? null;
        if (selectedClassSubjectId !== chosenId) setSelectedClassSubjectId(chosenId);
        setAssignmentClassIds((current) =>
          current.length && current.every((id) => classList.some((item) => item.class_subject_id === id))
            ? current
            : chosenId ? [chosenId] : [],
        );
        const chosenClass = classList.find((item) => item.class_subject_id === chosenId);
        const chosenClassId = chosenClass?.class_id ?? chosenClass?.school_class?.class_id;

        if (section === 'dashboard') {
          setData(await teacherApi<Row>('/teacher/dashboard', token));
        } else if (section === 'classes') {
          if (chosenClassId) {
            const [roster, timetable] = await Promise.all([
              teacherApi<unknown>(`/teacher/classes/${chosenClassId}/roster`, token),
              teacherApi<unknown>(`/teacher/classes/${chosenClassId}/timetable`, token),
            ]);
            setStudents(getStudentRoster(roster));
            setClassTimetable(asArray<Row>(timetable));
          } else {
            setStudents([]);
            setClassTimetable([]);
          }
        } else if (section === 'attendance') {
          if (chosenId) {
            const response = await teacherApi<Row>(
              `/teacher/attendance?classId=${chosenId}&date=${encodeURIComponent(attendanceDate)}`,
              token,
            );
            const roster = getStudentRoster(
              await teacherApi<unknown>(`/teacher/classes/${chosenClassId}/roster`, token),
            );
            const attendanceRows = asArray<Row>(response.entries);
            const rows =
              attendanceRows.length > 0
                ? attendanceRows
                : roster.map((student) => ({
                    student_id: student.student_id,
                    student_number: student.student_number,
                    student_name: studentNameForRoster(student),
                    status: 'PRESENT',
                    remarks: '',
                  }));
            setRecords(rows);
            setAllowStudentMark(Boolean(response.allow_student_mark));
            setAttendanceLocked(Boolean(response.is_locked));
            setGiveAttendanceMark(Boolean(response.give_mark));
            setAttendanceMarkValue(String(response.mark_value || 10));
            setAttendanceStatusesByStudent(
              Object.fromEntries(rows.map((row) => [row.student_id, row.status || 'PRESENT'])),
            );
          } else {
            setRecords([]);
          }
        } else if (section === 'assignments') {
          const [assignmentData, roster] = await Promise.all([
            teacherApi<unknown>('/teacher/assignments', token),
            chosenClassId
              ? teacherApi<unknown>(`/teacher/classes/${chosenClassId}/roster`, token)
              : Promise.resolve([]),
          ]);
          setRecords(asArray<Row>(assignmentData));
          setStudents(getStudentRoster(roster));
        } else if (section === 'grades' || section === 'performance') {
          if (chosenClassId) {
            const [roster, gradeData] = await Promise.all([
              teacherApi<unknown>(`/teacher/classes/${chosenClassId}/roster`, token),
              teacherApi<Row>(`/teacher/grades/${chosenClassId}`, token),
            ]);
            const studentList = getStudentRoster(roster);
            setStudents(studentList);
            setData(gradeData);
            const marks = asArray<Row>(gradeData.student_marks);
            setGradeScores(
              Object.fromEntries(
                studentList.map((student) => {
                  const record = marks.find((item) => item.student_id === student.student_id);
                  const score = record?.marks?.[assessmentType];
                  return [student.student_id, score === undefined || score === null ? '' : String(score)];
                }),
              ),
            );
          } else {
            setStudents([]);
            setData(null);
          }
        } else if (section === 'conduct') {
          if (chosenClassId) {
            const [roster, conductData] = await Promise.all([
              teacherApi<unknown>(`/teacher/classes/${chosenClassId}/roster`, token),
              teacherApi<unknown>(
                `/teacher/conduct/${chosenClassId}?term=${encodeURIComponent(conductTerm)}&academic_year=${encodeURIComponent(conductAcademicYear)}`,
                token,
              ),
            ]);
            const studentList = getStudentRoster(roster);
            const conductRows = asArray<Row>(conductData);
            setStudents(studentList);
            setRecords(conductRows);
            setConductGradesByStudent(
              Object.fromEntries(
                studentList.map((student) => [
                  student.student_id,
                  conductRows.find((row) => row.student_id === student.student_id)?.grade || 'B',
                ]),
              ),
            );
          }
        } else if (section === 'lesson-plans') {
          setRecords(asArray<Row>(await teacherApi<unknown>('/teacher/lesson-plans', token)));
        } else if (section === 'materials') {
          setRecords(asArray<Row>(await teacherApi<unknown>('/teacher/materials', token)));
        } else if (section === 'online-classes') {
          setRecords(asArray<Row>(await teacherApi<unknown>('/teacher/online-classes', token)));
        } else if (section === 'messages') {
          const [messages, contactData] = await Promise.all([
            teacherApi<unknown>('/teacher/messages', token),
            teacherApi<Row>('/teacher/contacts', token),
          ]);
          setRecords(asArray<Row>(messages));
          setData({ contacts: contactData });
        } else if (section === 'notifications') {
          setRecords(asArray<Row>(await teacherApi<unknown>('/teacher/notifications', token)));
        } else if (section === 'activity-log') {
          setRecords(asArray<Row>(await teacherApi<unknown>('/teacher/activity-log', token)));
        } else if (section === 'reports') {
          setStudents(
            chosenClassId
              ? getStudentRoster(await teacherApi<unknown>(`/teacher/classes/${chosenClassId}/roster`, token))
              : [],
          );
        } else if (section === 'exams') {
          setRecords(asArray<Row>(await teacherApi<unknown>('/teacher/exams', token)));
        } else if (section === 'profile') {
          setData(profileData);
          setField('profile_name', String(profileData.full_name || ''));
          setField('profile_email', String(profileData.email || ''));
          setField('profile_phone', String(profileData.phone_number || ''));
          setField('profile_qualification', String(profileData.qualification || ''));
        } else if (section === 'settings') {
          const settings = await teacherApi<Row>('/teacher/settings', token);
          const savedPrefs =
            typeof settings.notification_preferences === 'string'
              ? JSON.parse(settings.notification_preferences)
              : settings.notification_preferences || {};
          setData(settings);
          setPreferences((current) => ({ ...current, ...savedPrefs }));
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
  }, [
    token,
    section,
    selectedClassSubjectId,
    attendanceDate,
    assessmentType,
    conductTerm,
    conductAcademicYear,
    reloadId,
    handleError,
    setField,
  ]);

  // Loading data must not clear the notice: every save reloads the section, and
  // the teacher would never see that it worked. A notice belongs to the class,
  // date or term it was shown for, so choosing another one clears it.
  const selectionSetters = useMemo(() => {
    const clearingNotice =
      <T,>(setValue: Dispatch<SetStateAction<T>>): Dispatch<SetStateAction<T>> =>
      (value) => {
        setNotice(null);
        setValue(value);
      };
    return {
      setSelectedClassSubjectId: clearingNotice(setSelectedClassSubjectId),
      setAttendanceDate: clearingNotice(setAttendanceDate),
      setAssessmentType: clearingNotice(setAssessmentType),
      setConductTerm: clearingNotice(setConductTerm),
      setConductAcademicYear: clearingNotice(setConductAcademicYear),
    };
  }, []);

  const refresh = useCallback(() => {
    setNotice(null);
    setRefreshing(true);
    setReloadId((value) => value + 1);
  }, []);

  const navigate = useCallback(
    (id: string) => {
      setMenuOpen(false);
      router.push({ pathname: '/teacher/[section]', params: { section: id } });
    },
    [router],
  );

  const request = useCallback(
    async (path: string, method: string, payload?: unknown) => {
      if (!token) throw new Error('Your teacher session has expired. Please sign in again.');
      return teacherApi<unknown>(path, token, {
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

  const selectDocument = useCallback(
    async (forMessage = false) => {
      try {
        const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
        if (result.canceled) return;
        const asset = result.assets[0];
        if (forMessage) setMessageFile(asset);
        else setFileAsset(asset);
      } catch (error) {
        await handleError(error);
      }
    },
    [handleError],
  );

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

  const signOutTeacher = useCallback(async () => {
    try {
      if (token) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (error) {
      console.error('Teacher logout request failed:', error);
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
    classes,
    selectedClassSubjectId,
    students,
    selectedStudentProfile,
    classTimetable,
    records,
    data,
    attendanceDate,
    historyDate,
    historyRecords,
    recordedAttendanceDates,
    attendanceSummary,
    historyStudentFilter,
    historyStatusFilter,
    attendanceStatusesByStudent,
    allowStudentMark,
    attendanceLocked,
    giveAttendanceMark,
    attendanceMarkValue,
    assessmentType,
    gradeScores,
    gradeMax,
    gradeStatus,
    conductGradesByStudent,
    conductComments,
    conductObservationDrafts,
    conductTerm,
    conductAcademicYear,
    assignmentMode,
    assignmentClassIds,
    assignmentStudentIds,
    individualAssignmentTitles,
    editingLessonPlanId,
    selectedContactId,
    form,
    preferences,
    fileAsset,
    messageFile,
    profileImageAsset,
    activeClass,
    classId,
    contacts,
    setNotice,
    setMenuOpen,
    setSaving,
    ...selectionSetters,
    setSelectedStudentProfile,
    setRecords,
    setData,
    setHistoryDate,
    setHistoryRecords,
    setRecordedAttendanceDates,
    setAttendanceSummary,
    setHistoryStudentFilter,
    setHistoryStatusFilter,
    setAttendanceStatusesByStudent,
    setAllowStudentMark,
    setAttendanceLocked,
    setGiveAttendanceMark,
    setAttendanceMarkValue,
    setGradeScores,
    setGradeMax,
    setGradeStatus,
    setConductGradesByStudent,
    setConductComments,
    setConductObservationDrafts,
    setAssignmentMode,
    setAssignmentClassIds,
    setAssignmentStudentIds,
    setIndividualAssignmentTitles,
    setEditingLessonPlanId,
    setSelectedContactId,
    setForm,
    setPreferences,
    setFileAsset,
    setMessageFile,
    setProfileImageAsset,
    setField,
    notify,
    handleError,
    request,
    saveAction,
    selectDocument,
    openFile,
    uploadAsset,
    signOutTeacher,
    refresh,
    navigate,
  };
}

function studentNameForRoster(student: Student) {
  return student.user?.full_name || student.full_name || `Student #${student.student_id}`;
}
