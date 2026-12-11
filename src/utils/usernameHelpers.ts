/**
 * Normalizes a manually typed username by trimming, lowercasing,
 * and removing whitespace so spaces never block registration.
 */
export function normalizeUsernameInput(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, '');
}

/**
 * Suggests a clean dot-free ASCII username from a student's English full name.
 * Returns an empty string if fewer than 1 ASCII alphanumeric character exists.
 */
export function suggestUsernameFromName(fullName: string): string {
  return fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Validates username characters matching server policy:
 * at least 3 characters using letters, numbers, or optional ._-.
 */
export function isValidUsername(username: string): boolean {
  const cleaned = username.trim();
  return cleaned.length >= 3 && /^[a-z0-9._-]+$/i.test(cleaned);
}
