import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform, useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export type StudentPalette = {
  mode: ThemeMode;
  background: string;
  surface: string;
  surfaceAlt: string;
  elevated: string;
  text: string;
  muted: string;
  faint: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryDeep: string;
  onPrimary: string;
  primarySoft: string;
  primaryBorder: string;
  navy: string;
  onNavy: string;
  gold: string;
  onGold: string;
  goldSoft: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  success: string;
  successSoft: string;
  successBorder: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  info: string;
  infoSoft: string;
  infoBorder: string;
  shadow: string;
  headerGradient: [string, string, string];
  heroGradient: [string, string, string];
  overlay: string;
};

const lightPalette: Omit<StudentPalette, 'mode'> = {
  background: '#F7F8FA',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F2F6',
  elevated: '#FFFFFF',
  text: '#1B2A4A',
  muted: '#5B6781',
  faint: '#9AA4B8',
  border: '#E3E7EE',
  borderStrong: '#CDD4E0',
  primary: '#0F5257',
  primaryDeep: '#0C4246',
  onPrimary: '#FFFFFF',
  primarySoft: '#E6F0F0',
  primaryBorder: '#D1E2E3',
  navy: '#1B2A4A',
  onNavy: '#FFFFFF',
  gold: '#F4B942',
  onGold: '#0D1628',
  goldSoft: '#FEF9E8',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  success: '#16A34A',
  successSoft: '#F0FDF4',
  successBorder: '#BBF7D0',
  warning: '#926F28',
  warningSoft: '#FEF9E8',
  warningBorder: '#FDEFD0',
  info: '#0F5257',
  infoSoft: '#F2F7F7',
  infoBorder: '#D1E2E3',
  shadow: '#1B2A4A',
  headerGradient: ['#1B2A4A', '#1B2A4A', '#1B2A4A'],
  heroGradient: ['#1B2A4A', '#142036', '#0F5257'],
  overlay: 'rgba(13, 22, 40, 0.55)',
};

const darkPalette: Omit<StudentPalette, 'mode'> = {
  background: '#16233E',
  surface: '#1B2A4A',
  surfaceAlt: '#34415D',
  elevated: '#1B2A4A',
  text: '#E3E7EE',
  muted: '#9AA4B8',
  faint: '#5B6781',
  border: 'rgba(255, 255, 255, 0.12)',
  borderStrong: 'rgba(255, 255, 255, 0.18)',
  primary: '#4FB3B8',
  primaryDeep: '#0F5257',
  onPrimary: '#041E20',
  primarySoft: 'rgba(15, 82, 87, 0.35)',
  primaryBorder: 'rgba(79, 179, 184, 0.32)',
  navy: '#142036',
  onNavy: '#F7F8FA',
  gold: '#F4B942',
  onGold: '#0D1628',
  goldSoft: 'rgba(244, 185, 66, 0.16)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  dangerBorder: 'rgba(248, 113, 113, 0.32)',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.14)',
  successBorder: 'rgba(74, 222, 128, 0.32)',
  warning: '#FBBF24',
  warningSoft: 'rgba(244, 185, 66, 0.14)',
  warningBorder: 'rgba(244, 185, 66, 0.32)',
  info: '#9FC4C6',
  infoSoft: 'rgba(15, 82, 87, 0.28)',
  infoBorder: 'rgba(159, 196, 198, 0.3)',
  shadow: '#000000',
  headerGradient: ['#142036', '#142036', '#142036'],
  heroGradient: ['#0D1628', '#1B2A4A', '#0F5257'],
  overlay: 'rgba(0, 0, 0, 0.6)',
};

type StudentThemeValue = {
  mode: ThemeMode;
  colors: StudentPalette;
  toggleTheme: () => void;
};

const THEME_KEY = 'student_theme_preference';
const ThemeContext = createContext<StudentThemeValue | null>(null);

async function readStoredTheme(): Promise<ThemeMode | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') return null;
      const value = localStorage.getItem(THEME_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    }
    const value = await SecureStore.getItemAsync(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

async function writeStoredTheme(mode: ThemeMode) {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, mode);
      return;
    }
    await SecureStore.setItemAsync(THEME_KEY, mode);
  } catch {
    // Theme persistence is best-effort.
  }
}

export function StudentThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [override, setOverride] = useState<ThemeMode | null>(null);

  useEffect(() => {
    let active = true;
    readStoredTheme().then((stored) => {
      if (active && stored) setOverride(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const mode: ThemeMode = override ?? (systemScheme === 'dark' ? 'dark' : 'light');

  const toggleTheme = useCallback(() => {
    setOverride((current) => {
      const next: ThemeMode = (current ?? mode) === 'dark' ? 'light' : 'dark';
      void writeStoredTheme(next);
      return next;
    });
  }, [mode]);

  const value = useMemo<StudentThemeValue>(
    () => ({
      mode,
      colors: { ...(mode === 'dark' ? darkPalette : lightPalette), mode },
      toggleTheme,
    }),
    [mode, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useStudentTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useStudentTheme must be used within StudentThemeProvider');
  return context;
}
