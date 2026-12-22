// What still has to be said in Russian and Uzbek. Every sentence in t(), many() and say(), and the names kept in lists.
//   deno run -A --no-lock --unstable-sloppy-imports words.ts            how many are missing, by part
//   deno run -A --no-lock --unstable-sloppy-imports words.ts ru app     the missing ones of a part, as JSON
// Parts: app (screens, tools, ways, public pages) goes to src/words/ru.ts; the others to src/words/ru-<part>.ts.
import { kindFiles, kindList } from './src/kinds/index.ts';
import { ways } from './src/app/ways.ts';
import { packList } from './src/packs/index.ts';
import { tables } from './src/engine/reader.ts';
import { speak } from './src/say.ts';
import type { ProblemKind } from './src/engine/types.ts';

const here = new URL('.', import.meta.url), read = (p: string) => Deno.readTextFileSync(new URL(p, here));
const files = (d: string): string[] => [...Deno.readDirSync(new URL(d, here))].flatMap((e) => (e.isDirectory ? files(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
const Q = `('(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\$]|\\\\.)*\`)`, one = new RegExp(`(?<![\\w.])(?:t|say)\\(\\s*${Q}\\s*[,)]`, 'g'), two = new RegExp(`(?<![\\w.])many\\([^'"]*?${Q}\\s*,\\s*${Q}`, 'g'), either = new RegExp(`(?<![\\w.])t\\([^()'"]*\\?\\s*${Q}\\s*:\\s*${Q}\\s*[,)]`, 'g');
const plain = (q: string): string => new Function(`return ${q}`)();
export function said(text: string) { const out = new Set<string>(); for (const m of text.matchAll(one)) out.add(plain(m[1])); for (const m of text.matchAll(two)) out.add(`${plain(m[1])}|${plain(m[2])}`); for (const m of text.matchAll(either)) { out.add(plain(m[1])); out.add(plain(m[2])); } return out; }
/** Names in lists: { name: '…', what: '…' } and the like, in the files where the screen passes them through t(). */
const listed = (text: string, keys: string) => [...text.matchAll(new RegExp(`(?<![\\w.])(?:${keys}):\\s*${Q}`, 'g'))].map((m) => plain(m[1]));
const inside = (text: string, from: string, to: string) => { const a = text.indexOf(from), b = text.indexOf(to, a); return a < 0 || b < 0 ? '' : text.slice(a, b); }, strings = (text: string) => [...text.matchAll(new RegExp(Q, 'g'))].map((m) => plain(m[1])).filter((x) => /[A-Za-z]{2}/.test(x) && !x.startsWith('/'));
export const parts: Record<string, Set<string>> = { app: new Set() };
for (const f of files('src')) { if (/\/(words|bench)/.test(f) || /\/packs\/(?!index)/.test(f)) continue; const k = /^src\/kinds\/(\w+)\.ts$/.exec(f)?.[1]; const into = k && k !== 'index' ? (parts[k] ??= new Set()) : parts.app; for (const x of said(read(f))) into.add(x); }
for (const f of files('src/tools')) for (const x of listed(read(f), 'name|what')) parts.app.add(x);
for (const k of kindList) { parts.app.add(k.name); parts.app.add(k.topic); }
for (const p of packList) { parts.app.add(p.name); parts.app.add(p.what); }
for (const x of [...strings(inside(read('src/tools/index.ts'), 'export const shelves', 'as const')).filter((x) => /^[A-Z]/.test(x)), 'in the morning', 'in the afternoon', 'in the evening', 'You do better in the morning', 'You do better in the afternoon', 'You do better in the evening', ...listed(read('src/app/sound.ts'), 'name')]) parts.app.add(x);
// The ways: their stages, what to do on a day, their pages and the headings of the tables on them.
const eachText = (v: unknown, key = ''): void => { if (typeof v === 'string') { if (/[A-Za-z]{2}/.test(v) && !['id', 'tool', 'to', 'by', 'kind', 'level'].includes(key)) parts.app.add(v); } else if (Array.isArray(v)) v.forEach((x) => eachText(x, key)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'until') eachText(x, k); };
eachText(ways);
// The steps inside a kind: ['Whole solutions', 'A term is missing'].
for (const k of kindFiles) try { for (const m of read(`src/kinds/${k}.ts`).matchAll(/steps:\s*\[([^\]]*)\]/g)) for (const x of strings(m[1])) (parts[k] ??= new Set()).add(x); } catch { /* not written yet */ }
// Sentences that only come together while a problem is made, t(why) and the like, and the tables of words (see
// src/engine/reader.ts): every kind makes problems until nothing new turns up, always the same ones. The dictionary here says
// each word again in English, so that a sentence made of forms asks for all its parts.
const only = import.meta.main ? Deno.args[1] : undefined;
for (const k of kindFiles) {
  if (only && only !== k) continue;
  const before = new Set(tables), asked = new Set<string>(), into = (parts[k] ??= new Set());
  const forms = (key: string) => { const f = / = /.test(key) ? key.slice(key.indexOf(' = ') + 3).split('|') : /^[^ {}]+(\/[^ /{}]+){3}$/.test(key) || /^[^|{}=]+\/[^|{}=]+\/[^|{}=]+ing\b[^|{}=]*$/.test(key) ? key.split('/') : null; return f && Array.from({ length: 24 }, (_, i) => f[i % f.length]).join('|'); };
  let list: ProblemKind[]; try { list = (await import(new URL(`src/kinds/${k}.ts`, here).href))[k]; } catch { continue; }
  speak('ru', new Proxy({}, { get: (_, key) => { if (typeof key !== 'string') return undefined; asked.add(key); return forms(key) ?? undefined; } }));
  for (const kind of list) { for (const x of kind.steps ?? []) into.add(x); for (let level = 1; level <= kind.levels; level++) { let seed = 7 * level; const r = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; for (let i = 0, last = 0, n = asked.size; i < 3000 && i - last < 300; i++) { try { kind.make(r, level); } catch { /* the kind's own tests say so */ } if (asked.size > n) { n = asked.size; last = i; } } } }
  speak('en', {});
  for (const x of [...asked, ...[...tables].filter((x) => !before.has(x))]) if (!parts.app.has(x)) into.add(x);
}
export const have = async (l: string, part: string): Promise<Record<string, string>> => { try { return (await import(new URL(`src/words/${l}${part === 'app' ? '' : `-${part}`}.ts`, here).href)).default; } catch (e) { if (/not found|Cannot find/i.test(String(e))) return {}; throw e; } };
// Lists that a screen passes through t() as a whole: names of elements, intervals, the public pages. What a language says and the
// source has word for word is shown somewhere, so it isn't called unused.
const listedToo = new Set<string>();
{ const all = files('src').filter((f) => !/\/(words|bench)/.test(f) && !/\/packs\/(?!index)/.test(f)).map(read).join('\n').replace(/\\n/g, '\n').replace(/\\(['"`])/g, '$1'), shown = (x: string) => { for (let i = all.indexOf(x); i >= 0; i = all.indexOf(x, i + 1)) if (/['"`=,|>:\s\d]/.test(all[i - 1]) && /['"`=,|<:;]| \d/.test(all.slice(i + x.length, i + x.length + 2))) return true; return false; }; for (const l of ['ru', 'uz']) for (const x of Object.keys(await have(l, 'app'))) if (!parts.app.has(x) && shown(x)) listedToo.add(x); }
/** What a part still lacks. The words of the app are always there, so a part doesn't have to say them again. */
const lacks = async (l: string, part: string) => { const w = { ...await have(l, 'app'), ...await have(l, part) }; return [...parts[part]].filter((x) => !(x in w)); };
if (import.meta.main) {
  const [l, part] = Deno.args;
  if (l === 'unused') console.log(JSON.stringify(Object.fromEntries(await Promise.all(['ru', 'uz'].map(async (l) => [l, Object.keys(await have(l, 'app')).filter((x) => !parts.app.has(x) && !listedToo.has(x))]))), null, 1));
  else if (l) console.log(JSON.stringify(await lacks(l, part ?? 'app'), null, 1));
  else for (const [p, all] of Object.entries(parts)) { const n = await Promise.all(['ru', 'uz'].map(async (l) => { const w = await have(l, p); return `${l}: ${(await lacks(l, p)).length} missing, ${Object.keys(w).filter((x) => !all.has(x) && !(p === 'app' && listedToo.has(x))).length} unused`; })); console.log(`${p}: ${all.size} sentences. ${n.join('. ')}`); }
}
