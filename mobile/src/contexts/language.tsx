import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';

type Language = 'en' | 'am';

type LanguageValue = {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
};

const LANGUAGE_KEY = 'app_language';
const LanguageContext = createContext<LanguageValue | null>(null);

async function getStoredLanguage(): Promise<Language | null> {
  let saved: string | null = null;
  if (Platform.OS === 'web') {
    saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(LANGUAGE_KEY);
  } else {
    saved = await SecureStore.getItemAsync(LANGUAGE_KEY);
  }
  return saved === 'en' || saved === 'am' ? saved : null;
}

async function storeLanguage(lang: Language) {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LANGUAGE_KEY, lang);
    return;
  }
  await SecureStore.setItemAsync(LANGUAGE_KEY, lang);
}

export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    let active = true;
    getStoredLanguage()
      .then((saved) => {
        if (active && saved) setLanguageState(saved);
      })
      .catch((error: unknown) => {
        console.error('Unable to restore language preference:', error);
      });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    void storeLanguage(lang).catch((error: unknown) => {
      console.error('Unable to save language preference:', error);
    });
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'am' : 'en');
  }, [language, setLanguage]);

  const value = useMemo(
    () => ({ language, setLanguage, toggleLanguage }),
    [language, setLanguage, toggleLanguage],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider');
  return context;
}
