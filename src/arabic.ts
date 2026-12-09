export const MAX_ARABIC_NAME_LENGTH = 14;

const ALLOWED_ARABIC_CHAR_RE = /^[\u0621-\u064A\u064B-\u065F\u066E-\u0670\u0671-\u06D3\u06D5 ]$/u;

/**
 * Keeps only Arabic letters, diacritics, and single word spaces, stripping
 * Latin letters, ASCII digits, Arabic-Indic digits, punctuation, and emojis.
 * Enforces a 14-character maximum while preserving internal and trailing single
 * spaces during active typing.
 */
export function sanitizeArabicName(raw: string): string {
  const normalizedSpaces = raw.replace(/[\t\r\n\u00A0]/g, " ");
  let filtered = "";

  for (const ch of normalizedSpaces) {
    if (ALLOWED_ARABIC_CHAR_RE.test(ch)) {
      filtered += ch;
    }
  }

  const collapsed = filtered.replace(/ {2,}/g, " ").replace(/^ +/, "");
  return Array.from(collapsed).slice(0, MAX_ARABIC_NAME_LENGTH).join("");
}
