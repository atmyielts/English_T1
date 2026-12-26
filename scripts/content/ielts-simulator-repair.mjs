#!/usr/bin/env node
// Repairs the 40 live IELTS Academic mocks and adds what the review page needs.
//
// The mocks were imported before this repository held their content, so this script starts from an
// export of the live rows and writes a migration that changes only what is broken:
//   - Reading matching groups whose option ids never equal the stored key (always marked wrong)
//   - lost heading and option texts, and passages without the paragraph letters the questions use
//   - listening groups where a letter is needed twice but could be chosen only once
//   - missing maps, blank item labels, and the wording and key fixes in repairs/mock-NN.json
//   - review notes and listening scripts, stored beside the private answer keys
//
//   node scripts/content/ielts-simulator-repair.mjs --live=<units.json> --prints=<fingerprints.json> --restored=<texts.json>
//
// Every changed row is copied to a backup table first, and a row is only changed when it still has
// the content this script read, so a later edit is never overwritten.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MAPS } from './ielts-listening-maps.mjs';

const root = path.resolve(import.meta.dirname, '..', '..');
const dir = path.join(root, 'content', 'ielts-simulator');
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const optional = (file, fallback) => (fs.existsSync(file) ? read(file) : fallback);
const live = read(arg('live'));
const prints = new Map(read(arg('prints')).rows.map((r) => [r.id, r]));
const restored = read(arg('restored'));
const STAMP = arg('stamp') ?? '20270101100000';
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
// The ids behind a group's questions, in the order learners see them. The key is stored
// in its own order, so counting along the key would hit the wrong question.
const printedIds = (d) => (d.blanks ?? d.items ?? d.statements ?? d.rows?.flat().filter((c) => c.blank_id).map((c) => ({ id: c.blank_id })) ?? []).map((x) => String(x.id));
const LETTERS = 'ABCDEFGHI';
const problems = [];
const counts = {};
const count = (what, n = 1) => { counts[what] = (counts[what] ?? 0) + n; };
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const uuid = (key) => {
  const h = crypto.createHash('sha256').update(`schood-ielts-map:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
// Same rules as normalizeText and normalizeChoiceToken in supabase/functions/score-session.
export const token = (raw) => String(raw).trim().toUpperCase().replace(/^OPTION[\s_-]*/i, '').replace(/[^A-Z0-9_-]+/g, '');
const plain = (raw) => String(raw).toLowerCase().replace(/[’`´]/g, "'").replace(/[^a-z0-9]+/g, ' ').trim();
const bare = (s) => /^([A-H]|[ivx]+)[.)]?$/i.test(String(s ?? '').trim());
const paragraphs = (t) => t.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
const lettered = (t) => paragraphs(t).filter((p, i) => new RegExp(`^${LETTERS[i]}[.)\\s]`).test(p)).length >= paragraphs(t).length - 1;

const mocks = new Map();
for (const u of live) {
  const n = u.exp.slice(-2);
  if (!mocks.has(n)) mocks.set(n, []);
  mocks.get(n).push({ ...u, was: { data: clone(u.data), correct: clone(u.correct), o: u.o }, data: clone(u.data), correct: clone(u.correct) });
}

const images = [];
const reviews = new Map();
const scripts = new Map();

for (const [n, units] of [...mocks].sort()) {
  const byId = new Map(units.map((u) => [u.id, u]));
  const missing = optional(path.join(dir, 'repairs', `mock-${n}.missing.json`), { options: {}, keys: {}, notes: {} });
  const passageOf = (u) => units.find((x) => x.type === 'reading_passage' && x.part === u.part && x.sec === u.sec);

  for (const u of units) {
    const d = u.data;
    // 1. Texts lost in the import.
    const texts = restored[u.id] ?? missing.options?.[u.id];
    if (texts) {
      if (texts.length !== d.options.length) problems.push(`${n} ${u.id}: ${texts.length} texts for ${d.options.length} options`);
      d.options = d.options.map((o, i) => ({ ...o, label: `${/headings/.test(u.type) ? ROMAN[i] : LETTERS[i]}. ${texts[i][0].toUpperCase()}${texts[i].slice(1)}` }));
      if (/headings/.test(u.type) && /^List of Headings/i.test(d.prompt)) d.prompt = d.prompt.replace(/^List of Headings[\s\S]*?viii\.[^\n]*\n+/i, '');
      count(/headings/.test(u.type) ? 'heading lists given their text back' : 'choice questions given their options back');
      if (missing.keys?.[u.id]) u.correct = clone(missing.keys[u.id]);
    }
    // 2. Option ids the marker can match with the key.
    if (/^question_matching/.test(u.type) && u.correct?.matches) {
      const ids = new Set(d.options.map((o) => token(o.id)));
      if (Object.values(u.correct.matches).some((v) => !ids.has(token(v)))) {
        d.options = d.options.map((o, i) => ({ ...o, id: /headings/.test(u.type) ? ROMAN[i] : LETTERS[i] }));
        count('matching groups that can now be marked right');
        count('questions in those groups', Object.keys(u.correct.matches).length);
      }
      if (/headings/.test(u.type)) d.options = d.options.map((o, i) => ({ ...o, label: /^[ivx]+[.)]\s/.test(o.label) ? o.label : `${ROMAN[i]}. ${o.label.replace(/^[ivx]+[.)]?\s+(?=[A-Z])/, '')}` }));
      // 3. Letters that are needed more than once.
      const keys = Object.values(u.correct.matches);
      if (!d.allow_reuse && (/more than once/i.test(d.prompt ?? '') || new Set(keys).size < keys.length)) {
        d.allow_reuse = true;
        if (!/more than once/i.test(d.prompt)) d.prompt = `${d.prompt.replace(/Choose FIVE answers from the box and write/i, 'Write')}\nNB You may use any letter more than once.`;
        count('groups where a letter can now be used twice');
      }
      // 4. Labels stored under another name.
      if (d.items.some((i) => !i.label)) { d.items = d.items.map((i) => ({ ...i, label: i.label ?? i.prompt })); count('groups given their item names back'); }
      // 5. Paragraph letters the questions refer to.
      const passage = u.sec === 'Reading' && (/headings/.test(u.type) || /paragraph|A-[F-H]/.test(d.prompt)) ? passageOf(u) : null;
      if (passage && !lettered(passage.data.text)) {
        passage.data.text = paragraphs(passage.data.text).map((p, i) => `${LETTERS[i]}\n${p}`).join('\n\n');
        count('passages given paragraph letters');
      }
    }
  }

  // A gap drawn as a line while its box sits at the start of the sentence: put the box in the gap.
  for (const u of units.filter((x) => x.type === 'question_gap_fill' && /_{4,}/.test(x.data.text ?? ''))) {
    let q = 0;
    const numbers = u.md.question_numbers ?? [];
    const text = u.data.text.split('\n').map((line) => {
      const m = /^\s*(\{\{[^}]+\}\})\.\s+(.*)$/.exec(line);
      const next = m && (m[2].match(/_{4,}/g) ?? []).length === 1 ? `${numbers[q]}. ${m[2].replace(/_{4,}/, m[1])}` : line.replace(/(\}\})\s*_{4,}/g, '$1');
      q += (line.match(/\{\{/g) ?? []).length;
      return next;
    }).join('\n');
    if (text !== u.data.text) { u.data.text = text; count('note groups whose boxes now sit in the gaps'); }
  }

  // 6. Wording and key fixes found while checking every answer.
  for (const r of optional(path.join(dir, 'repairs', `mock-${n}.json`), { repairs: [] }).repairs) {
    const m = /^passage-([123])$/.exec(r.unit);
    const u = m ? units.find((x) => x.type === 'reading_passage' && x.part === `Passage ${m[1]}`) : byId.get(r.unit);
    if (!u) { problems.push(`${n}: no unit ${r.unit}`); continue; }
    if (r.op === 'replace_text') {
      const seen = { n: 0 };
      const walk = (v) => {
        if (typeof v === 'string') { const parts = v.split(r.old); seen.n += parts.length - 1; return parts.join(r.new); }
        if (Array.isArray(v)) return v.map(walk);
        if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' ? x : walk(x)]));
        return v;
      };
      const next = walk(u.data);
      const twin = seen.n === 2 && u.data.options?.some((o) => o.label === o.text);
      if (seen.n !== 1 && !twin) problems.push(`${n} q${r.q}: "${r.old.slice(0, 60)}" occurs ${seen.n} times`);
      u.data = next;
    } else {
      const box = u.correct?.blanks ?? u.correct?.cells ?? u.correct?.matches ?? null;
      const q = box ? (r.q in box ? r.q : printedIds(u.data)[(u.md.question_numbers ?? []).map(String).indexOf(String(r.q))]) : null;
      if (box && !(q in box)) { problems.push(`${n} q${r.q}: not in the key`); continue; }
      if (r.op === 'set_choice') {
        if (box) box[q] = r.value;
        else { const i = LETTERS.indexOf(r.value); u.correct.option_id = u.data.options[i]?.id ?? problems.push(`${n} q${r.q}: no option ${r.value}`); }
      } else {
        const list = box ? [box[q]].flat() : u.correct.answers;
        const next = r.op === 'set_answers' ? r.values : [...list, ...r.values.filter((v) => !list.some((x) => plain(x) === plain(v)))];
        if (box) box[q] = next; else u.correct.answers = next;
      }
    }
    count(`${r.op} fixes`);
  }

  // 7. Mock 37 names its options, so it needs no map, only a question that says so.
  for (const u of units) if (n === '37' && /^Health Fair Layout/.test(u.data.prompt ?? '')) u.data.prompt = 'Health Fair Layout\nWhich booth is in each place? Choose the correct letter, A-H.';

  // 8. Notes, then heading lists whose answers ran i, ii, iii in passage order.
  const notes = optional(path.join(dir, 'review', `mock-${n}.json`), { units: {} }).units;
  for (const [id, more] of Object.entries(missing.notes ?? {})) notes[id] = { ...(notes[id] ?? {}), ...more };
  for (const u of units.filter((x) => x.type === 'question_matching_headings')) {
    const order = Object.values(u.correct.matches);
    if (!order.every((v, i) => v === ROMAN[i])) continue;
    const shift = [4, 0, 6, 2, 7, 1, 3, 5]; // old place -> new place
    const next = [];
    u.data.options.forEach((o, i) => { next[shift[i]] = { ...o, id: ROMAN[shift[i]], label: `${ROMAN[shift[i]]}. ${o.label.replace(/^[ivx]+[.)]\s*/, '')}` }; });
    u.data.options = next;
    u.correct.matches = Object.fromEntries(Object.entries(u.correct.matches).map(([k, v]) => [k, ROMAN[shift[ROMAN.indexOf(v)]]]));
    count('heading lists reordered because the answers ran i, ii, iii');
  }
  if (n === '15') {
    const move = [[0, 1, 2, 3], [2, 0, 1, 3], [1, 2, 3, 0], [3, 1, 0, 2]]; // new order of the old options
    units.filter((u) => u.type === 'question_single_choice' && u.sec === 'Reading' && u.md.question_number >= 37).forEach((u, i) => {
      u.data.options = move[i].map((from, to) => ({ ...u.data.options[from], label: `${LETTERS[to]}. ${u.data.options[from].label.slice(3)}` }));
    });
  }
  for (const [id, note] of Object.entries(notes)) { if (byId.has(id)) reviews.set(id, note); else problems.push(`${n}: note for unknown unit ${id}`); }

  // 9. Maps, placed straight before the question that needs one.
  if (MAPS[n]) {
    const first = Object.keys(MAPS[n].answers)[0];
    const q = units.find((u) => u.sec === 'Listening' && (u.md.question_numbers ?? []).map(String).includes(first));
    for (const [k, v] of Object.entries(MAPS[n].answers)) if ([q.correct.blanks[k]].flat()[0] !== v) problems.push(`${n}: the map puts ${k} at ${v}, the key says ${q.correct.blanks[k]}`);
    const partId = prints.get(q.id).part_id;
    images.push({ id: uuid(n), partId, order: q.o, data: { url: `/media/ielts-maps/mock-${n}.svg`, alt: MAPS[n].alt, caption: MAPS[n].title } });
    count('maps drawn');
  }

  // 10. Scripts of the recordings.
  const script = optional(path.join(dir, 'scripts', `mock-${n}.json`), null);
  if (script) for (const u of units.filter((x) => x.type === 'audio')) scripts.set(u.id, script.parts[u.part.slice(-1)] ?? problems.push(`${n}: no script for ${u.part}`));
  else problems.push(`${n}: no scripts`);
}

// Checks on the finished questions.
const all = [...mocks.values()].flat();
let noted = 0; let questions = 0;
for (const u of all) {
  if (!/^question/.test(u.type)) continue;
  const n = u.exp.slice(-2); const d = u.data; const where = `${n} ${u.sec} q${(u.md.question_numbers ?? [u.md.question_number])[0]}`;
  const isMap = /map|plan|layout/i.test(d.prompt ?? '');
  if (u.sec === 'Reading' && /headings|single/.test(u.type) && d.options.some((o) => bare(o.label))) problems.push(`${where}: an option has no text`);
  if (u.sec === 'Listening' && !isMap && (d.options ?? []).some((o) => bare(o.label))) problems.push(`${where}: an option has no text`);
  if (u.correct?.matches) {
    const ids = new Set(d.options?.map((o) => token(o.id)) ?? ['T', 'F', 'NG', 'Y', 'N']);
    for (const v of Object.values(u.correct.matches)) if (!ids.has(token(v)) && !/true_false|yes_no/.test(u.type)) problems.push(`${where}: key ${v} is not an option`);
    if (/headings|^question_matching$/.test(u.type) && u.data.items.some((i) => !i.label)) problems.push(`${where}: an item has no name`);
  }
  if (u.type === 'question_single_choice' && !d.options.some((o) => o.id === u.correct.option_id)) problems.push(`${where}: key is not an option`);
  const numbers = (u.md.question_numbers ?? [u.md.question_number]).map(String);
  if (u.type !== 'question_text' || u.sec === 'Reading' || u.sec === 'Listening') for (const q of numbers) { questions += 1; if (reviews.get(u.id)?.[q]) noted += 1; else problems.push(`${where}: no note for ${q}`); }
}
console.log(counts, { questions, noted, scripts: scripts.size, images: images.length });
if (problems.length) { console.error(`${problems.length} problems\n${problems.slice(0, 60).join('\n')}`); if (!process.argv.includes('--draft')) process.exit(1); }

if (process.argv.includes('--check')) process.exit(0);

// The migrations.
const sql = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const changedData = all.filter((u) => !same(u.data, u.was.data));
const changedKeys = all.filter((u) => !same(u.correct, u.was.correct));
const touched = [...new Set([...changedData, ...changedKeys].map((u) => u.id).concat([...reviews.keys(), ...scripts.keys()]))];
const head = (what) => `-- ${what}\n-- Written by scripts/content/ielts-simulator-repair.mjs. Do not edit by hand.\n`;
const undo = `-- Undo: delete the thirteen map pictures (metadata->>'source' = 'ielts-map'), then
--   update public.content_units u set data = b.data from public.ielts_mock_backup_20270101 b where b.unit_id = u.id;
--   update public.answer_keys k set correct = b.correct, metadata = b.key_metadata from public.ielts_mock_backup_20270101 b where b.unit_id = k.content_unit_id and b.correct is not null;
--   delete from public.answer_keys k using public.ielts_mock_backup_20270101 b where b.unit_id = k.content_unit_id and b.correct is null;\n`;
const files = [];
files.push(['ielts_mock_repairs', `${head('IELTS mocks: answers that could never be marked right, lost texts, paragraph letters and maps.')}${undo}
create table if not exists public.ielts_mock_backup_20270101 (
  unit_id uuid primary key,
  data jsonb not null,
  correct jsonb,
  key_metadata jsonb,
  saved_at timestamptz not null default now()
);
alter table public.ielts_mock_backup_20270101 enable row level security;
revoke all on public.ielts_mock_backup_20270101 from anon, authenticated;
comment on table public.ielts_mock_backup_20270101 is 'IELTS mock questions as they were before the January 2027 repair. Safe to drop once the repair has settled.';

insert into public.ielts_mock_backup_20270101(unit_id, data, correct, key_metadata)
select u.id, u.data, k.correct, k.metadata
from public.content_units u left join public.answer_keys k on k.content_unit_id = u.id
where u.id in (${touched.map((id) => `'${id}'`).join(',')})
on conflict (unit_id) do nothing;

${changedData.map((u) => `update public.content_units set data = ${sql(u.data)} where id = '${u.id}' and md5(data::text) = '${prints.get(u.id).d}';`).join('\n')}

${changedKeys.map((u) => `update public.answer_keys set correct = ${sql(u.correct)} where content_unit_id = '${u.id}' and md5(correct::text) = '${prints.get(u.id).k}';`).join('\n')}

-- Maps go straight before their question. Orders are unique inside a part, so later units step aside first.
${images.map((i) => `do $$ begin
  if exists (select 1 from public.parts where id = '${i.partId}') and not exists (select 1 from public.content_units where id = '${i.id}') then
    update public.content_units set display_order = display_order + 1000 where part_id = '${i.partId}' and display_order >= ${i.order};
    update public.content_units set display_order = display_order - 999 where part_id = '${i.partId}' and display_order >= 1000;
    insert into public.content_units(id, part_id, type, data, display_order, metadata) values ('${i.id}', '${i.partId}', 'image', ${sql(i.data)}, ${i.order}, '{"source":"ielts-map"}'::jsonb);
  end if;
end $$;`).join('\n')}
`]);
const note = ([id, n]) => `update public.answer_keys set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('review', ${sql(n)}) where content_unit_id = '${id}';`;
files.push(['ielts_mock_review_notes', `${head('IELTS mocks: why each answer is right, shown after a mock is finished.')}${[...reviews].map(note).join('\n')}\n`]);
files.push(['ielts_mock_listening_scripts', `${head('IELTS mocks: scripts of the recordings, shown after a mock is finished.')}${[...scripts].map(([id, lines]) => `insert into public.answer_keys(content_unit_id, correct, metadata) select u.id, '{}'::jsonb, ${sql({ transcript: lines })} from public.content_units u where u.id = '${id}' on conflict (content_unit_id) do update set metadata = coalesce(public.answer_keys.metadata, '{}'::jsonb) || excluded.metadata;`).join('\n')}\n`]);
files.forEach(([name, body], i) => {
  const file = path.join(root, 'supabase', 'migrations', `${Number(STAMP) + i * 100}_${name}.sql`);
  fs.writeFileSync(file, body);
  console.log(path.basename(file), `${Math.round(body.length / 1024)} KB`);
});
console.log({ changedQuestions: changedData.length, changedKeys: changedKeys.length });
