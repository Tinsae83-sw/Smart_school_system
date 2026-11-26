import type { Dispatch, SetStateAction } from 'react';
import type * as DocumentPicker from 'expo-document-picker';

import type {
  Notice,
  Row,
  Student,
  TeacherClass,
  TeacherPreferences,
  TeacherSectionInfo,
} from './shared';
import { uploadAsset } from './shared';

export type TeacherSectionContext = {
  section: string;
  sectionInfo: TeacherSectionInfo;
  token: string | null;
  authLoading: boolean;
  loading: boolean;
  refreshing: boolean;
  saving: boolean;
  notice: Notice | null;
  menuOpen: boolean;
  profile: Row | null;
  classes: TeacherClass[];
  selectedClassSubjectId: number | null;
  students: Student[];
  selectedStudentProfile: Row | null;
  classTimetable: Row[];
  records: Row[];
  data: Row | null;
  attendanceDate: string;
  historyDate: string;
  historyRecords: Row[];
  recordedAttendanceDates: string[];
  attendanceSummary: Row | null;
  historyStudentFilter: string;
  historyStatusFilter: string;
  attendanceStatusesByStudent: Record<number, string>;
  allowStudentMark: boolean;
  attendanceLocked: boolean;
  giveAttendanceMark: boolean;
  attendanceMarkValue: string;
  assessmentType: string;
  gradeScores: Record<number, string>;
  gradeMax: string;
  gradeStatus: 'DRAFT' | 'SUBMITTED';
  conductGradesByStudent: Record<number, string>;
  conductComments: Record<number, string>;
  conductObservationDrafts: Record<number, string>;
  conductTerm: string;
  conductAcademicYear: string;
  assignmentMode: 'class' | 'individual';
  assignmentClassIds: number[];
  assignmentStudentIds: number[];
  individualAssignmentTitles: Record<number, string>;
  editingLessonPlanId: number | null;
  selectedContactId: number | null;
  form: Record<string, string>;
  preferences: TeacherPreferences;
  fileAsset: DocumentPicker.DocumentPickerAsset | null;
  messageFile: DocumentPicker.DocumentPickerAsset | null;
  profileImageAsset: DocumentPicker.DocumentPickerAsset | null;
  activeClass: TeacherClass | undefined;
  classId: number | undefined;
  contacts: Row[];

  setNotice: Dispatch<SetStateAction<Notice | null>>;
  setMenuOpen: Dispatch<SetStateAction<boolean>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setSelectedClassSubjectId: Dispatch<SetStateAction<number | null>>;
  setSelectedStudentProfile: Dispatch<SetStateAction<Row | null>>;
  setRecords: Dispatch<SetStateAction<Row[]>>;
  setData: Dispatch<SetStateAction<Row | null>>;
  setAttendanceDate: Dispatch<SetStateAction<string>>;
  setHistoryDate: Dispatch<SetStateAction<string>>;
  setHistoryRecords: Dispatch<SetStateAction<Row[]>>;
  setRecordedAttendanceDates: Dispatch<SetStateAction<string[]>>;
  setAttendanceSummary: Dispatch<SetStateAction<Row | null>>;
  setHistoryStudentFilter: Dispatch<SetStateAction<string>>;
  setHistoryStatusFilter: Dispatch<SetStateAction<string>>;
  setAttendanceStatusesByStudent: Dispatch<SetStateAction<Record<number, string>>>;
  setAllowStudentMark: Dispatch<SetStateAction<boolean>>;
  setAttendanceLocked: Dispatch<SetStateAction<boolean>>;
  setGiveAttendanceMark: Dispatch<SetStateAction<boolean>>;
  setAttendanceMarkValue: Dispatch<SetStateAction<string>>;
  setAssessmentType: Dispatch<SetStateAction<string>>;
  setGradeScores: Dispatch<SetStateAction<Record<number, string>>>;
  setGradeMax: Dispatch<SetStateAction<string>>;
  setGradeStatus: Dispatch<SetStateAction<'DRAFT' | 'SUBMITTED'>>;
  setConductGradesByStudent: Dispatch<SetStateAction<Record<number, string>>>;
  setConductComments: Dispatch<SetStateAction<Record<number, string>>>;
  setConductObservationDrafts: Dispatch<SetStateAction<Record<number, string>>>;
  setConductTerm: Dispatch<SetStateAction<string>>;
  setConductAcademicYear: Dispatch<SetStateAction<string>>;
  setAssignmentMode: Dispatch<SetStateAction<'class' | 'individual'>>;
  setAssignmentClassIds: Dispatch<SetStateAction<number[]>>;
  setAssignmentStudentIds: Dispatch<SetStateAction<number[]>>;
  setIndividualAssignmentTitles: Dispatch<SetStateAction<Record<number, string>>>;
  setEditingLessonPlanId: Dispatch<SetStateAction<number | null>>;
  setSelectedContactId: Dispatch<SetStateAction<number | null>>;
  setForm: Dispatch<SetStateAction<Record<string, string>>>;
  setPreferences: Dispatch<SetStateAction<TeacherPreferences>>;
  setFileAsset: Dispatch<SetStateAction<DocumentPicker.DocumentPickerAsset | null>>;
  setMessageFile: Dispatch<SetStateAction<DocumentPicker.DocumentPickerAsset | null>>;
  setProfileImageAsset: Dispatch<SetStateAction<DocumentPicker.DocumentPickerAsset | null>>;

  setField: (key: string, value: string) => void;
  notify: (text: string, tone?: Notice['tone']) => void;
  handleError: (error: unknown) => Promise<void>;
  request: (path: string, method: string, payload?: unknown) => Promise<unknown>;
  saveAction: (action: () => Promise<void>, successMessage: string) => Promise<void>;
  selectDocument: (forMessage?: boolean) => Promise<void>;
  uploadAsset: typeof uploadAsset;
  signOutTeacher: () => Promise<void>;
  refresh: () => void;
  navigate: (id: string) => void;
};

export type SectionProps = {
  ctx: TeacherSectionContext;
};
