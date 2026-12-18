// Shareable result cards: what a card says and where its link goes.
// Pure (no DOM), so Deno tests cover it directly. Drawing lives in ./render.ts.
//
// Privacy: a card and its link carry the result only (a CEFR level, a practice
// band or a practice score). Never a name, email, user id or attempt id.

import { COPY, type ShareLocale } from './copy.ts';

export type { ShareLocale };

/** The one switch for every result card (a GitHub repository variable at build time). Off unless exactly "true". */
export const RESULT_SHARE_SWITCH = 'VITE_RESULT_SHARE_CARDS';
export const isResultShareEnabled = (value: unknown): boolean => value === 'true';

export type ResultShareKind = 'placement' | 'ielts_practice' | 'sat_practice';
export const RESULT_SHARE_KINDS: readonly ResultShareKind[] = ['placement', 'ielts_practice', 'sat_practice'];

export type ResultShareInput =
  | { kind: 'placement'; level: CefrLevel }
  | { kind: 'ielts_practice'; band: number }
  | { kind: 'sat_practice'; correct: number; total: number };

export type ShareCardFormat = 'story' | 'square';
/** Telegram and Instagram Stories (9:16) and a square post. */
export const CARD_SIZES: Record<ShareCardFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
};

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

/**
 * IELTS range for a CEFR level, from the published CEFR–IELTS alignment that
 * English Hub already uses for its estimate (supabase/functions/_shared/english-rating.ts:
 * B1 ≈ 4.0–5.0, B2 ≈ 5.5–6.5, C1 ≈ 7.0–8.0, C2 ≈ 8.5+). A1 and A2 sit below
 * the IELTS scale's aligned range, so their cards show no band at all.
 */
export const IELTS_RANGE_BY_CEFR: Partial<Record<CefrLevel, string>> = {
  B1: '4.0–5.0',
  B2: '5.5–6.5',
  C1: '7.0–8.0',
  C2: '8.5+',
};

/** Where each card points: the app the result came from (its public start page). */
export const SHARE_DESTINATIONS: Record<ResultShareKind, string> = {
  placement: 'https://english.schood.online/',
  ielts_practice: 'https://practice.ielts.schood.online/',
  sat_practice: 'https://practice.sat.schood.online/',
};

/** Attribution the journey tracker already records (utm_source/medium/campaign → source/medium/campaign). */
export const SHARE_UTM_SOURCE = 'result_card';
export const SHARE_UTM_MEDIUM = 'share';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const asCefr = (value: unknown): CefrLevel | null => {
  const upper = String(value ?? '').trim().toUpperCase();
  return (CEFR_LEVELS as readonly string[]).includes(upper) ? (upper as CefrLevel) : null;
};

const isBand = (value: number): boolean => Number.isFinite(value) && value >= 0 && value <= 9 && Number.isInteger(value * 2);

/** Validates a result before it is drawn or put in a link. Returns null for anything out of range. */
export const normalizeResult = (input: unknown): ResultShareInput | null => {
  if (!isRecord(input)) return null;
  if (input.kind === 'placement') {
    const level = asCefr(input.level);
    return level ? { kind: 'placement', level } : null;
  }
  if (input.kind === 'ielts_practice') {
    const band = typeof input.band === 'number' ? input.band : Number.NaN;
    return isBand(band) ? { kind: 'ielts_practice', band } : null;
  }
  if (input.kind === 'sat_practice') {
    const correct = typeof input.correct === 'number' ? input.correct : Number.NaN;
    const total = typeof input.total === 'number' ? input.total : Number.NaN;
    if (!Number.isInteger(correct) || !Number.isInteger(total)) return null;
    if (total < 1 || total > 200 || correct < 0 || correct > total) return null;
    return { kind: 'sat_practice', correct, total };
  }
  return null;
};

/** The result as it travels in a link: "B1", "6.5" or "18-22". */
export const encodeResult = (input: ResultShareInput): string => {
  if (input.kind === 'placement') return input.level;
  if (input.kind === 'ielts_practice') return input.band.toFixed(1);
  return `${input.correct}-${input.total}`;
};

const decodeResult = (kind: ResultShareKind, value: string): ResultShareInput | null => {
  const raw = value.trim().slice(0, 12);
  if (kind === 'placement') return normalizeResult({ kind, level: raw });
  if (kind === 'ielts_practice') {
    if (!/^\d(\.[05])?$/.test(raw)) return null;
    return normalizeResult({ kind, band: Number(raw) });
  }
  const match = /^(\d{1,3})-(\d{1,3})$/.exec(raw);
  return match ? normalizeResult({ kind, correct: Number(match[1]), total: Number(match[2]) }) : null;
};

/** The link a card carries: the result's own app, with the result kept and share attribution. */
export const buildShareLink = (input: ResultShareInput, destination: string = SHARE_DESTINATIONS[input.kind]): string => {
  const url = new URL(destination);
  url.searchParams.set('share', input.kind);
  url.searchParams.set('r', encodeResult(input));
  url.searchParams.set('utm_source', SHARE_UTM_SOURCE);
  url.searchParams.set('utm_medium', SHARE_UTM_MEDIUM);
  url.searchParams.set('utm_campaign', input.kind);
  return url.toString();
};

/** What a friend's landing page reads back from the link. Anything malformed is ignored. */
export const readSharedResult = (search: string, expected?: ResultShareKind): ResultShareInput | null => {
  const params = new URLSearchParams(search);
  const kind = params.get('share');
  if (!kind || !(RESULT_SHARE_KINDS as readonly string[]).includes(kind)) return null;
  if (expected && kind !== expected) return null;
  return decodeResult(kind as ResultShareKind, params.get('r') ?? '');
};

/**
 * Adds share attribution to a sign-up link, so the platform's existing
 * signup_started / authenticated_return_completed events record
 * source=result_card and campaign=<kind>.
 */
export const withShareAttribution = (href: string, kind: ResultShareKind): string => {
  const absolute = /^https?:\/\//i.test(href);
  const url = new URL(href, 'https://schood.online');
  url.searchParams.set('utm_source', SHARE_UTM_SOURCE);
  url.searchParams.set('utm_medium', SHARE_UTM_MEDIUM);
  url.searchParams.set('utm_campaign', kind);
  return absolute ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
};

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

const resultValues = (input: ResultShareInput): Record<string, string> => {
  if (input.kind === 'placement') return { level: input.level, range: IELTS_RANGE_BY_CEFR[input.level] ?? '' };
  if (input.kind === 'ielts_practice') return { band: input.band.toFixed(1) };
  return { correct: String(input.correct), total: String(input.total) };
};

export type ResultCardText = {
  /** Small caps label, top right ("PLACEMENT TEST"). */
  label: string;
  /** The big value in lime ("B1", "6.5", "18/22"). */
  big: string;
  headline: string;
  detail: string;
  /** Destination host printed under the lime rule. */
  site: string;
};

/** Everything printed on a card, in the learner's language. */
export const buildCardText = (input: ResultShareInput, locale: ShareLocale): ResultCardText => {
  const copy = COPY[locale] ?? COPY.en;
  const values = resultValues(input);
  const site = new URL(SHARE_DESTINATIONS[input.kind]).host;
  if (input.kind === 'placement') {
    const range = IELTS_RANGE_BY_CEFR[input.level];
    return {
      label: copy.placementLabel,
      big: input.level,
      headline: copy.placementHeadline,
      detail: range ? fill(copy.placementDetailIelts, { ...values, range }) : copy.placementDetail,
      site,
    };
  }
  if (input.kind === 'ielts_practice') {
    return { label: copy.ieltsLabel, big: values.band!, headline: copy.ieltsHeadline, detail: copy.ieltsDetail, site };
  }
  return { label: copy.satLabel, big: `${input.correct}/${input.total}`, headline: copy.satHeadline, detail: copy.satDetail, site };
};

/** The message that goes with the image or link ("…Find your level:"), link excluded. */
export const buildShareMessage = (input: ResultShareInput, locale: ShareLocale): string => {
  const copy = COPY[locale] ?? COPY.en;
  const template = input.kind === 'placement' ? copy.placementMessage : input.kind === 'ielts_practice' ? copy.ieltsMessage : copy.satMessage;
  return fill(template, resultValues(input));
};

/** Telegram's own share page: opens the chat picker with the link and message. */
export const buildTelegramShareHref = (link: string, message: string): string =>
  `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(message)}`;

/** A friend's landing banner: title, body and button text. */
export const buildArrivalText = (input: ResultShareInput, locale: ShareLocale): { title: string; body: string; cta: string } => {
  const copy = COPY[locale] ?? COPY.en;
  const values = resultValues(input);
  if (input.kind === 'placement') return { title: fill(copy.arrivalPlacementTitle, values), body: copy.arrivalPlacementBody, cta: copy.arrivalPlacementCta };
  if (input.kind === 'ielts_practice') return { title: fill(copy.arrivalIeltsTitle, values), body: copy.arrivalPracticeBody, cta: copy.arrivalPracticeCta };
  return { title: fill(copy.arrivalSatTitle, values), body: copy.arrivalPracticeBody, cta: copy.arrivalPracticeCta };
};

/** Interface strings of the share dialog. */
export const dialogText = (locale: ShareLocale) => (COPY[locale] ?? COPY.en).dialog;

/** Splits text into lines that fit `maxWidth`, at most `maxLines` (the last one ends with …). */
export const wrapLines = (measure: (text: string) => number, text: string, maxWidth: number, maxLines: number): string[] => {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1]!;
  while (last && measure(`${last}…`) > maxWidth) last = last.slice(0, -1).trimEnd();
  kept[maxLines - 1] = `${last}…`;
  return kept;
};
