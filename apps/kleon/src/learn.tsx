// A lesson, page by page: films with questions inside them, cards, checks, files and written
// tasks. Applicants, newcomers and the library's preview all use this one player. What counts
// as finished is decided by the server's own rules (kleon/learn.ts), used here as well.
import './content.css';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { blockId } from '../../../supabase/functions/company/kleon/model.ts';
import { ENOUGH, type Learnt, openParts, stopKey } from '../../../supabase/functions/company/kleon/learn.ts';
import { useSpeak } from './i18n/index.ts';
import { clockOf, FileView, Film, pictureOf } from './media.tsx';
import { Link } from './router.tsx';
import type { Block, Check as CheckOf, Stop, Turn, Words } from './types.ts';
import { Button, cx, Dialog, Rich, Tag, Tick, toTop } from './ui.tsx';

export const FRESH: Learnt = { page: 0, seconds: 0, given: {}, watched: {}, said: [], wrote: {} };
interface Page { title: Words | null; parts: { block: Block; id: string }[] }
/** A chapter starts a page. Without chapters the lesson is one page. */
export function pagesOf(blocks: Block[]): Page[] {
  const pages: Page[] = [];
  blocks.forEach((block, index) => {
    if (block.type === 'chapter') pages.push({ title: block.text, parts: [] });
    else { if (!pages.length) pages.push({ title: null, parts: [] }); pages.at(-1)!.parts.push({ block, id: blockId(block, index) }); }
  });
  return pages.length ? pages : [{ title: null, parts: [] }];
}

type Change = (next: (before: Learnt) => Learnt) => void;

/** One question, answered until it is right. Every try is kept, so a lesson shows what was hard. */
export function Check({ check, id, learnt, change, solved, small }: { check: CheckOf; id: string; learnt: Learnt; change: Change; solved?: () => void; small?: boolean }) {
  const { t, say } = useSpeak(), title = useId(), tries = learnt.given[id] ?? [], given = tries.at(-1), right = given === check.correct;
  const choose = (option: string) => {
    if (right) return;
    change((before) => ({ ...before, given: { ...before.given, [id]: [...before.given[id] ?? [], option].slice(-8) } }));
    if (option === check.correct) solved?.();
  };
  return <div id={`part-${id}`} className={cx('lesson-check', small && 'small')} role="group" aria-labelledby={title}>
    <p className="lesson-kicker">{t('lesson.check')}</p><p id={title} className="lesson-ask">{say(check.stem)}</p>
    <div className="lesson-options">{check.options.map((option) => { const was = tries.includes(option.id), mark = option.id === given && right ? 'right' : was ? 'wrong' : ''; return <button key={option.id} type="button" aria-pressed={given === option.id} disabled={right && option.id !== given || was && !right} className={cx('q-option', mark)} onClick={() => choose(option.id)}><span>{say(option.text)}</span>{mark && <b aria-hidden="true">{mark === 'right' ? '✓' : '✗'}</b>}</button>; })}</div>
    <p aria-live="polite" className="lesson-answer">{given && <><strong>{t(right ? 'lesson.right' : 'lesson.wrong')}</strong> {right && say(check.explain)}</>}</p>
  </div>;
}

function FilmPart({ block, id, learnt, change, beside }: { block: Extract<Block, { type: 'video' }>; id: string; learnt: Learnt; change: Change; beside?: boolean }) {
  const { t, say } = useSpeak(), stops = block.stops ?? [], [tells, setTells] = useState<boolean | null>(null), [asking, setAsking] = useState<Stop | null>(null), box = useRef<HTMLDivElement>(null), before = useRef(learnt.watched[id] ?? 0);
  const latest = useRef(learnt); latest.current = learnt;
  const solved = (stop: Stop, from = learnt) => from.given[stopKey(id, stop.id)]?.at(-1) === stop.correct, percent = learnt.watched[id] ?? 0, title = say(block.text), words = say(block.script);
  const at = useCallback((second: number) => {
    const next = stops.find((stop) => second >= stop.at && second < stop.at + 6 && !solved(stop, latest.current));
    if (next) setAsking((now) => now ?? next);
  }, [block]);
  useEffect(() => { if (asking) { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); box.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, [asking]);
  const watched = useCallback((value: number) => change((was) => ({ ...was, watched: { ...was.watched, [id]: Math.max(was.watched[id] ?? 0, value) } })), [change, id]);
  const enough = percent >= ENOUGH || learnt.said.includes(id);
  return <div id={`part-${id}`} className="lesson-film">
    {title && <h3>{title}</h3>}
    <Film url={block.url} title={title || t('media.film')} before={before.current} watched={watched} at={stops.length ? at : undefined} hold={Boolean(asking)} tells={setTells}/>
    {tells && <div className="lesson-watched"><progress max={100} value={percent} aria-label={t('lesson.watched', { percent })}/><span>{t('lesson.watched', { percent })}</span>{block.must && (percent >= ENOUGH ? <Tag tone="good">{t('lesson.watched.enough')}</Tag> : <span className="hush">{t('lesson.must')}</span>)}</div>}
    {asking && <div ref={box} className="lesson-stop"><Check small check={asking} id={stopKey(id, asking.id)} learnt={learnt} change={change}/>{solved(asking) && <Button tone="main" onClick={() => setAsking(null)}>{t('lesson.go_on')}</Button>}</div>}
    {/* Where the film cannot be stopped, and for anyone who reads instead, the questions stand below it. */}
    {stops.length > 0 && tells !== null && !tells && stops.map((stop) => <Check key={stop.id} check={stop} id={stopKey(id, stop.id)} learnt={learnt} change={change}/>)}
    {stops.length > 0 && tells !== false && !asking && <ul className="lesson-stops" aria-label={t('lesson.inside')}>{stops.map((stop) => <li key={stop.id}><button type="button" className={cx(solved(stop) && 'done')} onClick={() => setAsking(stop)}>{solved(stop) ? '✓ ' : ''}{t('lesson.at', { time: clockOf(stop.at) })}</button></li>)}</ul>}
    {block.must && tells === false && !enough && <Tick checked={false} set={() => change((was) => ({ ...was, said: [...was.said, id] }))}>{t('lesson.said')}</Tick>}
    {block.must && learnt.said.includes(id) && percent < ENOUGH && <p className="hush">✓ {t('lesson.said')}</p>}
    {words && !beside && <details className="fold"><summary>{t('lesson.script')}</summary><div><Rich text={words}/></div></details>}
  </div>;
}

function Cards({ items }: { items: { front: Words; back: Words }[] }) {
  const { t, say } = useSpeak(), [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  return <ul className="lesson-cards">{items.map((card, index) => { const on = open.has(index); return <li key={index}><button type="button" aria-expanded={on} className={cx(on && 'on')} onClick={() => setOpen((before) => { const next = new Set(before); if (on) next.delete(index); else next.add(index); return next; })}><strong>{say(card.front)}</strong>{on ? <span>{say(card.back)}</span> : <small>{t('lesson.reveal')}</small>}</button></li>; })}</ul>;
}

/** A conversation, one turn after another. A weak reply gets its answer too, and they try again. */
function Talk({ block, id, learnt, change }: { block: Extract<Block, { type: 'talk' }>; id: string; learnt: Learnt; change: Change }) {
  const { t, say } = useSpeak(), [again, setAgain] = useState<Record<string, string[]> | null>(null), last = useRef<HTMLParagraphElement>(null), moved = useRef(false), who = say(block.who);
  const tries = (turn: Turn) => (again ? again[turn.id] : learnt.given[stopKey(id, turn.id)]) ?? [], solved = (turn: Turn) => tries(turn).at(-1) === turn.correct, now = block.turns.findIndex((turn) => !solved(turn)), over = now < 0, shown = over ? block.turns : block.turns.slice(0, now + 1);
  const reply = (turn: Turn, option: string) => {
    moved.current = true;
    if (again) setAgain({ ...again, [turn.id]: [...tries(turn), option] });
    else change((before) => { const key = stopKey(id, turn.id); return { ...before, given: { ...before.given, [key]: [...before.given[key] ?? [], option].slice(-8) } }; });
  };
  // The chosen reply disappears from the choices, so the eye and the keyboard go to the answer.
  const count = block.turns.reduce((sum, turn) => sum + tries(turn).length, 0);
  useEffect(() => { if (!moved.current) return; moved.current = false; last.current?.focus({ preventScroll: true }); last.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [count]);
  return <div id={`part-${id}`} className="talk" role="group" aria-label={t('talk.kicker')}>
    <p className="lesson-kicker">{t('talk.kicker')}</p>{say(block.text) && <p className="talk-scene">{say(block.text)}</p>}
    <div className="talk-lines" role="log">{shown.map((turn, at) => { const said = tries(turn), text = (option: string) => say(turn.options.find((one) => one.id === option)?.text); return <React.Fragment key={turn.id}>
      <p className="talk-them"><small>{who}</small>{say(turn.stem)}</p>
      {said.map((option, index) => { const right = option === turn.correct, back = say(turn.back?.[option]), end = at === shown.length - (over ? 1 : solved(turn) ? 0 : 1) && index === said.length - 1; return <React.Fragment key={index}>
        <p className={cx('talk-you', right && 'right')} ref={end && !back ? last : undefined} tabIndex={-1}><small>{t('talk.you')} <b aria-hidden="true">{right ? '✓' : '✗'}</b><span className="visually-hidden">{t(right ? 'lesson.right' : 'lesson.wrong')}</span></small>{text(option)}</p>
        {back && <p className="talk-them" ref={end ? last : undefined} tabIndex={-1}><small>{who}</small>{back}</p>}
        {right && say(turn.explain) && <p className="talk-why">{say(turn.explain)}</p>}</React.Fragment>; })}</React.Fragment>; })}</div>
    {over ? <div className="talk-end">{say(block.end) && <p>{say(block.end)}</p>}<Button onClick={() => setAgain({})}>{t('talk.again')}</Button></div>
      : <div className="lesson-options" role="group" aria-label={t('talk.pick')}><p className="talk-pick">{t(tries(block.turns[now]).length ? 'talk.other' : 'talk.pick')}</p>{block.turns[now].options.filter((option) => !tries(block.turns[now]).includes(option.id)).map((option) => <button key={option.id} type="button" className="q-option" onClick={() => reply(block.turns[now], option.id)}><span>{say(option.text)}</span></button>)}</div>}
  </div>;
}

/** `beside`: the course keeps what films say in its own tab, so it is not shown twice. */
function Part({ block, id, learnt, change, beside }: { block: Block; id: string; learnt: Learnt; change: Change; beside?: boolean }) {
  const { t, say } = useSpeak();
  switch (block.type) {
    case 'text': return <Rich text={say(block.text)}/>;
    case 'warning': return <div className="lesson-warning" role="note"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 4 2.8 20h18.4zM12 10v5M12 17.4v.1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg><Rich text={say(block.text)}/></div>;
    case 'steps': return <ol className="lesson-steps">{block.items.map((item, at) => <li key={at}>{say(item)}</li>)}</ol>;
    case 'picture': return <figure><img src={pictureOf(block.url)} alt={say(block.text)} loading="lazy" referrerPolicy="no-referrer"/>{say(block.text) && <figcaption>{say(block.text)}</figcaption>}</figure>;
    case 'audio': return <div className="lesson-film">{say(block.text) && <h3>{say(block.text)}</h3>}<Film url={block.url} title={say(block.text)}/></div>;
    case 'file': return <FileView url={block.url} title={say(block.text) || t('media.file')}/>;
    case 'video': return <FilmPart block={block} id={id} learnt={learnt} change={change} beside={beside}/>;
    case 'cards': return <Cards items={block.items}/>;
    case 'compare': return <div className="lesson-compare">{([['good', block.good, '✓'], ['bad', block.bad, '✗']] as const).map(([side, rows, mark]) => <section key={side} className={side}><h3>{t(side === 'good' ? 'lesson.do' : 'lesson.dont')}</h3><ul>{rows.map((row, index) => <li key={index}><b aria-hidden="true">{mark}</b><span>{say(row)}</span></li>)}</ul></section>)}</div>;
    case 'check': return <Check check={block} id={id} learnt={learnt} change={change}/>;
    case 'talk': return <Talk block={block} id={id} learnt={learnt} change={change}/>;
    case 'ask': return <div id={`part-${id}`} className="lesson-check"><label><span className="lesson-kicker">{t('lesson.write')}{!block.required && ` · ${t('ui.optional')}`}</span><span className="lesson-ask">{say(block.stem)}</span><textarea rows={5} maxLength={3000} value={learnt.wrote[id] ?? ''} onChange={(event) => { const text = event.target.value; change((before) => ({ ...before, wrote: { ...before.wrote, [id]: text } })); }}/></label><p className="hint">{t('lesson.write.text')}</p></div>;
    default: return null;
  }
}

/** The course around a lesson: its name, how far they are in it, and its outline for the side. */
export interface Frame { title: string; value: number; of: number; side: (pages?: ReactNode) => ReactNode }
const EXIT = <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M12 4 6 10l6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg>;
/** The still frame around a lesson or a quiz: a bar, what stands beside it, and the way on. */
export function Shell({ title, back, frame, side, status, bar, foot, children }: { title: string; back: { to?: string; run?: () => void }; frame?: Frame; side?: ReactNode; status?: ReactNode; bar?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  const { t } = useSpeak(), [open, setOpen] = useState(false), exit = <>{EXIT}<span className="visually-hidden">{t('ui.back')}</span></>;
  return <div className={cx('player', Boolean(frame || side) && 'has-pages', frame && 'in-course')}>
    <header className="player-bar">{back.to ? <Link to={back.to} className="player-exit">{exit}</Link> : <button type="button" className="player-exit" onClick={back.run}>{exit}</button>}
      <strong>{frame && <small>{frame.title}</small>}{title}</strong>{status}
      {frame ? <><button type="button" className="player-list" aria-haspopup="dialog" onClick={() => setOpen(true)}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 5.500h14M3 10h14M3 14.500h9" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round"/></svg><span>{frame.value}/{frame.of}</span><span className="visually-hidden">{t('course.contents')}</span></button><progress max={frame.of} value={frame.value} aria-label={t('course.progress', { done: frame.value, total: frame.of })}/></> : bar}</header>
    {frame ? <aside className="player-pages">{frame.side(side)}</aside> : side && <nav className="player-pages" aria-label={t('lesson.contents')}>{side}</nav>}
    <main id="main" className="player-main">{children}</main>
    {foot && <footer className="player-foot"><div>{foot}</div></footer>}
    {open && frame && <Dialog title={t('course.contents')} close={() => setOpen(false)}><div onClick={(event) => { if ((event.target as Element).closest('a, button')) setOpen(false); }}>{frame.side(side)}</div></Dialog>}
  </div>;
}

export interface PlayerProps {
  title: string; blocks: Block[]; minutes?: number | null; before?: Learnt; done?: boolean;
  back: { to?: string; run?: () => void };
  /** Keeps progress as the person goes. Without it nothing is kept, as in the library's preview. */
  save?: (learnt: Learnt) => Promise<unknown>;
  finish?: (learnt: Learnt) => Promise<unknown>;
  /** What stands on the last screen, under the summary. */
  after?: ReactNode;
  /** Inside a course: its frame, what stands under every page, and the words once all of it is done. */
  frame?: Frame; under?: ReactNode; whole?: string; wholeText?: string;
}

export function LessonPlayer({ title, blocks, minutes, before = FRESH, done: wasDone, back, save, finish, after, frame, under, whole, wholeText }: PlayerProps) {
  // Finishing is an answer from the server, not a change of this lesson: what they see stays put.
  const [done] = useState(Boolean(wasDone)), { t, say, problem } = useSpeak(), pages = useMemo(() => pagesOf(blocks), [blocks]), [learnt, setLearnt] = useState<Learnt>({ ...FRESH, ...before });
  const [at, setAt] = useState(() => done ? 0 : Math.min(before.page, pages.length - 1)), [over, setOver] = useState(false), [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [state, setState] = useState<'saved' | 'unsaved'>('saved');
  const latest = useRef(learnt), dirty = useRef(false), sending = useRef(false), top = useRef<HTMLHeadingElement>(null), live = Boolean(save) && !done;
  const change: Change = useCallback((next) => { latest.current = next(latest.current); dirty.current = true; setLearnt(latest.current); }, []);
  const push = useCallback(async () => {
    if (!live || sending.current || !dirty.current) return;
    sending.current = true; dirty.current = false;
    try { await save!(latest.current); setState('saved'); } catch { dirty.current = true; setState('unsaved'); } finally { sending.current = false; }
  }, [save, live]);
  // Time counts only while the page is in front; it is kept every few seconds and on leaving.
  useEffect(() => {
    if (!live) return;
    let ticks = 0;
    const tick = setInterval(() => { if (!document.hidden) { latest.current = { ...latest.current, seconds: latest.current.seconds + 1 }; if (++ticks % 15 === 0) dirty.current = true; } if (ticks % 4 === 0) void push(); }, 1000);
    const hidden = () => { if (document.hidden) { dirty.current = true; void push(); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', hidden); if (!finished.current) { dirty.current = true; void push(); } };
  }, [push, live]);
  const finished = useRef(false);

  const open = new Set(openParts(blocks, learnt)), belongs = (page: Page, part: string) => page.parts.some(({ id }) => part === id || part.startsWith(`${id}.`));
  const left = (page: Page) => done ? [] : [...open].filter((part) => belongs(page, part)), page = pages[at], here = left(page), last = at === pages.length - 1;
  const go = (to: number) => { setAt(to); setTried(false); setError(''); change((was) => ({ ...was, page: Math.max(was.page, to) })); void push(); toTop(); requestAnimationFrame(() => top.current?.focus({ preventScroll: true })); };
  const show = (part: string) => { const target = document.getElementById(`part-${part}`) ?? document.getElementById(`part-${part.split('.')[0]}`); target?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); };
  const next = async () => {
    if (here.length) { setTried(true); show(here[0]); return; }
    if (!last) return go(at + 1);
    // Something on an earlier page was skipped.
    const missed = pages.findIndex((one) => left(one).length);
    if (missed >= 0) { go(missed); setTried(true); return; }
    if (!done && finish) {
      setBusy(true); setError('');
      try { await finish(latest.current); finished.current = true; dirty.current = false; } catch (cause) { setError(problem(cause)); return; } finally { setBusy(false); }
    }
    setOver(true); toTop();
  };

  const checks = blocks.flatMap((block, index) => block.type === 'check' ? [{ check: block as CheckOf, id: blockId(block, index) }] : block.type === 'video' ? (block.stops ?? []).map((stop) => ({ check: stop as CheckOf, id: stopKey(blockId(block, index), stop.id) })) : block.type === 'talk' ? block.turns.map((turn) => ({ check: turn as CheckOf, id: stopKey(blockId(block, index), turn.id) })) : []);
  const first = checks.filter(({ check, id }) => learnt.given[id]?.[0] === check.correct).length, again = checks.filter(({ id }) => (learnt.given[id]?.length ?? 0) > 1);
  const list = <ol>{pages.map((one, index) => { const seen = done || index <= learnt.page, all = seen && !left(one).length && (done || over || index < at || index < learnt.page); return <li key={index}><button type="button" disabled={!seen} aria-current={index === at && !over ? 'step' : undefined} onClick={() => { setOver(false); go(index); }}><span className={cx('dot', all && 'done')} aria-hidden="true">{all ? '✓' : index + 1}</span><span>{say(one.title) || t('lesson.start')}</span></button></li>; })}</ol>;
  const many = pages.length > 1, side = !many ? undefined : frame ? <div className="pages">{list}</div> : over ? undefined : <><h2>{t('lesson.contents')}</h2>{list}{minutes ? <p className="hush">{t('ui.minutes', { count: minutes })}</p> : null}</>;
  return <Shell title={title} back={back} frame={frame} side={side} status={live && state === 'unsaved' && <span role="status">{t('test.unsaved')}</span>}
    bar={<>{many && !over && <span className="player-count">{at + 1} / {pages.length}</span>}<progress max={pages.length} value={over ? pages.length : at + (here.length ? 0 : 1)} aria-label={t('lesson.progress', { at: at + 1, of: pages.length })}/></>}
    foot={!over && <>{at > 0 ? <Button onClick={() => go(at - 1)}>{t('ui.back')}</Button> : <span/>}
      <p aria-live="polite">{error ? <span className="late">{error}</span> : tried && here.length ? t('lesson.open', { count: here.length }) : frame && many ? `${at + 1} / ${pages.length}` : ''}</p>
      <Button tone="main" arrow disabled={busy} onClick={() => void next()}>{t(last ? 'lesson.finish' : 'ui.next')}</Button></>}>
    {over ? <section className="player-over">
      <span className="player-tick" aria-hidden="true"><svg viewBox="0 0 40 40" width="40" height="40"><path d="m10 21 7 7 14-16" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
      <h1>{whole ?? t('lesson.over')}</h1>{wholeText && <p className="big">{wholeText}</p>}
      {checks.length > 0 && !whole && <p className="big">{t('lesson.over.first', { right: first, of: checks.length })}</p>}
      <div className="actions">{after}<Button onClick={() => { setOver(false); go(0); }}>{t('lesson.repeat')}</Button></div>
      {again.length > 0 && <div className="player-again"><h2>{t('lesson.over.again')}</h2><ul>{again.map(({ check, id }) => <li key={id}><strong>{say(check.stem)}</strong><span>{say(check.options.find((option) => option.id === check.correct)?.text)}</span>{say(check.explain) && <small>{say(check.explain)}</small>}</li>)}</ul></div>}
    </section> : <>
      {(page.title || !many) && <h1 ref={top} tabIndex={-1}>{page.title ? say(page.title) : title}</h1>}
      <div className="lesson">{page.parts.map(({ block, id }) => <Part key={id} block={block} id={id} learnt={learnt} change={change} beside={Boolean(under)}/>)}</div>
      {under}
    </>}
  </Shell>;
}
