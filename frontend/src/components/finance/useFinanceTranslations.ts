"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { vpAdministrationTranslations } from "@/translations/vp-administration";
import { principalTranslations } from "@/translations/principal";
import type { FinancePageTranslations } from "./types";

export function useFinanceTranslations() {
  const { language } = useLanguage();
  const t = vpAdministrationTranslations[language].financePage as FinancePageTranslations;
  const schoolName = principalTranslations[language].yekatitSchool;
  return { language, t, schoolName };
}
