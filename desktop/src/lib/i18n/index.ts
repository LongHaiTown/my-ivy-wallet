import { useCallback } from "react";
import { en, type TranslationKey } from "@/lib/i18n/en";
import { vi } from "@/lib/i18n/vi";
import { getLocaleTag, type AppLanguage } from "@/lib/i18n/types";
import { useSettings } from "@/lib/settings";

export {
  SUPPORTED_LANGUAGES,
  getLocaleTag,
  normalizeLanguage,
  type AppLanguage,
} from "@/lib/i18n/types";
export type { TranslationKey } from "@/lib/i18n/en";

const DICTIONARIES: Record<AppLanguage, Record<TranslationKey, string>> = {
  en,
  vi,
};

export type TranslationParams = Record<string, string | number>;

/**
 * Pure translation lookup usable outside React components.
 */
export function translate(
  lang: AppLanguage,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dict = DICTIONARIES[lang] ?? DICTIONARIES.vi;
  let template: string = dict[key] ?? DICTIONARIES.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

/**
 * React hook returning the active language, BCP-47 locale tag, and typed `t()` helper.
 */
export function useI18n() {
  const {
    settings: { language },
    updateSettings,
  } = useSettings();

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams) =>
      translate(language, key, params),
    [language]
  );

  const setLanguage = useCallback(
    (next: AppLanguage) => {
      updateSettings({ language: next });
    },
    [updateSettings]
  );

  return {
    lang: language,
    locale: getLocaleTag(language),
    t,
    setLanguage,
  };
}
