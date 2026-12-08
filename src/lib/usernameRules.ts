/**
 * Cerria Username Rules & Validation
 * - Minimum length: 4 characters
 * - Maximum length: 8 characters
 * - Uniqueness enforcement across Supabase (`cerria_profiles`), official NPCs, and local storage
 */

export const MIN_USERNAME_LENGTH = 4;
export const MAX_USERNAME_LENGTH = 8;

export const RESERVED_NPC_USERNAMES: ReadonlySet<string> = new Set([
  'hana',
  'kai',
  'nadia',
  'bima',
  'raka',
  'mira',
  'tari',
  'kenji',
  'admin',
  'system',
  'cerria',
]);

export interface UsernameFormatValidation {
  valid: boolean;
  cleaned: string;
  normalizedKey: string;
  reason?: string;
}

/**
 * Sanitizes raw username input while typing (strips angle brackets, control chars,
 * and caps at `MAX_USERNAME_LENGTH` = 8 characters).
 */
export function sanitizeUsernameDraft(raw: string): string {
  return String(raw ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, '')
    .slice(0, MAX_USERNAME_LENGTH);
}

/**
 * Sanitizes and clamps a display name for storage or 3D nametag rendering (4–8 chars when possible,
 * max 8 characters).
 */
export function clampUsernameDisplay(raw: string, fallback = 'CITIZEN'): string {
  const cleaned = String(raw ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, MAX_USERNAME_LENGTH);
  return cleaned || fallback.slice(0, MAX_USERNAME_LENGTH);
}

/**
 * Validates that a candidate username meets the 4–8 character length rule,
 * uses allowed characters (letters, numbers, underscore, or hyphen), and
 * does not collide with reserved official NPC names.
 */
export function validateUsernameFormat(raw: string): UsernameFormatValidation {
  const cleaned = String(raw ?? '')
    .replace(/[<>]/g, '')
    .trim();
  const normalizedKey = cleaned.toLowerCase();

  if (cleaned.length < MIN_USERNAME_LENGTH) {
    return {
      valid: false,
      cleaned,
      normalizedKey,
      reason: `Username must be at least ${MIN_USERNAME_LENGTH} characters (${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} chars).`,
    };
  }

  if (cleaned.length > MAX_USERNAME_LENGTH) {
    return {
      valid: false,
      cleaned: cleaned.slice(0, MAX_USERNAME_LENGTH),
      normalizedKey: cleaned.slice(0, MAX_USERNAME_LENGTH).toLowerCase(),
      reason: `Username must be at most ${MAX_USERNAME_LENGTH} characters (${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} chars).`,
    };
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      normalizedKey,
      reason: 'Use letters, numbers, _ or - without spaces.',
    };
  }

  if (RESERVED_NPC_USERNAMES.has(normalizedKey)) {
    return {
      valid: false,
      cleaned,
      normalizedKey,
      reason: 'This username is reserved for an official Cerria NPC.',
    };
  }

  return {
    valid: true,
    cleaned,
    normalizedKey,
  };
}

/**
 * Derives a valid 4–8 character default username from a wallet address or email prefix.
 */
export function deriveDefaultShortUsername(seed?: string | null): string {
  const cleanedSeed = String(seed ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, MAX_USERNAME_LENGTH);
  if (cleanedSeed.length >= MIN_USERNAME_LENGTH && !RESERVED_NPC_USERNAMES.has(cleanedSeed.toLowerCase())) {
    return cleanedSeed;
  }
  return 'CITIZEN';
}
