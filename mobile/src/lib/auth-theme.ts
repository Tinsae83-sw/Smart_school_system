import { useColorScheme } from 'react-native';

export type AuthTheme = {
  page: string;
  surface: string;
  border: string;
  heading: string;
  brand: string;
  label: string;
  muted: string;
  field: string;
  fieldBorder: string;
  primary: string;
  pressed: string;
  disabled: string;
  link: string;
  noticeBackground: string;
  noticeBorder: string;
  noticeText: string;
  error: string;
};

const lightTheme: AuthTheme = {
  page: '#F0F2F6',
  surface: '#FFFFFF',
  border: '#E3E7EE',
  heading: '#16233E',
  brand: '#142036',
  label: '#46536E',
  muted: '#5B6781',
  field: '#FFFFFF',
  fieldBorder: '#CDD4E0',
  primary: '#142036',
  pressed: '#0D1628',
  disabled: '#9AA4B8',
  link: '#0A363A',
  noticeBackground: '#F2F7F7',
  noticeBorder: '#D1E2E3',
  noticeText: '#072A2D',
  error: '#DC2626',
};

const darkTheme: AuthTheme = {
  page: '#16233E',
  surface: '#1B2A4A',
  border: '#34415D',
  heading: '#F7F8FA',
  brand: '#9FC4C6',
  label: '#CDD4E0',
  muted: '#9AA4B8',
  field: '#34415D',
  fieldBorder: '#46536E',
  primary: '#142036',
  pressed: '#0D1628',
  disabled: '#9AA4B8',
  link: '#B9D2D3',
  noticeBackground: '#021213',
  noticeBorder: '#072A2D',
  noticeText: '#D1E2E3',
  error: '#F87171',
};

export function useAuthTheme(): AuthTheme {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}
