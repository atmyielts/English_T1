import { assert, assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  buildArrivalText,
  buildCardText,
  buildShareLink,
  buildShareMessage,
  buildTelegramShareHref,
  encodeResult,
  isResultShareEnabled,
  normalizeResult,
  readSharedResult,
  RESULT_SHARE_SWITCH,
  withShareAttribution,
  wrapLines,
  type ResultShareInput,
  type ShareLocale,
} from '../src/content.ts';
import { COPY } from '../src/copy.ts';

const LOCALES: ShareLocale[] = ['en', 'uz', 'ru'];
const SAMPLES: ResultShareInput[] = [
  { kind: 'placement', level: 'B1' },
  { kind: 'placement', level: 'A2' },
  { kind: 'ielts_practice', band: 6.5 },
  { kind: 'sat_practice', correct: 18, total: 22 },
];

Deno.test('the switch is off unless exactly "true"', () => {
  assertEquals(RESULT_SHARE_SWITCH, 'VITE_RESULT_SHARE_CARDS');
  assertEquals(isResultShareEnabled('true'), true);
  for (const value of [undefined, '', 'false', 'TRUE', '1', true, 'yes']) assertEquals(isResultShareEnabled(value), false);
});

Deno.test('placement card: level big, IELTS range from the published alignment, none below B1', () => {
  const b1 = buildCardText({ kind: 'placement', level: 'B1' }, 'en');
  assertEquals(b1.big, 'B1');
  assertEquals(b1.label, 'Placement test');
  assertEquals(b1.headline, 'My English level');
  assertEquals(b1.detail, 'IELTS about 4.0–5.0. Free placement test on Schood English.');
  assertEquals(b1.site, 'english.schood.online');
  assertStringIncludes(buildCardText({ kind: 'placement', level: 'B2' }, 'en').detail, '5.5–6.5');
  assertStringIncludes(buildCardText({ kind: 'placement', level: 'C1' }, 'en').detail, '7.0–8.0');
  assertStringIncludes(buildCardText({ kind: 'placement', level: 'C2' }, 'en').detail, '8.5+');
  for (const level of ['A1', 'A2'] as const) {
    const card = buildCardText({ kind: 'placement', level }, 'en');
    assert(!card.detail.includes('IELTS'), `${level} shows no IELTS band`);
  }
  assertStringIncludes(buildCardText({ kind: 'placement', level: 'B1' }, 'ru').detail, 'IELTS примерно 4.0–5.0');
  assertStringIncludes(buildCardText({ kind: 'placement', level: 'B1' }, 'uz').detail, 'IELTS taxminan 4.0–5.0');
});

Deno.test('practice cards never claim an official score', () => {
  const ielts = buildCardText({ kind: 'ielts_practice', band: 6.5 }, 'en');
  assertEquals(ielts.big, '6.5');
  assertEquals(ielts.site, 'practice.ielts.schood.online');
  assertStringIncludes(ielts.detail, 'not an official IELTS score');
  const sat = buildCardText({ kind: 'sat_practice', correct: 18, total: 22 }, 'en');
  assertEquals(sat.big, '18/22');
  assertEquals(sat.site, 'practice.sat.schood.online');
  assertStringIncludes(sat.detail, 'not an official SAT score');
  for (const locale of LOCALES) {
    assertStringIncludes(buildCardText({ kind: 'ielts_practice', band: 7 }, locale).detail, 'IELTS');
    assertStringIncludes(buildCardText({ kind: 'sat_practice', correct: 1, total: 2 }, locale).detail, 'SAT');
  }
});

Deno.test('every language has every string, with the same placeholders, and keeps product names', () => {
  const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const flat = (locale: ShareLocale) => ({ ...COPY[locale], ...COPY[locale].dialog, dialog: '' }) as Record<string, string>;
  const en = flat('en');
  for (const locale of LOCALES) {
    const other = flat(locale);
    assertEquals(Object.keys(other).sort(), Object.keys(en).sort(), `${locale} keys`);
    for (const [key, value] of Object.entries(en)) {
      if (key === 'dialog') continue;
      assert(other[key]!.trim().length > 0, `${locale}.${key} is empty`);
      assertEquals(placeholders(other[key]!), placeholders(value), `${locale}.${key} placeholders`);
    }
  }
  for (const locale of LOCALES) {
    for (const sample of SAMPLES) {
      const card = buildCardText(sample, locale);
      const message = buildShareMessage(sample, locale);
      const arrival = buildArrivalText(sample, locale);
      for (const value of [card.label, card.headline, card.detail, message, arrival.title, arrival.body, arrival.cta]) {
        assert(!/\{\w+\}/.test(value), `${locale} ${sample.kind}: unfilled placeholder in "${value}"`);
      }
      assertStringIncludes(message, sample.kind === 'placement' ? sample.level : sample.kind === 'ielts_practice' ? '6.5' : '18');
    }
  }
});

Deno.test('share link keeps the result and the attribution the journey tracker already records', () => {
  const link = new URL(buildShareLink({ kind: 'placement', level: 'B1' }));
  assertEquals(link.origin, 'https://english.schood.online');
  assertEquals(link.pathname, '/');
  assertEquals(link.searchParams.get('share'), 'placement');
  assertEquals(link.searchParams.get('r'), 'B1');
  assertEquals(link.searchParams.get('utm_source'), 'result_card');
  assertEquals(link.searchParams.get('utm_medium'), 'share');
  assertEquals(link.searchParams.get('utm_campaign'), 'placement');
  assertEquals(new URL(buildShareLink({ kind: 'ielts_practice', band: 7 })).searchParams.get('r'), '7.0');
  assertEquals(new URL(buildShareLink({ kind: 'sat_practice', correct: 18, total: 22 })).host, 'practice.sat.schood.online');
  assertEquals(new URL(buildShareLink({ kind: 'sat_practice', correct: 18, total: 22 }, 'http://127.0.0.1:5104/')).host, '127.0.0.1:5104');
});

Deno.test('a link carries no personal data, only the result', () => {
  for (const sample of SAMPLES) {
    const keys = [...new URL(buildShareLink(sample)).searchParams.keys()].sort();
    assertEquals(keys, ['r', 'share', 'utm_campaign', 'utm_medium', 'utm_source']);
  }
});

Deno.test('every result round-trips through its link', () => {
  for (const sample of SAMPLES) {
    const link = new URL(buildShareLink(sample));
    assertEquals(readSharedResult(link.search), sample);
    assertEquals(readSharedResult(link.search, sample.kind), sample);
    assertEquals(encodeResult(readSharedResult(link.search)!), encodeResult(sample));
  }
});

Deno.test('malformed or foreign share parameters are ignored', () => {
  for (const search of [
    '',
    '?share=placement',
    '?share=placement&r=Z9',
    '?share=placement&r=<script>',
    '?share=ielts_practice&r=9.5',
    '?share=ielts_practice&r=6.3',
    '?share=ielts_practice&r=-1',
    '?share=sat_practice&r=23-22',
    '?share=sat_practice&r=1-0',
    '?share=sat_practice&r=5-999',
    '?share=sat_practice&r=abc',
    '?share=toefl&r=100',
  ]) {
    assertEquals(readSharedResult(search), null, search);
  }
  // A placement link opened in the SAT app is not shown there.
  assertEquals(readSharedResult('?share=placement&r=B1', 'sat_practice'), null);
  assertEquals(readSharedResult('?share=placement&r=b2')?.kind, 'placement');
});

Deno.test('normalizeResult bounds every value', () => {
  assertEquals(normalizeResult({ kind: 'placement', level: 'c1' }), { kind: 'placement', level: 'C1' });
  assertEquals(normalizeResult({ kind: 'ielts_practice', band: 8.5 }), { kind: 'ielts_practice', band: 8.5 });
  assertEquals(normalizeResult({ kind: 'ielts_practice', band: 6.25 }), null);
  assertEquals(normalizeResult({ kind: 'ielts_practice', band: 10 }), null);
  assertEquals(normalizeResult({ kind: 'sat_practice', correct: 0, total: 10 }), { kind: 'sat_practice', correct: 0, total: 10 });
  assertEquals(normalizeResult({ kind: 'sat_practice', correct: 1.5, total: 10 }), null);
  assertEquals(normalizeResult({ kind: 'sat_practice', correct: 3, total: 0 }), null);
  assertEquals(normalizeResult(null), null);
  assertEquals(normalizeResult({ kind: 'other' }), null);
});

Deno.test('sign-up links carry share attribution and keep their own parameters', () => {
  const absolute = new URL(withShareAttribution('https://schood.online/auth?mode=signup&returnTo=https%3A%2F%2Fenglish.schood.online%2Ftoday', 'placement'));
  assertEquals(absolute.pathname, '/auth');
  assertEquals(absolute.searchParams.get('mode'), 'signup');
  assertEquals(absolute.searchParams.get('returnTo'), 'https://english.schood.online/today');
  assertEquals(absolute.searchParams.get('utm_source'), 'result_card');
  assertEquals(absolute.searchParams.get('utm_campaign'), 'placement');
  const relative = withShareAttribution('/auth?returnTo=%2Fdashboard&mode=signup', 'sat_practice');
  assert(relative.startsWith('/auth?'), relative);
  assertStringIncludes(relative, 'utm_campaign=sat_practice');
});

Deno.test('Telegram share link encodes the link and message', () => {
  const href = new URL(buildTelegramShareHref('https://english.schood.online/?share=placement&r=B1', 'My level: B1 & more'));
  assertEquals(href.origin + href.pathname, 'https://t.me/share/url');
  assertEquals(href.searchParams.get('url'), 'https://english.schood.online/?share=placement&r=B1');
  assertEquals(href.searchParams.get('text'), 'My level: B1 & more');
});

Deno.test('wrapLines fits width and ellipsises the last kept line', () => {
  const measure = (text: string) => text.length * 10;
  assertEquals(wrapLines(measure, 'My English level', 200, 3), ['My English level']);
  assertEquals(wrapLines(measure, 'one two three four', 90, 3), ['one two', 'three', 'four']);
  const cut = wrapLines(measure, 'aaaa bbbb cccc dddd eeee', 90, 2);
  assertEquals(cut.length, 2);
  assert(cut[1]!.endsWith('…'));
});
