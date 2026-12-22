import type { Dispatch, SetStateAction } from 'react';
import type * as DocumentPicker from 'expo-document-picker';

import type {
  Notice,
  ParentChild,
  ParentSectionInfo,
  Row,
} from './shared';
import { uploadAsset } from './shared';

export type ParentSectionContext = {
  section: string;
  sectionInfo: ParentSectionInfo;
  token: string | null;
  authLoading: boolean;
  loading: boolean;
  refreshing: boolean;
  saving: boolean;
  notice: Notice | null;
  menuOpen: boolean;
  profile: Row | null;
  children: ParentChild[];
  selectedChildId: number | null;
  selectedChild: ParentChild | null;
  records: Row[];
  data: Row | null;
  form: Record<string, string>;
  messageFile: DocumentPicker.DocumentPickerAsset | null;

  setNotice: Dispatch<SetStateAction<Notice | null>>;
  setMenuOpen: Dispatch<SetStateAction<boolean>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setSelectedChildId: Dispatch<SetStateAction<number | null>>;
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
  downloadDocument: (path: string, fileName: string) => Promise<void>;
  uploadAsset: typeof uploadAsset;
  signOutParent: () => Promise<void>;
  refresh: () => void;
  reloadProfile: () => Promise<void>;
  navigate: (id: string) => void;
};

export type SectionProps = {
  ctx: ParentSectionContext;
};
