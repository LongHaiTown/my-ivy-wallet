const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NamedEntity {
  id: string;
  name: string;
}

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

/**
 * Normalizes text for accent-insensitive, case-insensitive matching
 * (handles Vietnamese diacritics including đ/Đ).
 */
export function normalizeText(value: string): string {
  return value
    .trim()
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Resolves a user-provided UUID or human-readable name (accent-insensitive)
 * against a list of active entities. Throws a clear error listing valid options
 * if not found or ambiguous.
 */
export function resolveEntity<T extends NamedEntity>(
  input: string,
  entities: T[],
  label: string,
  options?: { stripLeadingHash?: boolean }
): T {
  const raw = input.trim();
  if (raw.length === 0) {
    throw new Error(`${label} cannot be empty.`);
  }

  // 1. Exact UUID match
  if (isUuid(raw)) {
    const byId = entities.find((e) => e.id.toLowerCase() === raw.toLowerCase());
    if (byId) return byId;
    throw new Error(
      `${label} with ID "${raw}" was not found. Available ${label.toLowerCase()}s: ${entities.map((e) => e.name).join(", ")}`
    );
  }

  const clean = (s: string) => {
    const stripped = options?.stripLeadingHash ? s.replace(/^#+/, "") : s;
    return normalizeText(stripped);
  };

  const target = clean(raw);

  // 2. Exact normalized name match
  const exact = entities.filter((e) => clean(e.name) === target);
  if (exact.length === 1) return exact[0];

  // 3. Unambiguous substring match
  const partial = entities.filter((e) => clean(e.name).includes(target));
  if (partial.length === 1) return partial[0];

  if (partial.length > 1) {
    throw new Error(
      `Ambiguous ${label.toLowerCase()} "${input}". Matches: ${partial.map((e) => e.name).join(", ")}`
    );
  }

  throw new Error(
    `${label} "${input}" not found. Available ${label.toLowerCase()}s: ${entities.map((e) => e.name).join(", ")}`
  );
}
