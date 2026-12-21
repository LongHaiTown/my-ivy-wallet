export type AppLanguage = "vi" | "en";

export const SUPPORTED_LANGUAGES: {
  code: AppLanguage;
  label: string;
  nativeLabel: string;
  locale: string;
}[] = [
  { code: "vi", label: "Vietnamese", nativeLabel: "Tiếng Việt", locale: "vi-VN" },
  { code: "en", label: "English", nativeLabel: "English", locale: "en-US" },
];

export function normalizeLanguage(value: unknown): AppLanguage {
  if (value === "en" || value === "vi") return value;
  return "vi";
}

export function getLocaleTag(lang: AppLanguage): string {
  return lang === "en" ? "en-US" : "vi-VN";
}
