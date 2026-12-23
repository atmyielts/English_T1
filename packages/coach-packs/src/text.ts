import { LOCALES, type Locale, type Localized } from './types.ts';

// Text helpers shared by the worker, the setup script and the coach.

/** The text in this language, else English, else any language present. */
export function pick(text: Localized | string | undefined, locale: Locale): string {
  if (text === undefined) return '';
  if (typeof text === 'string') return text;
  return text[locale] ?? text.en ?? LOCALES.map((code) => text[code]).find(Boolean) ?? '';
}

/** Fills `{name}` placeholders; unknown placeholders stay visible so a missing value is noticed in review. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-z_]+)\}/g, (whole, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
}

/** For comparing a quote with the learner's text: case, quotes, dashes and spacing do not matter. */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[‘’ʻʼ`´]/g, "'")
    .replace(/[“”«»„]/g, '"')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strips punctuation at the ends of a quote: models often add or drop a final full stop. */
const trimQuote = (text: string) => text.replace(/^[\s"'.,;:!?()[\]-]+|[\s"'.,;:!?()[\]-]+$/g, '');

/** True when `quote` appears word for word in `source` (after normalising both). */
export function quoteFound(quote: string, source: string): boolean {
  const needle = trimQuote(normalizeForMatch(quote));
  if (needle.length < 2) return false;
  return normalizeForMatch(source).includes(needle);
}

/** Words for counting and analysis: letters, digits, apostrophes and inner hyphens. */
export function wordsOf(text: string): string[] {
  return normalizeForMatch(text).replace(/[^\p{L}\p{N}'\s-]+/gu, ' ').split(/\s+/).map((word) => word.replace(/^['-]+|['-]+$/g, '')).filter(Boolean);
}

/** For Telegram HTML messages. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
