import { useLanguage } from '@/contexts/language';

import { navigation, type ParentSectionInfo } from './shared';
import { parentTranslations, type ParentTranslations } from './translations';

export function useParentT(): ParentTranslations {
  const { language } = useLanguage();
  return parentTranslations[language === 'am' ? 'am' : 'en'];
}

export function localizedNavigation(t: ParentTranslations): ParentSectionInfo[] {
  return navigation.map((item) => ({
    ...item,
    title: t.nav[item.id as keyof typeof t.nav] ?? item.title,
  }));
}
