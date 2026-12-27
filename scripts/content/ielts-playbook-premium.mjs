#!/usr/bin/env node
// Checks the IELTS Playbook premium "Advanced Lab" content in
// content/ielts-playbook/premium-guides/*.json.
//
//   node scripts/content/ielts-playbook-premium.mjs
//
// This script once wrote 20261026120901_ielts_playbook_premium_advanced_labs.sql.
// That migration is applied in production, so it is frozen and no longer written.
// To change a section: edit its JSON, add it to
// content/ielts-playbook/premium-corrections.json, and ship it in a new migration
// (see scripts/content/ielts-playbook-modules.mjs).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', '..');
const sourceDir = path.join(root, 'content', 'ielts-playbook', 'premium-guides');
const BLOCK_TYPES = new Set(['rich_text', 'checklist', 'faq', 'callout']);
const ORDER = [
  'guide-listening-traps-premium',
  'guide-reading-paraphrase-premium',
  'guide-writing-task-2-premium',
  'guide-speaking-band-7-premium',
  'guide-band-6-to-7-roadmap',
  'guide-retake-decision-premium',
];
const words = (value) => {
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean).length;
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + words(item), 0);
  if (value && typeof value === 'object') return Object.values(value).reduce((sum, item) => sum + words(item), 0);
  return 0;
};

const guides = ORDER.map((slug) => {
  const file = path.join(sourceDir, `${slug}.json`);
  const guide = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (guide.slug !== slug) throw new Error(`${file}: slug mismatch`);
  const headings = new Set();
  guide.sections.forEach((section, index) => {
    if (!BLOCK_TYPES.has(section.block_type)) throw new Error(`${slug}#${index + 1}: block_type ${section.block_type}`);
    if (!section.heading?.trim()) throw new Error(`${slug}#${index + 1}: missing heading`);
    if (headings.has(section.heading)) throw new Error(`${slug}: duplicate heading ${section.heading}`);
    headings.add(section.heading);
  });
  const contentWords = guide.sections.reduce((sum, section) => sum + words(section.content), 0);
  if (guide.sections.length < 20) throw new Error(`${slug}: needs 20+ sections`);
  if (contentWords < 3000) throw new Error(`${slug}: needs 3,000+ words (has ${contentWords})`);
  return { slug, sections: guide.sections, contentWords };
});

for (const guide of guides) console.log(`${guide.slug}: ${guide.sections.length} sections, ${guide.contentWords} words`);
