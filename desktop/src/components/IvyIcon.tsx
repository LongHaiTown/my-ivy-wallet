import { Wallet, Tag } from "lucide-react";
import { IVY_ICON_PATHS } from "@/lib/ivyIcons";
import { getContrastColor } from "@/lib/format";

/**
 * Official IvyColors primary palette from Android shared/ui/IvyColors.kt
 */
export const IVY_COLOR_PRESETS = [
  { name: "Ivy Purple", hex: "#5C3DF5" },
  { name: "Ivy Green", hex: "#12B880" },
  { name: "Ivy Blue", hex: "#3193F5" },
  { name: "Ivy Orange", hex: "#F57A3D" },
  { name: "Ivy Red", hex: "#F53D3D" },
  { name: "Ivy Pink", hex: "#F53D99" },
  { name: "Ivy Yellow", hex: "#F5D018" },
  { name: "Dark Gray", hex: "#303033" },
];

interface IvyIconProps {
  name?: string | null;
  className?: string;
  fallback?: "account" | "category";
}

export function IvyIcon({
  name,
  className = "h-5 w-5",
  fallback = "category",
}: IvyIconProps) {
  const normalized = name?.trim().toLowerCase() ?? "";
  const paths = normalized ? IVY_ICON_PATHS[normalized] : undefined;

  if (!paths || paths.length === 0) {
    return fallback === "account" ? (
      <Wallet className={className} />
    ) : (
      <Tag className={className} />
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      {paths.map((d, idx) => (
        <path key={idx} d={d} />
      ))}
    </svg>
  );
}

interface IvyColorBadgeProps {
  colorHex: string;
  icon?: string | null;
  size?: "sm" | "md" | "lg";
  fallback?: "account" | "category";
}

export function IvyColorBadge({
  colorHex,
  icon,
  size = "md",
  fallback = "category",
}: IvyColorBadgeProps) {
  const fg = getContrastColor(colorHex);
  const boxClass =
    size === "sm"
      ? "h-7 w-7 rounded-lg"
      : size === "lg"
        ? "h-11 w-11 rounded-2xl"
        : "h-9 w-9 rounded-xl";
  const iconClass =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 shadow-sm ${boxClass}`}
      style={{ backgroundColor: colorHex, color: fg }}
    >
      <IvyIcon name={icon} className={iconClass} fallback={fallback} />
    </span>
  );
}
