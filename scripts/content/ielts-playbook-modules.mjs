#!/usr/bin/env node
// Generates the IELTS Playbook "2027 facts and self-check" migration from
//   content/ielts-playbook/modules/*.json          (the 12 free modules)
//   content/ielts-playbook/premium-corrections.json (which Advanced Lab sections changed)
//   content/ielts-playbook/premium-guides/*.json    (their corrected text)
//
//   node scripts/content/ielts-playbook-modules.mjs          # write the migration
//   node scripts/content/ielts-playbook-modules.mjs --check  # fail if it is stale
//
// Production already holds long imported module guides that are not in this
// repository. So the migration adds sections, and it corrects a section only by
// archiving the old row and inserting a new one. A row is archived only while its
// content still has the fingerprint reviewed on the day the module was written.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', '..');
const base = path.join(root, 'content', 'ielts-playbook');
const migrationName = '20270102100000_ielts_playbook_modules';
const target = path.join(root, 'supabase', 'migrations', `${migrationName}.sql`);
const REVISION = 'modules-2027-01';
const BLOCK_TYPES = new Set(['rich_text', 'checklist', 'faq', 'callout']);
const ORDER = [
  'essentials', 'test-types-booking', 'listening-master-guide', 'reading-master-guide',
  'writing-master-guide', 'speaking-master-guide', 'band-scores-improvement-map',
  'intricacies-traps-myths', 'updates-policy', 'study-plans', 'test-day-guide',
  'retake-results-strategy',
];
const OFFICIAL = /^https:\/\/([a-z.]+\.)?(ielts\.org|britishcouncil\.(org|uz)|idp\.com|gov\.uk|canada\.ca|homeaffairs\.gov\.au)\//;
const PRESS = /^https:\/\/kun\.uz\//;
const TAG = '$ipb$';

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const fail = (message) => { throw new Error(message); };
const words = (value) => {
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean).length;
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + words(item), 0);
  if (value && typeof value === 'object') return Object.values(value).reduce((sum, item) => sum + words(item), 0);
  return 0;
};
const quote = (text) => (text.includes(TAG) ? fail(`Content contains ${TAG}`) : `${TAG}${text}${TAG}`);
const json = (value) => `${quote(JSON.stringify(value))}::jsonb`;
const isMd5 = (value) => /^[0-9a-f]{32}$/.test(value ?? '');

const checkSection = (where, section) => {
  if (!BLOCK_TYPES.has(section.block_type)) fail(`${where}: block_type ${section.block_type}`);
  if (!section.heading?.trim()) fail(`${where}: missing heading`);
  if (section.block_type === 'checklist' && !section.content.items?.length) fail(`${where}: empty checklist`);
  if (section.block_type === 'faq' && !section.content.items?.every((i) => i.question && i.answer)) fail(`${where}: bad faq`);
};

const modules = ORDER.map((slug) => {
  const module = read(path.join(base, 'modules', `${slug}.json`));
  if (module.slug !== slug) fail(`${slug}: slug mismatch`);
  const headings = new Set();
  for (const section of module.sections) {
    checkSection(`${slug}: ${section.heading}`, section);
    if (headings.has(section.heading)) fail(`${slug}: duplicate heading ${section.heading}`);
    headings.add(section.heading);
  }
  module.corrections.forEach((section) => checkSection(`${slug}: ${section.heading}`, section));
  for (const row of [...module.corrections.map((c) => c.replaces), ...module.retire]) {
    if (!isMd5(row.content_md5)) fail(`${slug}: ${row.heading} has no fingerprint`);
  }
  if (!module.sections.some((s) => s.block_type === 'checklist')) fail(`${slug}: needs a checklist`);
  if (!/^[A-D]{10}$/.test(module.answer_key)) fail(`${slug}: needs 10 self-check answers`);
  const answers = module.sections
    .filter((s) => s.heading.startsWith('Check yourself'))
    .flatMap((s) => [...s.content.exercise.answer.matchAll(/^\*\*\d+\. ([A-D])\.\*\*/gm)].map((m) => m[1]))
    .join('');
  if (answers !== module.answer_key) fail(`${slug}: explanations do not match the answer key`);
  if (!module.sources.length || !module.sources.every((s) => (s.type === 'press' ? PRESS : OFFICIAL).test(s.url) && s.checked_on)) fail(`${slug}: bad source`);
  return module;
});

const premium = read(path.join(base, 'premium-corrections.json')).map((row) => {
  const section = read(path.join(base, 'premium-guides', `${row.slug}.json`)).sections[row.n - 1];
  checkSection(`${row.slug}#${row.n}`, section);
  if (!isMd5(row.content_md5)) fail(`${row.slug}#${row.n} has no fingerprint`);
  return { ...row, section };
});

const labId = (slug, n) => `md5('schood-ielts-pb-section:${slug}:${n}')::uuid`;
const file = (slug, dir = 'modules') => `content/ielts-playbook/${dir}/${slug}.json`;

const oldRows = [
  ...modules.flatMap((m) => [
    ...m.corrections.map((c) => ({ slug: m.slug, id: `'${c.replaces.id}'::uuid`, md5: c.replaces.content_md5 })),
    ...m.retire.map((r) => ({ slug: m.slug, id: `'${r.id}'::uuid`, md5: r.content_md5 })),
  ]),
  ...premium.map((p) => ({ slug: p.slug, id: labId(p.slug, p.n), md5: p.content_md5 })),
];
const newRows = [
  ...modules.flatMap((m) => m.corrections.map((c) => ({
    slug: m.slug, id: `'${c.replaces.id}'::uuid`, key: `${m.slug}:fix:${c.replaces.sort_order}`, section: c, file: file(m.slug),
  }))),
  ...premium.map((p) => ({
    slug: p.slug, id: labId(p.slug, p.n), key: `${p.slug}:fix:${p.n}`, section: p.section, file: file(p.slug, 'premium-guides'),
  })),
];
const added = modules.flatMap((m) => {
  // A page whose old opening is retired starts from 1. Every other page keeps its guide first.
  const start = m.retire.some((r) => r.sort_order === 1) ? 0 : 1000;
  return m.sections.map((section, i) => ({ slug: m.slug, key: `${m.slug}:${i + 1}`, sort: start + i + 1, section, file: file(m.slug) }));
});
const sources = [...new Map(modules.flatMap((m) => m.sources).map((s) => [s.url, s])).values()];
const links = modules.flatMap((m) => m.sources.map((s, i) => `  ('${m.slug}', '${s.url}', ${101 + i})`));
const provider = (url) => (/britishcouncil/.test(url) ? 'british-council' : /idp\.com/.test(url) ? 'idp' : /ielts\.org/.test(url) ? 'ielts-org' : PRESS.test(url) ? 'press' : 'government');
const summaries = modules.filter((m) => m.summary);
const newId = "md5('schood-ielts-pb-module:' || seed.key)::uuid";
const count = (rows) => rows.reduce((sum, row) => sum + words(row.section.content), 0).toLocaleString('en-GB');

const sql = `-- ============================================================================
-- IELTS Playbook: 2027 facts, worked examples and self-checks
-- ----------------------------------------------------------------------------
-- GENERATED by scripts/content/ielts-playbook-modules.mjs. Do not edit by hand.
--
-- * Adds ${added.length} sections (${count(added)} words) to the 12 free modules, with 10
--   self-check questions in each.
-- * Corrects ${newRows.length} published sections that still described paper tests or older rules.
-- * Archives ${oldRows.length - newRows.length} sections with no replacement. ${modules.find((m) => m.slug === 'updates-policy').retire.length} of them are the old
--   "updates-policy" text, which was written for editors and shown to learners.
--
-- No row is deleted and no slug or title changes. An old section is archived only if
-- its content is exactly what was reviewed on ${modules[0].checked_on}. If somebody has
-- edited it since, it stays published and its correction is skipped. Safe to run twice.
--
-- UNDO (all of it, in this order):
--   delete from public.ielts_playbook_page_sections
--     where metadata->>'seeded_by' = '${migrationName}';
--   update public.ielts_playbook_page_sections
--     set status = 'published', metadata = metadata - 'archived_by'
--     where metadata->>'archived_by' = '${migrationName}';
--   delete from public.ielts_playbook_page_sources
--     where citation_note = 'Checked ${modules[0].checked_on}';
--   delete from public.ielts_playbook_sources
--     where metadata->>'seeded_by' = '${migrationName}'
--       and not exists (select 1 from public.ielts_playbook_page_sources l where l.source_id = ielts_playbook_sources.id)
--       and not exists (select 1 from public.ielts_playbook_market_sources l where l.source_id = ielts_playbook_sources.id);
--   update public.ielts_playbook_pages
--     set summary = metadata->>'previous_summary',
--         seo_description = case when seo_description = summary
--           then metadata->>'previous_summary' else seo_description end,
--         metadata = metadata - 'previous_summary'
--     where metadata ? 'previous_summary';
-- (The newer "last checked" dates on existing sources stay, which is harmless.)
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- 1. Archive the reviewed text that is out of date.
with old(slug, id, content_md5) as (
  values
${oldRows.map((r) => `    ('${r.slug}', ${r.id}, '${r.md5}')`).join(',\n')}
)
update public.ielts_playbook_page_sections section
set status = 'archived',
    metadata = section.metadata || jsonb_build_object('archived_by', '${migrationName}')
from old
join public.ielts_playbook_pages page on page.slug = old.slug and page.locale_code = 'en'
where section.id = old.id
  and section.page_id = page.id
  and section.status = 'published'
  and md5(section.content::text) = old.content_md5;

-- 2. Put each corrected section where the archived one stood.
with seed(key, old_id, block_type, heading, content, source_file) as (
  values
${newRows.map((r) => `    ('${r.key}', ${r.id}, '${r.section.block_type}', ${quote(r.section.heading)}, ${json(r.section.content)}, '${r.file}')`).join(',\n')}
)
insert into public.ielts_playbook_page_sections as section
  (id, page_id, block_type, heading, status, sort_order, content, metadata)
select ${newId}, old.page_id, seed.block_type, seed.heading, 'published', old.sort_order, seed.content,
  jsonb_build_object('seeded_by', '${migrationName}', 'content_revision', '${REVISION}', 'source_file', seed.source_file, 'replaces', old.id)
from seed
join public.ielts_playbook_page_sections old on old.id = seed.old_id
where old.metadata->>'archived_by' = '${migrationName}'
on conflict (id) do update
set block_type = excluded.block_type, heading = excluded.heading, content = excluded.content
where section.updated_by is null
  and (section.block_type, section.heading, section.content) is distinct from (excluded.block_type, excluded.heading, excluded.content);

-- 3. Add the new teaching sections and self-checks.
with seed(slug, key, sort_order, block_type, heading, content, source_file) as (
  values
${added.map((r) => `    ('${r.slug}', '${r.key}', ${r.sort}, '${r.section.block_type}', ${quote(r.section.heading)}, ${json(r.section.content)}, '${r.file}')`).join(',\n')}
)
insert into public.ielts_playbook_page_sections as section
  (id, page_id, block_type, heading, status, sort_order, content, metadata)
select ${newId}, page.id, seed.block_type, seed.heading, 'published', seed.sort_order, seed.content,
  jsonb_build_object('seeded_by', '${migrationName}', 'content_revision', '${REVISION}', 'source_file', seed.source_file)
from seed
join public.ielts_playbook_pages page on page.slug = seed.slug and page.locale_code = 'en'
on conflict (id) do update
set block_type = excluded.block_type, heading = excluded.heading, content = excluded.content
where section.updated_by is null
  and (section.block_type, section.heading, section.content) is distinct from (excluded.block_type, excluded.heading, excluded.content);

-- 4. Page summaries that no longer describe the page.
with seed(slug, old_summary, new_summary) as (
  values
${summaries.map((m) => `    ('${m.slug}', ${quote(m.summary.from)}, ${quote(m.summary.to)})`).join(',\n')}
)
update public.ielts_playbook_pages page
set summary = seed.new_summary,
    seo_description = case when page.seo_description = seed.old_summary then seed.new_summary else page.seo_description end,
    metadata = page.metadata || jsonb_build_object('previous_summary', seed.old_summary)
from seed
where page.slug = seed.slug and page.locale_code = 'en' and page.summary = seed.old_summary;

-- 5. The pages the facts were checked against: official ones, and one press report.
insert into public.ielts_playbook_sources as source
  (id, source_type, provider_key, title, url, summary, status, published_at, verified_at, last_checked_at, metadata)
values
${sources.map((s) => `  (md5('schood-ielts-pb-source:${s.url}')::uuid, '${s.type === 'press' ? 'news' : 'official_url'}', '${provider(s.url)}', ${quote(s.title)}, '${s.url}', '${s.type === 'press' ? 'Press report used where no official page gives a date.' : 'Official page used to check this guide.'}', 'published', '${s.checked_on}', '${s.checked_on}', '${s.checked_on}', jsonb_build_object('seeded_by', '${migrationName}'))`).join(',\n')}
on conflict (url) where url is not null do update
set verified_at = excluded.verified_at, last_checked_at = excluded.last_checked_at
where source.last_checked_at is null or source.last_checked_at < excluded.last_checked_at;

with link(slug, url, sort_order) as (
  values
${links.join(',\n')}
)
insert into public.ielts_playbook_page_sources (page_id, source_id, sort_order, citation_note, is_primary)
select page.id, source.id, link.sort_order, 'Checked ${modules[0].checked_on}', false
from link
join public.ielts_playbook_pages page on page.slug = link.slug and page.locale_code = 'en'
join public.ielts_playbook_sources source on source.url = link.url
on conflict (page_id, source_id) do nothing;

commit;
`;

if (process.argv.includes('--check')) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current !== sql) {
    console.error(`${path.relative(root, target)} is stale; run node scripts/content/ielts-playbook-modules.mjs`);
    process.exit(1);
  }
  console.log('playbook modules migration is up to date');
} else {
  fs.writeFileSync(target, sql);
  for (const m of modules) console.log(`${m.slug}: ${m.sections.length} new sections, ${words(m.sections.map((s) => s.content))} words, ${m.answer_key.length} questions, ${m.corrections.length} corrected, ${m.retire.length} retired`);
  console.log(`premium: ${premium.length} corrected; wrote ${path.relative(root, target)} (${(Buffer.byteLength(sql) / 1024).toFixed(0)} KB)`);
}
