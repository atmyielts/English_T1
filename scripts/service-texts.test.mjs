// Every sentence of Schood's service pages exists in Russian and Uzbek, and both languages know the same plans.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { discoveryPages } from '../apps/platform/src/content/discoveryPages.ts';

const read = (locale) => JSON.parse(readFileSync(new URL(`../apps/platform/src/content/serviceTexts/${locale}.json`, import.meta.url), 'utf8'));
const NOT_TEXT = new Set(['key', 'family', 'category', 'path', 'href', 'keywords', 'external', 'appName', 'applicationCategory']);
const sentences = (value) => typeof value === 'string' ? (/[A-Za-z]/.test(value) ? [value] : [])
  : Array.isArray(value) ? value.flatMap(sentences)
  : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, item]) => (NOT_TEXT.has(key) ? [] : sentences(item))) : [];
const numbers = (text) => (text.match(/\d+/g) ?? []).sort().join(' ');

for (const locale of ['ru', 'uz']) {
  const texts = read(locale);
  test(`${locale}: every sentence of the service pages is there`, () => {
    assert.deepEqual([...new Set(sentences(discoveryPages))].filter((sentence) => !texts[sentence]?.trim()), []);
  });
  test(`${locale}: no number is lost or added`, () => {
    assert.deepEqual(Object.entries(texts).filter(([english, own]) => numbers(english) !== numbers(own)), []);
  });
}
test('Russian and Uzbek hold the same sentences', () => {
  assert.deepEqual(Object.keys(read('ru')).sort(), Object.keys(read('uz')).sort());
});
