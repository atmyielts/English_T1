// Every program in the JavaScript problems is run here for real, and must print exactly what the problem says it prints.
import { check, flat } from '../src/engine/check.ts';
import { seeded, type Problem } from '../src/engine/types.ts';
import { js } from '../src/kinds/js.ts';

const Run = Object.getPrototypeOf(async function () {}).constructor as new (...a: string[]) => (...a: unknown[]) => Promise<unknown>;
/** Runs a program and collects what it prints. Timers are waited for in the order they are due, without the waiting. */
async function run(code: string): Promise<string> {
  const out: string[] = [], timers: { ms: number; n: number; f: () => void }[] = [], say = (...x: unknown[]) => void out.push(x.map(String).join(' '));
  try { await new Run('console', 'setTimeout', `"use strict";\n${code}`)({ log: say }, (f: () => void, ms: number) => timers.push({ ms, n: timers.length, f })); } catch (e) { out.push(`Error ${(e as Error).message}`); }
  for (let i = 0; i < 5; i++) await null; await new Promise((ok) => queueMicrotask(() => ok(0)));
  for (const x of timers.sort((a, b) => a.ms - b.ms || a.n - b.n)) { x.f(); await null; }
  return out.join(', ');
}
const code = (q: Problem) => q.ask.split('```')[1].trim(), should = (q: Problem) => /It should print (.*?)(, but it doesn’t|\n)/.exec(q.ask)![1];
const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); };

for (const k of js) for (let level = 1; level <= k.levels; level++) Deno.test(`${k.id} ${level}: the answer is what the program really prints`, async () => {
  const seen = new Set<string>();
  for (let s = 0; s < 300; s++) {
    const q = k.make(seeded(s * 7919 + level), level), all = JSON.stringify(q), where = `${k.id} ${level} seed ${s}\n${q.ask}\n=> ${q.answer}`; seen.add(q.ask);
    ok(check(q.answer, q).right, `the answer fails its own check: ${where}`); ok(!/NaN|undefined|\+ -\d|[—·]/.test(all), `prints junk: ${where}`);
    if (!q.check) for (const l of code(q).split('\n')) ok(!check(l, q).right, `a line that is there already counts as the answer: ${l} ${where}`);
    ok(flat(q.work.at(-1)!).includes(flat(q.answer)), `the last line of the work lacks the answer: ${where}`); ok(q.work.length >= 3, `the work is too short: ${where}`);
    for (const x of q.slips ?? []) { const v = check(x.answer, q); ok(!v.right, `a mistake counts as right: ${x.answer} ${where}`); ok(v.slip, `a mistake isn’t recognised: ${x.answer} ${where}`); ok(x.says, `a mistake says nothing: ${x.answer} ${where}`); }
    if (k.id === 'js.fill') { for (const a of [q.answer, ...(q.accept ?? [])].filter((x) => !x.includes('console') && !/^(for|if|return|list\.|points|const)\b/.test(x))) { const got = await run(code(q).replace('_____', () => a)); ok(got === should(q), `${a} prints ${got}, not ${should(q)}: ${where}`); } for (const x of q.slips ?? []) ok(await run(code(q).replace('_____', () => x.answer)) !== should(q), `the mistake ${x.answer} works after all: ${where}`); }
    else if (k.id === 'js.fix') {
      const lines = code(q).split('\n'); ok(await run(lines.join('\n')) !== should(q), `there is no bug: ${where}`); if (q.check) continue;
      const tryAll = async (a: string) => { const line = /^for |^if /.test(a) && !a.endsWith('{') ? `${a} {` : a; for (let i = 0; i < lines.length; i++) if (lines[i].match(/[a-z]+/gi)?.some((w) => a.split(/\W+/).includes(w)) && await run(lines.map((l, j) => (j === i ? line : l)).join('\n')) === should(q)) return true; return false; };
      for (const a of [q.answer, ...(s < 40 ? q.accept ?? [] : [])]) ok(await tryAll(a), `${a} doesn’t repair it: ${where}`);
      for (const x of q.slips ?? []) ok(!await tryAll(x.answer), `the mistake ${x.answer} repairs it: ${where}`);
    } else ok(await run(code(q)) === q.answer, `it prints ${await run(code(q))}: ${where}`);
  }
  ok(seen.size >= 4, `only ${seen.size} different problems`);
});
Deno.test('the ids are different and every level has its line', () => { ok(new Set(js.map((k) => k.id)).size === js.length, 'an id comes twice'); for (const k of js) ok(k.steps.length === k.levels && k.field === 'programming' && k.id.startsWith('js.'), k.id); });
