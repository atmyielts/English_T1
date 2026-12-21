// The promises every kind makes (BUILD.md): the same seed gives the same problem, right answers pass, known mistakes don't, and nothing is badly written.
import { check } from '../src/engine/check.ts';
import { seeded, type Problem, type ProblemKind } from '../src/engine/types.ts';
export const fail = (m: string): never => { throw new Error(m); };
export const show = (k: ProblemKind, l: number, seed: number, q: Problem) => `${k.id} level ${l} seed ${seed}\n  ${q.ask}\n  = ${q.answer}\n  ${q.work.join('\n  ')}`;
const UGLY = /-\d|\bNaN\b|undefined|Infinity|\[object|\{\w+\}|[+−] −|− \+|\+ \+|--|\d{8,}\.|\.\d{7,}|(^|[^\d.,])1[a-z]\b(?!\))|· 0\b.*=.*\?|  = |\(\)/;
export function promises(kinds: ProblemKind[], seeds: number) {
  if (new Set(kinds.map((k) => k.id)).size !== kinds.length) fail('Two kinds share an id');
  for (const k of kinds) {
    if (k.levels !== k.steps.length || k.levels < 2 || k.levels > 4) fail(`${k.id} has ${k.levels} levels`);
    for (let l = 1; l <= k.levels; l++) {
      const asked = new Set<string>(); let slips = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const q = k.make(seeded(seed * 7919), l), at = () => show(k, l, seed, q); asked.add(q.ask); slips += q.slips?.length ?? 0;
        if (JSON.stringify(q) !== JSON.stringify(k.make(seeded(seed * 7919), l))) fail(`Not the same twice: ${at()}`);
        for (const a of [q.answer, ...(q.accept ?? [])]) if (!check(a, q).right) fail(`"${a}" is not accepted: ${at()}`);
        for (const s of q.slips ?? []) { const v = check(s.answer, q); if (v.right) fail(`Slip ${s.id} "${s.answer}" passes as right: ${at()}`); if (v.slip?.id !== s.id) fail(`Slip ${s.id} "${s.answer}" is taken for ${v.slip?.id}: ${at()}`); }
        for (const text of [q.ask, q.answer, ...q.work, ...(q.slips ?? []).map((s) => s.says)]) if (UGLY.test(text)) fail(`Badly written "${text}": ${at()}`);
        if (q.work.length < 2 || !q.work.at(-1)!.replace(/\s/g, '').includes(q.answer.replace(/\s/g, ''))) fail(`The last line is not the answer: ${at()}`);
      }
      if (asked.size < Math.min(seeds, 300) / 25) fail(`${k.id} level ${l} has only ${asked.size} different problems`); if (slips / seeds < 1) fail(`${k.id} level ${l} knows too few mistakes (${(slips / seeds).toFixed(2)})`);
    }
  }
}
