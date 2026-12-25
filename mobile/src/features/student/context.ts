import type { Dispatch, SetStateAction } from 'react';
import type * as DocumentPicker from 'expo-document-picker';

import type { Notice, Row, StudentSectionInfo } from './shared';
import { uploadAsset } from './shared';

export type StudentSectionContext = {
  section: string;
  sectionInfo: StudentSectionInfo;
  token: string | null;
  authLoading: boolean;
  loading: boolean;
  refreshing: boolean;
  saving: boolean;
  notice: Notice | null;
  menuOpen: boolean;
  profile: Row | null;
  records: Row[];
  data: Row | null;
  form: Record<string, string>;
  messageFile: DocumentPicker.DocumentPickerAsset | null;
  unreadCount: number;

  setNotice: Dispatch<SetStateAction<Notice | null>>;
  setMenuOpen: Dispatch<SetStateAction<boolean>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setRecords: Dispatch<SetStateAction<Row[]>>;
  setData: Dispatch<SetStateAction<Row | null>>;
  setForm: Dispatch<SetStateAction<Record<string, string>>>;
  setMessageFile: Dispatch<SetStateAction<DocumentPicker.DocumentPickerAsset | null>>;

  setField: (key: string, value: string) => void;
  notify: (text: string, tone?: Notice['tone']) => void;
  handleError: (error: unknown) => Promise<void>;
  request: (path: string, method: string, payload?: unknown) => Promise<unknown>;
  saveAction: (action: () => Promise<void>, successMessage: string) => Promise<void>;
  selectDocument: () => Promise<void>;
  openFile: (path: unknown) => Promise<void>;
  uploadAsset: typeof uploadAsset;
  signOutStudent: () => Promise<void>;
  refresh: () => void;
  navigate: (id: string) => void;
};

export type SectionProps = {
  ctx: StudentSectionContext;
};
