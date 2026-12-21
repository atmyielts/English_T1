import { useEffect, useMemo, useRef, useState } from 'react';
import { kindList, kindOf, type KindLine } from '../kinds';
import { seeded, type Field, type Problem, type ProblemKind } from '../engine/types';
import { many, t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { Ask, langName, useWide, type Done } from './work-ask';

type Endless = {
  kind?: string; /** The seed of the next problem. */ seed: number; /** The level reached in each kind. */ at: Record<string, number>;
  /** Right on their own, and wrong, one after another: they move the level. */ run: number; miss: number; tried: number; right: number;
  /** How often each known mistake came up. */ slips: Record<string, number>;
};
export const makeEndless = (): Endless => ({ seed: 1 + Math.floor(Math.random() * 1e9), at: {}, run: 0, miss: 0, tried: 0, right: 0, slips: {} });
const fields = (): Record<Field, string> => ({ maths: t('Maths'), physics: t('Physics'), chemistry: t('Chemistry'), language: t('Languages'), programming: t('Programming'), data: t('Data'), music: t('Music'), other: t('More') });
/** Maths has a topic for almost every kind, so its topics stand together in a few areas. A topic that isn't here stays by itself. */
const AREA: Record<string, () => string> = {}; const area = (says: () => string, ...topics: string[]) => topics.forEach((x) => { AREA[x] = says; });
area(() => t('Numbers'), 'Fractions', 'Percentages', 'Ratio', 'Powers', 'Roots'); area(() => t('Algebra'), 'Equations', 'Inequalities', 'Expressions', 'Quadratics', 'Polynomials', 'Checking');
area(() => t('Functions'), 'Functions', 'Exponentials', 'Logarithms', 'Sequences'); area(() => t('Shapes and angles'), 'Coordinate geometry', 'Geometry', 'Trigonometry');
area(() => t('Chance and data'), 'Probability', 'Counting', 'Statistics'); area(() => t('Limits, derivatives, integrals'), 'Limits', 'Derivatives', 'Integrals');
const group = (k: KindLine) => (k.lang ? langName(k.lang) : k.field === 'maths' && AREA[k.topic] ? AREA[k.topic]() : t(k.topic));
/** Every language is a subject of its own beside maths and the others. */
const subject = (k: KindLine) => k.lang ?? k.field;

export function Choose({ now, onPick, onBack }: { now?: string; onPick: (id: string) => void; onBack?: () => void }) {
  const names = fields(), called = (x: string) => names[x as Field] ?? langName(x), all = [...new Set([...(Object.keys(names) as Field[]).flatMap((f) => kindList.filter((k) => k.field === f && !k.lang)), ...kindList].map(subject))], here = kindList.find((k) => k.id === now), [on, setOn] = useState(here ? subject(here) : all[0]), [find, setFind] = useState(''), words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const list = kindList.filter((k) => (words.length ? words.every((w) => `${t(k.name)} ${k.name} ${group(k)} ${t(k.topic)} ${k.topic} ${names[k.field]} ${called(subject(k))}`.toLowerCase().includes(w)) : subject(k) === on)), every = [...new Set(list.map(group))], loose = !words.length && every.length * 2 > list.length, topics = loose ? [called(on)] : every, [box, w] = useWide<HTMLDivElement>(), mine = here && list.includes(here) ? group(here) : topics[0], named = topics.length > 1 || words.length > 0;
  // Headings with one kind under each only get in the way, so then there are none.
  const kinds = (x: string) => <ul>{list.filter((k) => loose || group(k) === x).map((k) => <li key={k.id}><button aria-current={k.id === now || undefined} onClick={() => onPick(k.id)}>{t(k.name)}</button></li>)}</ul>;
  // On a phone the areas are closed but one, so that all of them are in sight.
  return <div className="w-choose" ref={box}>
    <label className="w-find"><Icon name="find" /><input type="search" value={find} aria-label={t('Find a kind of problem')} placeholder={t('Find: fractions, plural')} onChange={(e) => setFind(e.target.value)} /></label>
    {!words.length && <div className="w-tabs" role="group" aria-label={t('Subject')}>{all.map((x) => <button key={x} aria-pressed={x === on} onClick={() => setOn(x)}>{called(x)}</button>)}</div>}
    <div className="w-kinds" aria-live="polite">{topics.length ? w < 440 && topics.length > 2 && list.length > 12 && !words.length ? topics.map((x) => <details key={x} open={x === mine}><summary>{x}</summary>{kinds(x)}</details>) : topics.map((x) => <section key={x} aria-label={x}>{named && <h3>{x}</h3>}{kinds(x)}</section>) : <p className="soft">{t('Nothing by that name yet. Try a shorter word.')}</p>}</div>
    {onBack && <div className="tool-row"><button className="btn clear small" onClick={onBack}><Icon name="back" />{t('Back to the problem')}</button></div>}
  </div>;
}

export const EndlessView: ToolView = ({ data, set, proof }) => {
  const d = data as Endless, live = useRef(d); live.current = d;
  const [kind, setKind] = useState<ProblemKind | null>(null), [bad, setBad] = useState(false), [pick, setPick] = useState(!d.kind), [go, setGo] = useState(0), [moved, setMoved] = useState<'up' | 'down' | null>(null), [asked, setAsked] = useState(false), [now, setNow] = useState({ kind: d.kind, seed: d.seed, level: d.at[d.kind ?? ''] ?? 1 });
  useEffect(() => { if (!d.kind) return; let here = true; setBad(false); if (kind?.id !== d.kind) setKind(null); kindOf(d.kind).then((k) => here && setKind(k), () => here && setBad(true)); return () => { here = false; }; }, [d.kind, go]);
  const level = Math.min(now.level, kind?.levels ?? 1), problem = useMemo<Problem | null>(() => (kind && kind.id === now.kind ? kind.make(seeded(now.seed), level) : null), [kind, now, level]);
  /** The next seed whose question isn't the one just asked. */
  const after = (k: ProblemKind, lv: number, from: number, ask: string) => { let s = from; for (let i = 0; i < 30; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; if (k.make(seeded(s), lv).ask !== ask) break; } return s; };
  const choose = (id: string) => { const seed = 1 + Math.floor(Math.random() * 1e9); set({ ...d, kind: id, seed, run: 0, miss: 0 }); setNow({ kind: id, seed, level: d.at[id] ?? 1 }); setPick(false); setMoved(null); setAsked(true); };
  const to = (lv: number) => { const seed = 1 + Math.floor(Math.random() * 1e9); set({ ...d, seed, at: { ...d.at, [d.kind!]: lv }, run: 0, miss: 0 }); setNow({ kind: d.kind, seed, level: lv }); setMoved(null); };
  const done = (r: Done) => {
    if (!kind || !problem) return; const c = live.current, alone = r.right && !r.helped, run = alone ? c.run + 1 : r.right ? c.run : 0, miss = r.right ? 0 : c.miss + 1, up = run >= 3 && level < kind.levels, down = miss >= 2 && level > 1, lv = up ? level + 1 : down ? level - 1 : level;
    set({ ...c, seed: after(kind, lv, now.seed, problem.ask), at: { ...c.at, [kind.id]: lv }, run: up ? 0 : run, miss: down ? 0 : miss, tried: c.tried + 1, right: c.right + (r.right ? 1 : 0), slips: r.slip ? { ...c.slips, [r.slip.id]: (c.slips[r.slip.id] ?? 0) + 1 } : c.slips });
    setMoved(up ? 'up' : down ? 'down' : null); proof({ right: r.right, kind: 'use', said: r.said || undefined, cause: r.slip && { id: r.slip.id, says: r.slip.says }, helped: r.helped || undefined });
  };
  const next = () => { const c = live.current; setNow({ kind: c.kind, seed: c.seed, level: c.at[c.kind!] ?? 1 }); setAsked(true); };
  if (pick || !d.kind) return <div className="w"><Choose now={d.kind} onPick={choose} onBack={d.kind ? () => setPick(false) : undefined} /></div>;
  const about = kindList.find((k) => k.id === d.kind), step = kind?.steps[level - 1];
  return <div className="w w-endless">
    <header className="w-head"><div><h3>{t(kind?.name ?? about?.name ?? '')}</h3>{kind && kind.levels > 1 && <p className="soft" aria-live="polite">{moved && now.level === (d.at[d.kind] ?? 1) ? moved === 'up' ? t('Three right on your own, so this is harder. {step}', { step: t(step ?? '') }) : t('A little easier again. {step}', { step: t(step ?? '') }) : t(step ?? '')}</p>}</div><button className="btn pale small" onClick={() => setPick(true)}>{t('Change')}</button></header>
    {kind && kind.levels > 1 && <div className="w-levels" role="group" aria-label={t('Level')}>{Array.from({ length: kind.levels }, (_, i) => <button key={i} aria-pressed={level === i + 1} aria-label={t('Level {n}: {step}', { n: i + 1, step: t(kind.steps[i] ?? '') })} onClick={() => level !== i + 1 && to(i + 1)}>{i + 1}</button>)}</div>}
    {bad ? <div className="w-gone"><p>{t('This kind of problem couldn’t be opened. Check your connection, or choose another one.')}</p><div className="tool-row"><button className="btn small" onClick={() => setGo(go + 1)}>{t('Try again')}</button></div></div>
      : problem ? <Ask key={now.seed} problem={problem} onDone={done} focus={asked} next={{ says: t('Give me another'), go: next }} extra={(r) => (r.slip && (d.slips[r.slip.id] ?? 0) > 1 ? <p className="soft">{t('This mistake has come up {times} here.', { times: many(d.slips[r.slip.id], 'time', 'times') })}</p> : null)} />
        : <div className="w-wait" aria-busy="true" />}
    {d.tried > 0 && <p className="w-count soft">{d.run > 1 ? t('{n} right in a row', { n: d.run }) : t('{right} of {all} right so far', { right: d.right, all: d.tried })}</p>}
  </div>;
};
