// Ways of learning. A way is more than a set of pages: it has stages in an order, it knows from what a person has shown
// which stage they are in, and it says what to do today. Everything it makes can be changed.
import { parts } from '../find.ts';
import { DAY, known, mistakes, type Attempt, type Idea, type Kind, type Level, type Question } from '../learn.ts';
import { t, tAll } from '../say.ts';
import type { Block, Page, Source } from '../store';

/** What ends a stage. Always something shown, or a page somebody marked done themselves. */
export type Until = { by: 'pages' } | { by: 'ideas'; n: number } | { by: 'level'; level: Level; share: number } | { by: 'days'; n: number } | { by: 'tries'; kind: Kind; n: number } | { by: 'clean' } | { by: 'runs'; n: number; score: number } | { by: 'placed' };
export type Move = 'practise' | 'close' | 'mixed' | 'mistakes' | 'rehearse' | 'explain' | 'first' | 'page';
export type Stage = { name: string; do: string; until: Until; /** What to do on an ordinary day in this stage. */ day: { do: string; to?: Move }[] };
export type Piece = string | { tool: string; data?: Record<string, any> } | { todo: string };
export type Leaf = { stage: number; title: string; put?: Piece[] } | { stage: number; chapters: true; or?: string[] };
export type Group = 'Any subject' | 'Languages' | 'Maths and science' | 'Reading and people' | 'Making and doing';
export type Way = { id: string; name: string; group: Group; what: string; when: string; stages: Stage[]; leaves: Leaf[]; /** Not offered in the list: it comes with a ready subject. */ hidden?: boolean };

const mk = () => crypto.randomUUID().slice(0, 8);
const text = (s: string): Block => ({ id: mk(), type: 'text', text: s });
/** One page for every part of what somebody brought, each still knowing where it came from. */
export const chapters = (sources: Source[], stage?: number): Page[] => sources.flatMap((s) => (s.text ? parts(s.text).map((p, part, all) => ({ id: mk(), title: all.length === 1 ? s.title : p.title, blocks: [text('')], read: { source: s.id, part }, ...(stage === undefined ? {} : { stage }) })) : [])).slice(0, 40);
export function pagesOf(way: Way, sources: Source[], make: (tool: string) => Record<string, any> | undefined): Page[] {
  return way.leaves.flatMap((l): Page[] => {
    if ('chapters' in l) { const c = chapters(sources, l.stage); return c.length ? c : (l.or ?? []).map((title) => ({ id: mk(), title: t(title), stage: l.stage, blocks: [text('')] })); }
    const blocks = (l.put ?? []).flatMap((p): Block[] => {
      if (typeof p === 'string') return [{ ...text(t(p)), asks: true } as Block];
      if ('todo' in p) return [{ id: mk(), type: 'todo', text: p.todo && t(p.todo) }];
      const base = make(p.tool); return base ? [{ id: mk(), type: 'tool', tool: p.tool, data: { ...base, ...tAll(p.data) } }] : [];
    });
    return [{ id: mk(), title: t(l.title), stage: l.stage, blocks: [...blocks, text('')] }];
  });
}

type Course = { ideas: Idea[]; questions: Question[]; attempts: Attempt[]; pages: Page[]; runs?: { right: number; of: number }[]; placed?: number; past?: number };
export type Where = { at: number; done: boolean[]; now: number; of: number; says: string };
const order: Level[] = ['met', 'recalled', 'used', 'explained'];
/** The days somebody practised in a way no question can ask about: a try in a log, a session gone through. */
const practised = (pages: Page[]) => pages.flatMap((p) => p.blocks.flatMap((b) => (b.type !== 'tool' ? [] : b.tool === 'log' ? (b.data.rows ?? []).map((r: { at: number }) => r.at) : b.tool === 'routine' ? b.data.on ?? [] : []))) as number[];
function reached(u: Until, stage: number, s: Course, now: number): [number, number, string] {
  if (u.by === 'pages') { const p = s.pages.filter((x) => x.stage === stage); return [p.filter((x) => x.done).length, Math.max(1, p.length), t('pages done')]; }
  if (u.by === 'ideas') return [Math.min(u.n, s.ideas.length), u.n, t('ideas kept')];
  if (u.by === 'level') { const need = Math.max(3, Math.ceil(s.ideas.length * u.share)), have = s.ideas.filter((i) => i.likely || order.indexOf(known(i.id, s.attempts, now).level) >= order.indexOf(u.level)).length; return [Math.min(have, need), need, u.level === 'recalled' ? t('ideas recalled') : u.level === 'used' ? t('ideas used') : t('ideas explained')]; }
  if (u.by === 'days') { const d = new Set([...s.attempts.map((a) => a.at), ...practised(s.pages)].map((at) => Math.floor(at / DAY))).size; return [Math.min(d, u.n), u.n, t('different days')]; }
  if (u.by === 'tries') { const n = s.attempts.filter((a) => a.kind === u.kind && a.right && !a.helped).length; return [Math.min(n, u.n), u.n, u.kind === 'recall' ? t('answers from memory') : u.kind === 'use' ? t('problems solved alone') : t('full explanations')]; }
  if (u.by === 'placed') return [s.placed ? 1 : 0, 1, t('first check done')];
  if (u.by === 'runs') { const good = (s.runs ?? []).filter((r) => r.of && r.right / r.of >= u.score).length; return [Math.min(good, u.n), u.n, t('rehearsals at {score}% or more', { score: Math.round(u.score * 100) })]; }
  const m = mistakes(s.attempts, s.ideas), left = m.filter((x) => !x.fixed).length; return [m.length - left, Math.max(1, m.length), t('mistakes closed')];
}
/** The stage somebody is in: the first one that isn't finished yet. */
export function where(way: Way, s: Course, now: number): Where {
  const all = way.stages.map((g, i) => reached(g.until, i, s, now)), done = all.map(([a, b], i) => a >= b || i < (s.past ?? 0)), at = done.indexOf(false), k = at < 0 ? way.stages.length - 1 : at;
  return { at: at < 0 ? way.stages.length : at, done, now: all[k][0], of: all[k][1], says: all[k][2] };
}
