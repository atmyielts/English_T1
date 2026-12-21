// Every ready subject opens whole: its ideas stand in a sound order, its problems and tools exist, and the list says what is true.
// When the list is out of date this test prints the right one.
import { check } from '../src/engine/check.ts';
import { kindList } from '../src/kinds/index.ts';
import { inWords, texts } from '../src/packs/say.ts';
import type { Pack } from '../src/packs/types.ts';
import { loadPack, packFiles, packList, unpack, type PackLine } from '../src/packs/index.ts';

const ok = (x: unknown, say: string) => { if (!x) throw new Error(say); };
const toolIds = new Set([...Deno.readDirSync(new URL('../src/tools/', import.meta.url))].filter((f) => /\.tsx?$/.test(f.name)).flatMap((f) => [...Deno.readTextFileSync(new URL(`../src/tools/${f.name}`, import.meta.url)).matchAll(/\{ id: '([\w-]+)', name:/g)].map((m) => m[1])));
const there = packFiles.filter((f) => { try { Deno.statSync(new URL(`../src/packs/${f}.ts`, import.meta.url)); return true; } catch { return false; } });
const levels = new Map(kindList.map((k) => [k.id, k.levels]));

for (const file of there) Deno.test(`${file} is whole`, async () => {
  const p = await loadPack(file), ids = new Set(p.ideas.map((i) => i.id)), seen = new Set<string>(), says = `${file}: `;
  ok(ids.size === p.ideas.length, says + 'two ideas share an id');
  for (const i of p.pages.flatMap((g) => g.ideas)) { ok(ids.has(i), `${says}page names ${i}, which isn't there`); ok(!seen.has(i), `${says}${i} is on two pages`); const x = p.ideas.find((y) => y.id === i)!; for (const n of x.needs ?? []) ok(seen.has(n), `${says}${i} needs ${n}, which comes later or not at all`); seen.add(i); }
  ok(seen.size === ids.size, says + 'an idea is on no page');
  for (const i of p.ideas) {
    ok(i.text.length > 10 && i.points.length >= 2 && i.explain.length >= 1, `${says}${i.id} is thin`);
    if (i.mixed) ok(ids.has(i.mixed), `${says}${i.id} is mixed with ${i.mixed}, which isn't there`);
    ok((i.problems?.length ?? 0) + (i.asks?.length ?? 0) > 0, `${says}${i.id} can't be practised`);
    for (const q of i.problems ?? []) ok(q.level >= 1 && q.level <= (levels.get(q.kind) ?? 0), `${says}${i.id}: no level ${q.level} of ${q.kind}`);
    for (const t of i.tools ?? []) ok(toolIds.has(t.tool), `${says}${i.id}: no tool ${t.tool}`);
    for (const a of i.asks ?? []) if (a.check) { ok(check(a.answer, { ...a, check: a.check! }).right, `${says}${i.id}: "${a.answer}" isn't accepted for "${a.ask}"`); for (const s of a.slips ?? []) ok(!check(s.answer, { ...a, check: a.check! }).right, `${says}${i.id}: the mistake "${s.answer}" counts as right`); }
  }
  const made = unpack(p, () => ({})); ok(made.ideas.length === p.ideas.length && made.pages.length === p.pages.length && made.ideas.every((i) => i.page && (i.needs ?? []).every((n) => made.ideas.some((x) => x.id === n))), says + 'does not open whole');
});
Deno.test('the list of subjects says what is in them', async () => {
  const right: PackLine[] = []; for (const file of there) { const p = await loadPack(file); right.push({ id: p.id, file, name: p.name, field: p.field, ...(p.lang ? { lang: p.lang } : {}), what: p.what, hours: p.hours, ideas: p.ideas.length, endless: p.ideas.filter((i) => i.problems?.length).length }); }
  const text = right.map((r) => `  ${JSON.stringify(r).replace(/"(\w+)":/g, '$1: ').replace(/,(?=\w+: )/g, ', ').replace(/"((?:[^"\\]|\\.)*)"/g, (_, x) => `'${x.replace(/\\"/g, '"').replace(/'/g, "\\'")}'`)},`).join('\n');
  if (Deno.args.includes('--write')) { const u = new URL('../src/packs/index.ts', import.meta.url), s = Deno.readTextFileSync(u); Deno.writeTextFileSync(u, s.replace(/(packList: PackLine\[\] = \[\n)[\s\S]*?(\];)/, (_, a, b) => `${a}${text}\n${b}`)); return; }
  ok(JSON.stringify(packList) === JSON.stringify(right), `src/packs/index.ts should hold:\n${text}`);
});

// A subject in Russian or Uzbek: nothing is left in English by accident, the app takes its own answers, and a known slip stays a slip.
for (const file of there) for (const lang of ['ru', 'uz']) Deno.test(`${file} is whole in ${lang}`, async () => {
  const p = (await import(new URL(`../src/packs/${file}.ts`, import.meta.url).href)).default as Pack, w = (await import(new URL(`../src/words/${lang}-pack-${file}.ts`, import.meta.url).href)).default as Record<string, string>;
  const missing = texts(p).filter((x) => !(x in w)); ok(!missing.length, `${missing.length} texts are missing: ${missing.slice(0, 3).join(' / ')}`);
  for (const i of inWords(p, w).ideas) for (const q of i.asks ?? []) { ok(check(q.answer, q as never).right, `its own answer "${q.answer}" is refused: ${q.ask}`); for (const x of q.slips ?? []) ok(!check(x.answer, q as never).right, `the slip "${x.answer}" counts as right: ${q.ask}`); }
});
