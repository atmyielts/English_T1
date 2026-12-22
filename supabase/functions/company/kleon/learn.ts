// How far someone got in a lesson, and whether they may finish it. The page reports what the
// person did; the questions are checked again here against the lesson itself.
import { CompanyError } from '../types.ts';
import { int } from '../util.ts';
import { type Block, blockId, type Check, type Words } from './model.ts';

export interface Learnt {
  /** The page of the lesson they are on. */
  page: number;
  seconds: number;
  /** Every option tried, by question. The last one is where they ended. */
  given: Record<string, string[]>;
  /** Share of each film played, 0 to 100, where the player tells. */
  watched: Record<string, number>;
  /** Films the person says they watched, where the player does not tell. */
  said: string[];
  wrote: Record<string, string>;
}
export interface LearntReport {
  seconds: number; checks: number; first: number;
  hard: { stem: Words; tries: number }[];
  videos: { title: Words; percent: number | null; said: boolean }[];
  wrote: { stem: Words; text: string }[];
}
export const ENOUGH = 90;
export const stopKey = (block: string, stop: string) => `${block}.${stop}`;

const questionsOf = (blocks: Block[]): [string, Check][] => blocks.flatMap((block, index): [string, Check][] => {
  const id = blockId(block, index);
  return block.type === 'check' ? [[id, block]] : block.type === 'video' ? (block.stops ?? []).map((stop): [string, Check] => [stopKey(id, stop.id), stop]) : block.type === 'talk' ? block.turns.map((turn): [string, Check] => [stopKey(id, turn.id), turn]) : [];
});
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Keeps only what belongs to this lesson. Time and watching never go back. */
export function cleanLearnt(blocks: Block[], value: unknown, before?: Partial<Learnt> | null): Learnt {
  const input = record(value), given = record(input.given), watched = record(input.watched), wrote = record(input.wrote), said = Array.isArray(input.said) ? input.said : [];
  const out: Learnt = { page: int(Number.isInteger(input.page) ? input.page : before?.page ?? 0, 'page', { max: 80 })!, seconds: Math.max(before?.seconds ?? 0, Math.min(86_400, Math.round(Number(input.seconds) || 0))), given: { ...before?.given }, watched: { ...before?.watched }, said: [...before?.said ?? []], wrote: { ...before?.wrote } };
  for (const [id, check] of questionsOf(blocks)) {
    const tries = given[id];
    if (Array.isArray(tries)) out.given[id] = tries.filter((one): one is string => check.options.some((option) => option.id === one)).slice(-8);
  }
  blocks.forEach((block, index) => {
    const id = blockId(block, index);
    if (block.type === 'video') {
      const percent = Number(watched[id]);
      if (Number.isFinite(percent)) out.watched[id] = Math.max(out.watched[id] ?? 0, Math.min(100, Math.max(0, Math.round(percent))));
      if (said.includes(id) && !out.said.includes(id)) out.said.push(id);
    } else if (block.type === 'ask' && typeof wrote[id] === 'string') out.wrote[id] = (wrote[id] as string).slice(0, 3000);
  });
  return out;
}

/** What is still open before the lesson counts as done, by the ids of its pieces. */
export function openParts(blocks: Block[], learnt: Learnt): string[] {
  return [
    ...questionsOf(blocks).filter(([id, check]) => learnt.given[id]?.at(-1) !== check.correct).map(([id]) => id),
    ...blocks.flatMap((block, index) => {
      const id = blockId(block, index);
      if (block.type === 'video' && block.must && (learnt.watched[id] ?? 0) < ENOUGH && !learnt.said.includes(id)) return [id];
      return block.type === 'ask' && block.required && (learnt.wrote[id] ?? '').trim().length < 2 ? [id] : [];
    }),
  ];
}
export function finishLesson(blocks: Block[], learnt: Learnt): void {
  const open = openParts(blocks, learnt);
  if (open.length) throw new CompanyError('lesson_open', 'Something in this lesson is not finished yet.', 409, { open });
}

/** What the company sees. Kept with the result, so a later edit of the lesson changes nothing. */
export function reportOf(blocks: Block[], learnt: Learnt): LearntReport {
  const checks = questionsOf(blocks);
  return {
    seconds: learnt.seconds, checks: checks.length, first: checks.filter(([id, check]) => learnt.given[id]?.[0] === check.correct).length,
    hard: checks.filter(([id]) => (learnt.given[id]?.length ?? 0) > 1).map(([id, check]) => ({ stem: check.stem, tries: learnt.given[id].length })),
    videos: blocks.flatMap((block, index) => block.type === 'video' ? [{ title: block.text, percent: learnt.watched[blockId(block, index)] ?? null, said: learnt.said.includes(blockId(block, index)) }] : []),
    wrote: blocks.flatMap((block, index) => block.type === 'ask' && learnt.wrote[blockId(block, index)]?.trim() ? [{ stem: block.stem, text: learnt.wrote[blockId(block, index)].trim() }] : []),
  };
}
