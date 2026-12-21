// What still has to be said in Russian and Uzbek. Every sentence in t(), many() and say(), and the names kept in lists.
//   deno run -A --no-lock --unstable-sloppy-imports words.ts            how many are missing, by part
//   deno run -A --no-lock --unstable-sloppy-imports words.ts ru app     the missing ones of a part, as JSON
// Parts: app (screens, tools, ways, public pages) goes to src/words/ru.ts; the others to src/words/ru-<part>.ts.
import { kindFiles, kindList } from './src/kinds/index.ts';
import { packList } from './src/packs/index.ts';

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
// The steps inside a kind: ['Whole solutions', 'A term is missing'].
for (const k of kindFiles) try { for (const m of read(`src/kinds/${k}.ts`).matchAll(/steps:\s*\[([^\]]*)\]/g)) for (const x of strings(m[1])) (parts[k] ??= new Set()).add(x); } catch { /* not written yet */ }
export const have = async (l: string, part: string): Promise<Record<string, string>> => { try { return (await import(new URL(`src/words/${l}${part === 'app' ? '' : `-${part}`}.ts`, here).href)).default; } catch (e) { if (/not found|Cannot find/i.test(String(e))) return {}; throw e; } };
if (import.meta.main) {
  const [l, part] = Deno.args;
  if (l) { const w = await have(l, part ?? 'app'); console.log(JSON.stringify([...parts[part ?? 'app']].filter((x) => !(x in w)), null, 1)); }
  else for (const [p, all] of Object.entries(parts)) { const n = await Promise.all(['ru', 'uz'].map(async (l) => { const w = await have(l, p); return `${l}: ${[...all].filter((x) => !(x in w)).length} missing, ${Object.keys(w).filter((x) => !all.has(x)).length} unused`; })); console.log(`${p}: ${all.size} sentences. ${n.join('. ')}`); }
}
