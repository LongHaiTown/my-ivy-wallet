export function argbIntToHex(color: number | null | undefined): string {
  if (color === null || color === undefined) return "#6366f1";
  const rgb = (color >>> 0) & 0xffffff;
  return "#" + rgb.toString(16).padStart(6, "0");
}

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

export function formatShortVnd(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}tỷ`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}tr`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
  return `${sign}${Math.round(abs)}`;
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

export function hexToArgbInt(hex: string): number {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return -15414114;
  const rgb = parseInt(clean, 16);
  // Signed 32-bit ARGB int with 0xFF alpha (matches Android Color.toArgb())
  return ((0xff << 24) | rgb) | 0;
}
