import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Chapter, Draft, JobName, Output, Way } from '../../../../packages/noeos-ai/src/jobs';
import { signInUrl, useAccount } from '../account';
import { ask, connect, leftToday, NoAnswer, setAi, troubleSays, useAi, type Trouble } from '../ai';
import { find, type Line } from '../find';
import { attempt, change, id, type Page, type Space } from '../store';
import type { Idea } from '../learn';
import { Grow, Icon } from '../parts';
import { many, t } from '../say';
import { insert, keepIdea } from './blocks';
import './ai.css';

type Asked<J extends JobName> = { run: (input: unknown) => Promise<Output<J> | undefined>; again: () => void; clear: () => void; busy: boolean; got?: Output<J>; bad?: Trouble };
/** One question to AI at a time, with what to say while it works and when it can't. */
export function useAsk<J extends JobName>(job: J, on?: (o: Output<J>) => void): Asked<J> {
  const [s, set] = useState<{ busy?: boolean; got?: Output<J>; bad?: Trouble }>({}), last = useRef<unknown>(undefined), stop = useRef<AbortController>(undefined), heard = useRef(on); heard.current = on;
  useEffect(() => () => stop.current?.abort(), []);
  const run = async (input: unknown) => {
    stop.current?.abort(); const me = stop.current = new AbortController(); last.current = input; set({ busy: true });
    try { const got = await ask(job, input, me.signal); if (me.signal.aborted) return undefined; set({ got }); heard.current?.(got); return got; }
    catch (e) { if (!me.signal.aborted) set({ bad: e instanceof NoAnswer ? e.code : 'failed' }); return undefined; }
  };
  return { run, again: () => void run(last.current), clear: () => { stop.current?.abort(); set({}); }, busy: !!s.busy, got: s.got, bad: s.bad };
}
/** What stands where the answer will be: the wait, the one question before the very first time, or why there is none. */
export function AiState({ h, wait }: { h: Asked<JobName> | Pick<Asked<JobName>, 'busy' | 'bad' | 'again' | 'clear'>; wait?: string }) {
  const [long, setLong] = useState(false), { user } = useAccount();
  useEffect(() => { setLong(false); if (!h.busy) return; const i = setTimeout(() => setLong(true), 9000); return () => clearTimeout(i); }, [h.busy]);
  if (h.busy) return <div className="ai-wait" role="status"><i /><i /><i /><p className="soft">{long ? t('Still working. It can take up to a minute.') : wait ?? t('Working on it')}</p></div>;
  if (h.bad === 'agree') return <div className="ai-first"><h4>{t('Before the first time')}</h4><p>{t('What you ask, and the text it is about, goes to an AI service through OpenRouter. That service may keep it. Your name and email are never sent. Leave out anything private.')}</p><p>{t('AI can be wrong. Noeos shows where an answer comes from whenever there is a source, and nothing AI writes is kept unless you keep it.')}</p><div className="ai-do"><button className="btn small" onClick={() => { setAi({ yes: true }); h.again(); }}>{t('Agree and go on')}</button><button className="btn clear small" onClick={h.clear}>{t('Not now')}</button></div></div>;
  if (h.bad) return <div className="ai-first" role="alert"><p>{troubleSays(h.bad)}</p><div className="ai-do">{h.bad === 'sign_in' && !user && <a className="btn small" href={signInUrl()}>{t('Sign in with Schood')}</a>}{['sign_in', 'day', 'busy', 'key'].includes(h.bad) && <button className="btn pale small" onClick={() => void connect()}>{t('Connect my own')}</button>}{['slow', 'busy', 'failed', 'offline'].includes(h.bad) && <button className="btn pale small" onClick={h.again}>{t('Try again')}</button>}<button className="btn clear small" onClick={h.clear}>{t('Close')}</button></div></div>;
  return null;
}
export const Left = () => { const { key } = useAi(), n = leftToday(); return key || n === undefined ? null : <span className="soft">{t('{n} left today', { n })}</span>; };
/** Everything AI writes stands on its own ground, so nobody takes it for their own words or for the book. */
export const FromAi = ({ children, onClose, className = '' }: { children: ReactNode; onClose?: () => void; className?: string }) => <div className={`ai-says ${className}`} aria-live="polite"><header><span>{t('Written by AI')}</span><Left />{onClose && <button className="round" aria-label={t('Close')} onClick={onClose}><Icon name="close" /></button>}</header>{children}</div>;

/** An answer put together from the lines that were found, each sentence with the place it came from. */
export function FromLines({ s, page, q, onSource }: { s: Space; page: Page; q: string; onSource: (l: Line) => void }) {
  const h = useAsk('answer'), [from, setFrom] = useState<Line[]>([]), { off } = useAi();
  useEffect(() => { h.clear(); }, [q]);
  if (off) return null;
  const go = () => { const l = find(q, s.sources, 8); setFrom(l); void h.run({ question: q, passages: l.map((x) => ({ title: x.title, text: [x.before, x.text, x.after].filter(Boolean).join(' ') })) }); };
  const text = (h.got?.parts.map((p) => p.text).join(' ') || (from.length ? '' : h.got?.beyond)) ?? '';
  return <div className="ai-in">{!h.busy && !h.got && !h.bad && <button className="btn pale small" onClick={go}>{find(q, s.sources, 1).length ? t('Put it together for me') : t('Ask AI')}</button>}<AiState h={h} wait={t('Reading the lines')} />
    {h.got && <FromAi onClose={h.clear}>{h.got.parts.length ? <p>{h.got.parts.map((p, i) => <span key={i}>{p.text} {p.from.map((n) => <button key={n} className="ai-from" aria-label={t('Where it says so: {book}', { book: from[n - 1]?.title ?? '' })} onClick={() => from[n - 1] && onSource(from[n - 1])}>{n}</button>)} </span>)}</p> : !!from.length && <p>{t('Your books don’t answer this.')}</p>}
      {h.got.beyond && (from.length ? <p className="ai-beyond"><b>{t('Not from your books')}</b>{h.got.beyond}</p> : <p>{h.got.beyond}</p>)}{text && <div className="ai-do"><button className="btn clear small" onClick={() => { insert(s.id, page.id, undefined, { id: id(), type: 'text', text }); h.clear(); }}>{t('Put on my page')}</button></div>}</FromAi>}</div>;
}

const ways: [Way, () => string][] = [['simple', () => t('In simpler words')], ['example', () => t('With an example')], ['known', () => t('Through something I know')], ['why', () => t('Why it is so')], ['use', () => t('Where I would need it')], ['differs', () => t('How it differs from the other')]];
/** For one idea: said another way, then a question back, because reading an explanation is not yet understanding it. */
export function IdeaHelp({ s, idea, knows }: { s: Space; idea: Idea; knows: string[] }) {
  const h = useAsk('explain'), ear = useAsk('listen'), [open, setOpen] = useState(false), [said, setSaid] = useState(''), { off } = useAi(), other = s.ideas.find((i) => i.id === idea.mixed), points = idea.points?.length ? idea.points : [idea.text];
  if (off || !idea.text.trim()) return null;
  const run = (way: Way) => { setSaid(''); ear.clear(); void h.run({ idea: { name: idea.name, text: idea.text }, way, knows, other: other && { name: other.name, text: other.text } }); };
  return <div className="ai-in"><button className="btn clear small" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="idea" />{t('Explain it another way')}</button>
    {open && !h.busy && !h.got && !h.bad && <ul className="ai-ways">{ways.filter(([w]) => (w !== 'differs' || other) && (w !== 'known' || knows.length)).map(([w, name]) => <li key={w}><button className="btn pale small" onClick={() => run(w)}>{name()}</button></li>)}</ul>}
    <AiState h={h} />
    {h.got && <FromAi onClose={() => { h.clear(); ear.clear(); }}><p>{h.got.text}</p>{h.got.check && <><h4>{h.got.check}</h4><div className="ai-write"><Grow value={said} onText={setSaid} aria-label={t('Your answer')} placeholder={t('In your own words')} /></div>{!ear.got && !ear.busy && <div className="ai-do"><button className="btn small" disabled={said.trim().length < 3} onClick={() => void ear.run({ idea: { name: idea.name, text: `${idea.text} ${h.got!.text}` }, points, said: `${h.got!.check}\n${said}` })}>{t('Listen to me')}</button></div>}<AiState h={ear} wait={t('Listening to what you wrote')} />{ear.got && <Heard points={points} said={ear.got} />}</>}
      {h.got.text && <div className="ai-do"><button className="btn clear small" onClick={() => { change(s.id, (x) => ({ pages: x.pages.map((p) => (p.id === idea.page ? { ...p, blocks: p.blocks.flatMap((b) => (b.type === 'idea' && b.idea === idea.id ? [b, { id: id(), type: 'text' as const, text: h.got!.text }] : [b])) } : p)) })); h.clear(); }}>{t('Keep it on the page')}</button></div>}</FromAi>}</div>;
}
/** What was in an explanation, what was not, and what was wrong, always beside the person's own words. */
export function Heard({ points, said }: { points: string[]; said: Output<'listen'> }) {
  const name = { yes: t('Said'), partly: t('Partly'), no: t('Missing') };
  return <div className="ai-heard"><ul>{points.map((p, i) => { const x = said.points[i] ?? { got: 'no', quote: '' }; return <li key={i} className={x.got}><b>{name[x.got]}</b><span>{p}{x.quote && <q>{x.quote}</q>}</span></li>; })}</ul>{said.wrong.map((w) => <p key={w.quote} className="ai-wrong"><q>{w.quote}</q>{w.why}</p>)}{said.ask && <h4>{said.ask}</h4>}</div>;
}

/** Ideas to tick: nothing is kept that a person has not looked at. */
export function Ticks({ chapters, off, onOff }: { chapters: Chapter[]; off: string[]; onOff: (l: string[]) => void }) {
  return <div className="ai-ticks">{chapters.map((c) => <fieldset key={c.title}><legend>{c.title}</legend>{c.ideas.map((i) => <label key={i.name}><input type="checkbox" checked={!off.includes(i.name)} onChange={() => onOff(off.includes(i.name) ? off.filter((x) => x !== i.name) : [...off, i.name])} /><span><strong>{i.name}</strong>{i.text}{i.quote && <q>{i.quote}</q>}{!!i.needs.length && <em>{t('Stands on: {ideas}', { ideas: i.needs.join(', ') })}</em>}</span></label>)}</fieldset>)}</div>;
}
/** The ticked ideas as pages and ideas, each still standing on the ones it needs. `have` are ideas already there. */
export function lay(chapters: Chapter[], off: string[], have: Idea[] = [], page?: string): { pages: Page[]; ideas: Idea[] } {
  const by = new Map(have.map((i) => [i.name.toLowerCase(), i.id])), ideas: Idea[] = [], pages: Page[] = [];
  for (const c of chapters) {
    const on = c.ideas.filter((i) => !off.includes(i.name)); if (!on.length) continue; const pid = page ?? id(), blocks: Page['blocks'] = [];
    for (const i of on) { const iid = id(); by.set(i.name.toLowerCase(), iid); const needs = i.needs.map((n) => by.get(n.toLowerCase())).filter((n): n is string => !!n && n !== iid); ideas.push({ id: iid, name: i.name, text: i.text, page: pid, ...(needs.length ? { needs } : {}), ...(i.points.length ? { points: i.points } : {}) }); blocks.push({ id: id(), type: 'idea', idea: iid }, { id: id(), type: 'text', text: '' }); }
    pages.push({ id: pid, title: c.title, blocks });
  }
  return { pages, ideas };
}
/** Finds the ideas of a chapter and puts the ticked ones on its page. */
export function FindIdeas({ s, page, text }: { s: Space; page: Page; text: string }) {
  const h = useAsk('course'), [no, setNo] = useState<string[]>([]), { off } = useAi(); if (off || text.trim().length < 200) return null;
  const n = h.got ? h.got.chapters.flatMap((c) => c.ideas).filter((i) => !no.includes(i.name)).length : 0;
  const keep = () => { const made = lay(h.got!.chapters, no, s.ideas, page.id); change(s.id, (x) => ({ ideas: [...x.ideas, ...made.ideas] })); insert(s.id, page.id, undefined, ...made.pages.flatMap((p) => p.blocks).filter((b) => b.type === 'idea')); h.clear(); };
  return <div className="ai-in">{!h.busy && !h.got && !h.bad && <button className="btn pale small" onClick={() => { setNo([]); void h.run({ goal: s.title || page.title, text: text.slice(0, 14000), have: s.ideas.map((i) => i.name), n: 10 }); }}><Icon name="idea" />{t('Find the ideas in it')}</button>}<AiState h={h} wait={t('Reading the chapter')} />
    {h.got && <FromAi onClose={h.clear}><p>{t('Every idea below stands in the text. Untick what you don’t need.')}</p><Ticks chapters={h.got.chapters} off={no} onOff={setNo} /><div className="ai-do"><button className="btn small" disabled={!n} onClick={keep}>{t('Keep {ideas}', { ideas: many(n, 'idea', 'ideas') })}</button></div></FromAi>}</div>;
}

/** An idea with what is written under it on its page, up to the next one. */
export const around = (s: Space, idea: Idea): string => { const out = [idea.name, idea.text]; for (const p of s.pages) { let here = false; for (const b of p.blocks) { if (b.type === 'idea') here = b.idea === idea.id; else if (here && (b.type === 'text' || b.type === 'quote') && b.text) out.push(b.text); } } return out.join('\n'); };

/** A first map of a goal, before the space even exists. */
export function FirstDraft({ goal, chapters, off: no, onDraft }: { goal: string; chapters: Chapter[]; off: string[]; onDraft: (c: Chapter[], off: string[]) => void }) {
  const h = useAsk('course', (o) => onDraft(o.chapters, [])), { off } = useAi(); if (off) return null;
  return <section className="ai-in first-draft">{!chapters.length && !h.busy && !h.bad && <button className="btn pale" disabled={goal.trim().length < 3} onClick={() => void h.run({ goal, n: 18 })}><Icon name="idea" />{t('Draft the ideas for me')}</button>}<AiState h={h} wait={t('Laying it out from the ground up')} />
    {!!chapters.length && <FromAi onClose={() => { onDraft([], []); h.clear(); }}><p>{t('A first draft, from AI and not from your books. Check it against something you trust, and untick what you don’t need.')}</p><Ticks chapters={chapters} off={no} onOff={(l) => onDraft(chapters, l)} /></FromAi>}</section>;
}

/** Drafted questions, one at a time to keep or drop. */
export function Questions({ s, about, text }: { s: Space; about: { idea?: Idea; page?: Page }; text: string }) {
  const [kept, setKept] = useState<string[]>([]), h = useAsk('questions', () => setKept([])), home = about.idea ?? s.ideas.find((i) => i.page === about.page?.id);
  const keep = (d: Draft) => { let to = home?.id; if (!to && about.page) to = keepIdea(s.id, about.page.id, about.page.title || t('This page'), d.answer); if (!to) return; change(s.id, (x) => ({ questions: [...x.questions, { id: id(), idea: to!, kind: d.kind, ask: d.ask, answer: d.answer }] })); setKept([...kept, d.ask]); };
  const kinds = { recall: t('From memory'), use: t('Something new to solve'), explain: t('Explain it') };
  return <div className="ai-in">{!h.busy && !h.got && !h.bad && <button className="btn pale small" disabled={text.trim().length < 20} onClick={() => void h.run({ text: text.slice(0, 9000), about: about.idea?.name ?? about.page?.title ?? '', have: s.questions.filter((q) => !about.idea || q.idea === about.idea.id).slice(-20).map((q) => q.ask), n: 5 })}><Icon name="ask" />{t('Suggest questions')}</button>}<AiState h={h} wait={t('Thinking of questions')} />
    {h.got && <FromAi onClose={h.clear}>{h.got.questions.length ? <ul className="ai-questions">{h.got.questions.map((d) => <li key={d.ask}><span className="soft">{kinds[d.kind]}</span><strong>{d.ask}</strong><details><summary>{t('The answer')}</summary><p>{d.answer}</p>{d.quote && <q>{d.quote}</q>}</details><button className="btn pale small" disabled={kept.includes(d.ask)} onClick={() => keep(d)}>{kept.includes(d.ask) ? t('Kept') : t('Keep')}</button></li>)}</ul> : <p>{t('Nothing good came of this text. Try a longer piece.')}</p>}</FromAi>}</div>;
}
/** Writes a weak spot into the mistakes, so that it comes back like any other. */
export const slipped = (sid: string, idea: string, says: string) => attempt(sid, { idea, kind: 'explain', right: false, cause: { id: `said:${says.toLowerCase().slice(0, 60)}`, says }, ask: says });
