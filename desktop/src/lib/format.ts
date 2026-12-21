import { getLocaleTag, type AppLanguage } from "@/lib/i18n/types";

export function argbIntToHex(color: number | null | undefined): string {
  if (color === null || color === undefined) return "#5C3DF5";
  const rgb = (color >>> 0) & 0xffffff;
  return "#" + rgb.toString(16).padStart(6, "0");
}

export function hexToArgbInt(hex: string): number {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return -10732043; // IvyColors.Purple.primary
  const rgb = parseInt(clean, 16);
  // Signed 32-bit ARGB int with 0xFF alpha (matches Android Color.toArgb())
  return ((0xff << 24) | rgb) | 0;
}

/**
 * Computes contrast foreground color (Ivy White #FAFAFC vs Ivy Black #09090A)
 * matching Android IvyWallet's dynamicContrast() behavior.
 */
export function getContrastColor(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#FAFAFC";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // YIQ perceived brightness
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 160 ? "#09090A" : "#FAFAFC";
}

export const HIDDEN_AMOUNT_MASK = "••••••";

export function formatCurrency(
  amount: number,
  currency: string | null = "VND",
  lang: AppLanguage = "vi"
): string {
  const code = (currency || "VND").toUpperCase();
  const locale = getLocaleTag(lang);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "VND" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString(locale)} ${code}`;
  }
}

export function formatDisplayAmount(
  amount: number,
  currency: string | null = "VND",
  hidden = false,
  lang: AppLanguage = "vi"
): string {
  if (hidden) return HIDDEN_AMOUNT_MASK;
  return formatCurrency(amount, currency, lang);
}

export function formatShortAmount(
  amount: number,
  currency: string | null = "VND",
  lang: AppLanguage = "vi"
): string {
  const code = (currency || "VND").toUpperCase();
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (code === "VND" && lang === "vi") {
    if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}tỷ`;
    if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}tr`;
    if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
    return `${sign}${Math.round(abs)}`;
  }
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}K`;
  return `${sign}${Math.round(abs)}`;
}

export function formatShortVnd(amount: number, lang: AppLanguage = "vi"): string {
  return formatShortAmount(amount, "VND", lang);
}

export function formatDateTime(
  iso: string | null,
  lang: AppLanguage = "vi"
): string {
  if (!iso) return lang === "en" ? "Scheduled" : "Dự kiến";
  return new Intl.DateTimeFormat(getLocaleTag(lang), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDateTimeVi(
  iso: string | null,
  lang: AppLanguage = "vi"
): string {
  return formatDateTime(iso, lang);
}

/**
 * Normalizes a user-typed or pasted amount string into a clean numeric string
 * using `.` as the decimal separator and no thousand separators.
 *
 * Examples:
 * - "1,500,000" -> "1500000"
 * - "1,234.56" -> "1234.56"
 * - "1.500.000 đ" -> "1500000"
 * - "1.500.000,75" -> "1500000.75"
 * - ".5" -> "0.5"
 * - "123." -> "123."
 */
export function sanitizeRawAmount(
  input: string,
  maxDecimals = 6
): string {
  if (!input) return "";

  // Strip currency symbols, spaces, and letters while keeping digits, `.` and `,`
  let working = input.replace(/[^0-9.,]/g, "");
  if (!working) return "";

  // Handle pasted European/Vietnamese thousand-separated values strictly
  // (e.g. "1.500.000" or "1.500.000,75" — groups of 3 digits separated by dots)
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(working)) {
    working = working.replace(/\./g, "").replace(",", ".");
  } else {
    working = working.replace(/,/g, "");
  }

  // Keep only digits and decimal point
  working = working.replace(/[^0-9.]/g, "");
  if (!working) return "";

  const firstDot = working.indexOf(".");
  if (firstDot === -1) {
    // Strip redundant leading zeros while preserving a single "0"
    const normalizedInt = working.replace(/^0+(?=\d)/, "");
    return normalizedInt;
  }

  const rawInt = working.slice(0, firstDot).replace(/^0+(?=\d)/, "");
  const intPart = rawInt === "" ? "0" : rawInt;
  const decPart = working
    .slice(firstDot + 1)
    .replace(/\./g, "")
    .slice(0, maxDecimals);

  return `${intPart}.${decPart}`;
}

/**
 * Formats a raw numeric string (from `sanitizeRawAmount`) with `,` thousand
 * separators while preserving in-progress decimal typing (e.g. "123." or "123.50").
 */
export function formatAmountInput(raw: string): string {
  if (!raw) return "";
  const dotIdx = raw.indexOf(".");
  const intPart = dotIdx === -1 ? raw : raw.slice(0, dotIdx);
  const decPart = dotIdx === -1 ? null : raw.slice(dotIdx + 1);

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart === null ? formattedInt : `${formattedInt}.${decPart}`;
}

/**
 * Parses a raw or formatted amount string into a finite non-negative number.
 * Returns `NaN` when the input is empty or invalid.
 */
export function parseRawAmount(input: string): number {
  const clean = sanitizeRawAmount(input);
  if (!clean || clean === ".") return Number.NaN;
  const num = Number(clean);
  return Number.isFinite(num) ? num : Number.NaN;
}

/**
 * Counts digits and decimal points appearing before `caretPos` in a display string.
 */
export function countSignificantCharsBefore(
  displayValue: string,
  caretPos: number
): number {
  let count = 0;
  const limit = Math.min(caretPos, displayValue.length);
  for (let i = 0; i < limit; i++) {
    const ch = displayValue[i];
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      count++;
    }
  }
  return count;
}

/**
 * Maps a significant-character count back to the corresponding caret index
 * in a newly formatted display string.
 */
export function findCaretPositionForSignificantCount(
  formattedValue: string,
  significantCount: number
): number {
  if (significantCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formattedValue.length; i++) {
    const ch = formattedValue[i];
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      seen++;
      if (seen === significantCount) {
        return i + 1;
      }
    }
  }
  return formattedValue.length;
}
