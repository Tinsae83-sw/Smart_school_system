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
  background: '#F4F6FA',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F3F8',
  elevated: '#FFFFFF',
  text: '#17233D',
  muted: '#5C6B87',
  faint: '#8A97B0',
  border: '#E4E9F2',
  borderStrong: '#D3DAE8',
  primary: '#0F5257',
  primaryDeep: '#0A3B3F',
  onPrimary: '#FFFFFF',
  primarySoft: '#E4F0F1',
  primaryBorder: '#C3DCDE',
  navy: '#1B2A4A',
  onNavy: '#FFFFFF',
  gold: '#F4B942',
  onGold: '#1B2A4A',
  goldSoft: '#FDF3DC',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#F5C6C6',
  success: '#15803D',
  successSoft: '#ECFDF3',
  successBorder: '#BEE8CC',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  warningBorder: '#F3DFA8',
  info: '#1D4ED8',
  infoSoft: '#EFF6FF',
  infoBorder: '#C7D9F8',
  shadow: '#1B2A4A',
  headerGradient: ['#0A1A2F', '#0F2E44', '#0F5257'],
  heroGradient: ['#0A1A2F', '#0F2E44', '#0F5257'],
  overlay: 'rgba(11, 20, 38, 0.55)',
};

const darkPalette: Omit<StudentPalette, 'mode'> = {
  background: '#0B1220',
  surface: '#131C30',
  surfaceAlt: '#1A2440',
  elevated: '#1E2A47',
  text: '#F2F5FA',
  muted: '#A3AEC8',
  faint: '#6E7B96',
  border: 'rgba(148, 163, 196, 0.14)',
  borderStrong: 'rgba(148, 163, 196, 0.26)',
  primary: '#4FB3B8',
  primaryDeep: '#2E7E84',
  onPrimary: '#052E32',
  primarySoft: 'rgba(79, 179, 184, 0.14)',
  primaryBorder: 'rgba(79, 179, 184, 0.34)',
  navy: '#24324F',
  onNavy: '#F2F5FA',
  gold: '#F4B942',
  onGold: '#1B2A4A',
  goldSoft: 'rgba(244, 185, 66, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.12)',
  dangerBorder: 'rgba(248, 113, 113, 0.32)',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.12)',
  successBorder: 'rgba(74, 222, 128, 0.32)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.12)',
  warningBorder: 'rgba(251, 191, 36, 0.32)',
  info: '#93B4F5',
  infoSoft: 'rgba(147, 180, 245, 0.12)',
  infoBorder: 'rgba(147, 180, 245, 0.32)',
  shadow: '#000000',
  headerGradient: ['#060D1C', '#0D1B33', '#0F3B41'],
  heroGradient: ['#060D1C', '#0D1B33', '#0F3B41'],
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
