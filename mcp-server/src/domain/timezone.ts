export const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

export interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
}

export function getConfiguredTimezone(): string {
  const envTz = process.env.IVY_TIMEZONE?.trim();
  return envTz && envTz.length > 0 ? envTz : DEFAULT_TIMEZONE;
}

/**
 * Extracts calendar and clock components of a Date/ISO timestamp in an explicit
 * IANA timezone, completely independent of the host machine's local timezone.
 */
export function toLocalDateParts(
  isoOrDate: string | Date,
  timeZone: string = getConfiguredTimezone()
): LocalDateParts {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date value: ${String(isoOrDate)}`);
  }

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type)?.value;
    return Number(found ?? "0");
  };

  const hour = pick("hour");
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: hour === 24 ? 0 : hour,
    minute: pick("minute"),
    second: pick("second"),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Returns "YYYY-MM-DD" in the specified IANA timezone.
 */
export function toLocalDateString(
  isoOrDate: string | Date,
  timeZone: string = getConfiguredTimezone()
): string {
  const p = toLocalDateParts(isoOrDate, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/**
 * Returns "YYYY-MM-DD HH:mm:ss" in the specified IANA timezone.
 */
export function toLocalDateTimeString(
  isoOrDate: string | Date,
  timeZone: string = getConfiguredTimezone()
): string {
  const p = toLocalDateParts(isoOrDate, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
}

/**
 * Returns "YYYY-MM" in the specified IANA timezone.
 */
export function getMonthKeyInTimezone(
  isoOrDate: string | Date,
  timeZone: string = getConfiguredTimezone()
): string {
  const p = toLocalDateParts(isoOrDate, timeZone);
  return `${p.year}-${pad2(p.month)}`;
}

/**
 * Returns the financial period key "YYYY-MM" in the specified IANA timezone,
 * respecting custom startDayOfMonth (1..28).
 */
export function getFinancialPeriodKeyInTimezone(
  isoOrDate: string | Date,
  startDayOfMonth = 1,
  timeZone: string = getConfiguredTimezone()
): string {
  const startDay = Math.min(28, Math.max(1, Math.trunc(startDayOfMonth || 1)));
  const p = toLocalDateParts(isoOrDate, timeZone);
  if (startDay <= 1 || p.day >= startDay) {
    return `${p.year}-${pad2(p.month)}`;
  }
  const prevMonth = p.month === 1 ? 12 : p.month - 1;
  const prevYear = p.month === 1 ? p.year - 1 : p.year;
  return `${prevYear}-${pad2(prevMonth)}`;
}

/**
 * Computes the UTC offset in minutes for a given instant in an IANA timezone.
 * Positive values mean ahead of UTC (e.g., +420 for Asia/Ho_Chi_Minh).
 */
export function getTimezoneOffsetMinutes(
  instant: Date,
  timeZone: string = getConfiguredTimezone()
): number {
  const p = toLocalDateParts(instant, timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const instantSecMs = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtcMs - instantSecMs) / 60000);
}

/**
 * Parses a user-supplied date/datetime string into a UTC ISO-8601 string suitable
 * for PostgreSQL `timestamptz`:
 * - undefined / empty -> current UTC instant
 * - "YYYY-MM-DD" -> interprets as 12:00:00 in `timeZone`
 * - "YYYY-MM-DDTHH:mm" or "YYYY-MM-DD HH:mm(:ss)" (without offset) -> interprets in `timeZone`
 * - ISO string with explicit "Z" or "+HH:MM" / "-HH:MM" -> preserved as exact instant
 */
export function parseInputDateTimeToUtcIso(
  input?: string,
  timeZone: string = getConfiguredTimezone(),
  now: Date = new Date()
): string {
  if (!input || input.trim().length === 0) {
    return now.toISOString();
  }

  const trimmed = input.trim();

  // Explicit timezone designator present (Z or ±HH:MM / ±HHMM)
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid ISO datetime: "${input}"`);
    }
    return parsed.toISOString();
  }

  // Date-only: YYYY-MM-DD
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    return localWallClockToUtcIso(year, month, day, 12, 0, 0, timeZone);
  }

  // Naive local datetime: YYYY-MM-DD[T ]HH:mm(:ss)?
  const naiveMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (naiveMatch) {
    const year = Number(naiveMatch[1]);
    const month = Number(naiveMatch[2]);
    const day = Number(naiveMatch[3]);
    const hour = Number(naiveMatch[4]);
    const minute = Number(naiveMatch[5]);
    const second = naiveMatch[6] ? Number(naiveMatch[6]) : 0;
    return localWallClockToUtcIso(year, month, day, hour, minute, second, timeZone);
  }

  throw new Error(
    `Unsupported date_time format: "${input}". Use YYYY-MM-DD, YYYY-MM-DDTHH:mm:ss, or ISO-8601 with offset.`
  );
}

function localWallClockToUtcIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string
): string {
  const approxUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (Number.isNaN(approxUtc.getTime())) {
    throw new Error(`Invalid calendar date: ${year}-${month}-${day}`);
  }
  const offsetMin = getTimezoneOffsetMinutes(approxUtc, timeZone);
  const adjusted = new Date(approxUtc.getTime() - offsetMin * 60000);
  // Second pass handles DST transitions cleanly
  const refinedOffsetMin = getTimezoneOffsetMinutes(adjusted, timeZone);
  const finalUtc = new Date(approxUtc.getTime() - refinedOffsetMin * 60000);
  return finalUtc.toISOString();
}

/**
 * Difference in calendar days between two "YYYY-MM-DD" strings (absolute).
 */
export function calendarDaysBetween(dateA: string, dateB: string): number {
  const [yA, mA, dA] = dateA.split("-").map(Number);
  const [yB, mB, dB] = dateB.split("-").map(Number);
  const msA = Date.UTC(yA, mA - 1, dA);
  const msB = Date.UTC(yB, mB - 1, dB);
  return Math.abs(Math.round((msA - msB) / 86400000));
}
