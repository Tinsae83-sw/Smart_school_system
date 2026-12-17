import { useCallback } from 'react';

import { useLanguage } from '@/contexts/language';
import { translateMobileText } from './mobile-translations';

export function useMobileT() {
  const { language } = useLanguage();
  return useCallback((text: string) => translateMobileText(text, language), [language]);
}

export function useMobileLanguage() {
  return useLanguage().language;
}
