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

export function formatCurrency(amount: number, currency: string | null = "VND"): string {
  const code = (currency || "VND").toUpperCase();
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: code === "VND" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("vi-VN")} ${code}`;
  }
}

export function formatDisplayAmount(
  amount: number,
  currency: string | null = "VND",
  hidden = false
): string {
  if (hidden) return HIDDEN_AMOUNT_MASK;
  return formatCurrency(amount, currency);
}

export function formatShortAmount(
  amount: number,
  currency: string | null = "VND"
): string {
  const code = (currency || "VND").toUpperCase();
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (code === "VND") {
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

export function formatShortVnd(amount: number): string {
  return formatShortAmount(amount, "VND");
}

export function formatDateTimeVi(iso: string | null): string {
  if (!iso) return "Dự kiến";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}
