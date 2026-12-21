// Saying the ready subjects and the example space (sample) in Russian and Uzbek. A translator works on a numbered list, one text a line, so no key can be mistyped.
//   R="deno run -A --no-lock --no-check --unstable-sloppy-imports packwords.ts"
//   $R                         what is missing, by subject
//   $R list algebra            writes words-work/algebra.txt: "12<tab>text" (a line break inside a text is written \n)
//   $R make ru algebra         reads words-work/algebra.ru.txt ("12<tab>перевод", or "12<tab>=" when it stays as it is) and writes src/words/ru-pack-algebra.ts
//   $R missing ru algebra      the texts that have no translation yet, as JSON
//   $R add ru algebra x.json   puts a few translations into the dictionary: {"text": "перевод"}
import { check } from './src/engine/check.ts';
import { packFiles } from './src/packs/index.ts';
import { inWords, spaceInWords, texts } from './src/packs/say.ts';
import type { Pack } from './src/packs/types.ts';

const here = new URL('.', import.meta.url), at = (p: string) => new URL(p, here), pack = async (f: string) => (f === 'sample' ? (await import(at('src/sample.ts').href)).sample(0) : (await import(at(`src/packs/${f}.ts`).href)).default) as Pack;
const have = async (l: string, f: string): Promise<Record<string, string>> => { try { return (await import(at(`src/words/${l}-pack-${f}.ts`).href)).default; } catch (e) { if (/not found|Cannot find/i.test(String(e))) return {}; throw e; } };
const line = (s: string) => s.replace(/\t/g, '\\t').replace(/\n/g, '\\n'), back = (s: string) => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
const digits = (s: string) => (s.match(/\d+/g) ?? []).sort().join(' ');
const write = (l: string, f: string, w: Record<string, string>) => Deno.writeTextFileSync(at(`src/words/${l}-pack-${f}.ts`), `// Made by packwords.ts from a numbered list. An empty translation means: it stays as it is.\nexport default {\n${Object.entries(w).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n} as Record<string, string>;\n`);
const [what, a, b] = Deno.args;
if (what === 'list') { Deno.mkdirSync(at('words-work'), { recursive: true }); const all = texts(await pack(a)); Deno.writeTextFileSync(at(`words-work/${a}.txt`), all.map((s, i) => `${i + 1}\t${line(s)}`).join('\n') + '\n'); console.log(`${all.length} texts, ${all.join('').length} letters`); }
else if (what === 'missing') { const w = await have(a, b); console.log(JSON.stringify(Object.fromEntries(texts(await pack(b)).filter((x) => !(x in w)).map((x) => [x, ''])), null, 1)); }
else if (what === 'add') { const w = { ...(await have(a, b)), ...JSON.parse(Deno.readTextFileSync(Deno.args[3])) }, all = texts(await pack(b)), l = all.filter((x) => x in w); write(a, b, Object.fromEntries(l.map((x) => [x, w[x]]))); console.log(`${l.length} of ${all.length} said`); }
else if (what === 'make') {
  const all = texts(await pack(b)), said = new Map<number, string>(), wrong: string[] = [];
  for (const l of Deno.readTextFileSync(at(`words-work/${b}.${a}.txt`)).split(/\r?\n/)) { if (!l.trim()) continue; const m = /^(\d+)\t(.*)$/.exec(l); if (!m) { wrong.push(`not a numbered line: ${l.slice(0, 60)}`); continue; } said.set(Number(m[1]), m[2].trim()); }
  const w: Record<string, string> = {};
  all.forEach((s, i) => { const x = said.get(i + 1); if (x === undefined) { wrong.push(`${i + 1} missing: ${s.slice(0, 60)}`); return; } w[s] = x === '=' ? '' : back(x); if (x !== '=' && digits(s) !== digits(back(x)) && !s.startsWith('= ')) wrong.push(`${i + 1} other numbers: ${s.slice(0, 80)} -> ${x.slice(0, 80)}`); });
  write(a, b, w);
  const p = await pack(b);
  for (const q of 'questions' in p ? spaceInWords(p as any, w).questions as any[] : inWords(p, w).ideas.flatMap((i) => i.asks ?? [])) { if (!check(q.answer, q).right) wrong.push(`the app does not take its own answer "${q.answer}" to: ${q.ask}`); for (const s of q.slips ?? []) if (check(s.answer, q).right) wrong.push(`a wrong answer counts as right, "${s.answer}" to: ${q.ask}`); }
  console.log(`${Object.keys(w).length} of ${all.length} said${wrong.length ? `\n${wrong.join('\n')}` : ', nothing to look at'}`);
}
else for (const f of [...packFiles, 'sample']) { const all = texts(await pack(f)), n = await Promise.all(['ru', 'uz'].map(async (l) => { const w = await have(l, f); return `${l} ${all.filter((x) => !(x in w)).length} missing`; })); console.log(`${f}: ${all.length} texts, ${all.join('').length} letters. ${n.join(', ')}`); }
