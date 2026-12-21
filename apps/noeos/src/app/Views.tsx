import { useEffect, useMemo, useRef, useState } from 'react';
import { ahead } from '../engine/ahead';
import { DAY, known, levelName, mistakes, type Idea } from '../learn';
import { Icon } from '../parts';
import { many, speaking, t } from '../say';
import { change, type Space } from '../store';
import type { Want } from './plan';
import './views.css';

export const day = (at: number, year = false) => new Intl.DateTimeFormat(speaking(), { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }).format(at);
const ago = (at: number) => { const d = Math.round((Date.now() - at) / DAY); return new Intl.RelativeTimeFormat(speaking(), { numeric: 'auto' }).format(-d, 'day'); };

/** Every idea under the ones it stands on. Press one to see what it needs and what waits for it. */
export function Map({ s, picked, onPick, onFirst, onTry }: { s: Space; picked?: string; onPick: (i?: string) => void; onFirst: () => void; onTry: (i: string) => void }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(760), now = Date.now(), by = useMemo(() => new globalThis.Map(s.ideas.map((i) => [i.id, i])), [s.ideas]);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); if (box.current) o.observe(box.current); return () => o.disconnect(); }, []);
  const needs = (i: Idea) => (i.needs ?? []).filter((n) => by.has(n));
  const { at, height, nw } = useMemo(() => {
    const row = new globalThis.Map<string, number>(), deep = (i: Idea, trail: string[] = []): number => { const had = row.get(i.id); if (had !== undefined) return had; const d = needs(i).filter((n) => !trail.includes(n)).reduce((m, n) => Math.max(m, deep(by.get(n)!, [...trail, i.id]) + 1), 0); row.set(i.id, d); return d; };
    s.ideas.forEach((i) => deep(i)); const cols = w < 460 ? 2 : w < 700 ? 3 : 4, nw = (w - (cols - 1) * 18) / cols, at = new globalThis.Map<string, { x: number; y: number }>(); let y = 0;
    for (let d = 0; ; d++) { const all = s.ideas.filter((i) => row.get(i.id) === d); if (!all.length) break;
      const mid = (i: Idea) => { const p = needs(i).map((n) => at.get(n)?.x).filter((x): x is number => x !== undefined); return p.length ? p.reduce((a, b) => a + b) / p.length : w / 2; };
      const line = [...all].sort((a, b) => mid(a) - mid(b)); for (let k = 0; k < line.length; k += cols) { const part = line.slice(k, k + cols), left = (w - part.length * nw - (part.length - 1) * 18) / 2; part.forEach((i, n) => at.set(i.id, { x: left + n * (nw + 18) + nw / 2, y })); y += 104; } y += 14; }
    return { at, height: y, nw };
  }, [s.ideas, w]);
  const near = useMemo(() => { if (!picked || !by.has(picked)) return; const on = new Set([picked]), up = (i: string) => needs(by.get(i)!).forEach((n) => { if (!on.has(n)) { on.add(n); up(n); } }); up(picked); const waits = (i: string) => s.ideas.forEach((x) => { if (needs(x).includes(i) && !on.has(x.id)) { on.add(x.id); waits(x.id); } }); waits(picked); return on; }, [picked, s.ideas]);
  const k = new globalThis.Map(s.ideas.map((i) => [i.id, known(i.id, s.attempts, now)])), ok = (i: Idea) => i.likely || k.get(i.id)!.full >= .3, begin = s.ideas.filter((i) => !ok(i) && needs(i).every((n) => ok(by.get(n)!))), linked = s.ideas.some((i) => needs(i).length), idea = picked ? by.get(picked) : undefined;
  return <section className="view"><h1>{t('Map')}</h1>
    <div className="view-top"><p>{!s.ideas.length ? t('Keep an idea on a page and it appears here.') : linked ? t('Each idea stands on the ones above it. Press one to see what it needs.') : t('Open an idea and say what it stands on. Then the map shows where to begin.')}</p>{s.ideas.length > 5 && <button className="btn aqua small" onClick={onFirst}>{s.placed ? t('Check again where to start') : t('Find where to start')}</button>}</div>
    <div ref={box} className="map" style={{ height }}>
      <svg width={w} height={height} aria-hidden="true">{s.ideas.flatMap((i) => needs(i).map((n) => { const a = at.get(n), b = at.get(i.id); if (!a || !b) return null; const y1 = a.y + 72, y2 = b.y, m = (y1 + y2) / 2; return <path key={n + i.id} className={near ? (near.has(n) && near.has(i.id) ? 'on' : 'off') : ''} d={`M${a.x} ${y1}C${a.x} ${m} ${b.x} ${m} ${b.x} ${y2}`} />; }))}</svg>
      {s.ideas.map((i) => { const p = at.get(i.id)!, x = k.get(i.id)!, full = i.likely && !x.tries ? .5 : x.full, open = begin.includes(i); return p && <button key={i.id} className={`node${near && !near.has(i.id) ? ' off' : ''}${open ? ' open' : ''}`} aria-pressed={picked === i.id} style={{ left: p.x - nw / 2, top: p.y, width: nw }} onClick={() => onPick(picked === i.id ? undefined : i.id)}><i style={{ transform: `scaleX(${full})` }} /><strong>{i.name || t('Unnamed idea')}</strong><span>{i.likely && !x.tries ? t('Seems known') : x.lastWrong ? t('Slipped') : x.tries ? t(levelName[x.level]) : open ? t('Begin here') : t('Later')}</span></button>; })}
    </div>
    {idea && <div className="map-says" role="status"><div><strong>{idea.name}</strong><p>{needs(idea).length ? t('Stands on {ideas}.', { ideas: needs(idea).map((n) => by.get(n)!.name).join(', ') }) : t('Stands on its own.')}</p></div><button className="btn small" onClick={() => onTry(idea.id)}>{t('Try it')}</button></div>}
  </section>;
}

/** The same mistake under one name, however often it happened, until it is closed. */
export function Mistakes({ s, onRun }: { s: Space; onRun: (w: Want) => void }) {
  const all = useMemo(() => mistakes(s.attempts, s.ideas), [s.attempts, s.ideas]), open = all.filter((m) => !m.fixed), shut = all.filter((m) => m.fixed), name = (i: string) => s.ideas.find((x) => x.id === i)?.name ?? '';
  return <section className="view"><h1>{t('Your mistakes')}</h1>
    <div className="view-top"><p>{open.length ? t('The same mistake is kept under one name. It closes when you get two right alone.') : all.length ? t('Every mistake here is closed. New ones will appear by themselves.') : t('Nothing here yet. When an answer goes wrong, I keep what happened and why.')}</p>{open.length > 1 && <button className="btn aqua small" onClick={() => onRun({ mode: 'mistake' })}>{t('Work on the first three')}</button>}</div>
    <ul className="slips">{open.map((m) => <li key={m.id}><div><strong>{m.says}</strong><span>{[m.times === 1 ? t('Once') : many(m.times, 'time', 'times'), t('last {when}', { when: ago(m.last) })].join(', ')}{m.id.startsWith('idea:') ? '' : `. ${m.ideas.map(name).filter(Boolean).slice(0, 3).join(', ')}`}</span></div><button className="btn pale small" onClick={() => onRun({ mode: 'mistake', cause: m.id })}>{t('Work on it')}</button>
      {m.seen.some((a) => a.ask) && <details><summary>{t('What happened')}</summary><ul>{m.seen.filter((a) => a.ask).slice(0, 5).map((a) => <li key={a.id}><p>{a.ask!.replace(/```/g, '').trim()}</p><p className="soft">{a.said ? t('You wrote {said}. It was {answer}.', { said: a.said, answer: a.want ?? '' }) : t('It was {answer}.', { answer: a.want ?? '' })}</p></li>)}</ul></details>}</li>)}</ul>
    {!!shut.length && <details className="shut"><summary>{t('{n} closed', { n: shut.length })}</summary><ul className="slips">{shut.map((m) => <li key={m.id}><div><strong>{m.says}</strong><span>{t('last {when}', { when: ago(m.last) })}</span></div><Icon name="check" /></li>)}</ul></details>}
  </section>;
}

const Bars = ({ rows }: { rows: { name: string; part: number; says: string; on?: boolean; go?: () => void }[] }) => <ul className="bars">{rows.map((r) => { const inner = <><span>{r.name}</span><i><b style={{ transform: `scaleX(${Math.max(.004, r.part)})` }} /></i><em>{r.says}</em></>; return <li key={r.name}>{r.go ? <button aria-pressed={r.on} onClick={r.go}>{inner}</button> : <div>{inner}</div>}</li>; })}</ul>;

/** How it stands, what the day would look like at this pace, and what somebody said then and says now. */
export function Ahead({ s, onRehearse, onExplain }: { s: Space; onRehearse: () => void; onExplain: (i: string) => void }) {
  const now = Date.now(), due = s.due && s.due > now ? s.due : now + 30 * DAY, paces = useMemo(() => [10, 20, 40, 60].map((m) => ({ m, a: ahead(s, due, now, m) })), [s.attempts, s.ideas, s.questions, s.due]), mine = paces.find((p) => p.m === s.minutes) ?? paces[1];
  const days = useMemo(() => Array.from({ length: 28 }, (_, i) => { const from = new Date(now - (27 - i) * DAY).setHours(0, 0, 0, 0), l = s.attempts.filter((a) => a.at >= from && a.at < from + DAY); return { from, n: l.length, right: l.filter((a) => a.right).length }; }), [s.attempts]), top = Math.max(6, ...days.map((d) => d.n)), week = days.slice(-7).reduce((n, d) => n + (d.n ? 1 : 0), 0);
  const sure = ([1, 2, 3] as const).map((x) => { const l = s.attempts.filter((a) => a.sure === x); return { n: l.length, part: l.filter((a) => a.right).length / (l.length || 1), name: [t('Guessing'), t('Fairly sure'), t('Certain')][x - 1] }; }), told = s.ideas.map((i) => ({ i, l: s.attempts.filter((a) => a.idea === i.id && a.kind === 'explain' && (a.said?.length ?? 0) > 20).sort((a, b) => a.at - b.at) })).filter((x) => x.l.length), [who, setWho] = useState<string>(), pair = told.find((x) => x.i.id === who) ?? [...told].sort((a, b) => b.l.length - a.l.length)[0];
  if (!s.ideas.length) return <section className="view"><h1>{t('How it stands')}</h1><p>{t('Keep an idea on a page first. Then I can look ahead.')}</p></section>;
  return <section className="view ahead"><h1>{t('How it stands')}</h1>
    <section><h2>{s.due && s.due > now ? t('On {date}, about {n} of {of} ideas ready to use', { date: day(due), n: mine.a.ready, of: mine.a.of }) : t('In 30 days, about {n} of {of} ideas ready to use', { n: mine.a.ready, of: mine.a.of })}</h2>
      <p>{mine.a.measured ? t('An estimate. I play the days through with your own share of right answers, {rate}%. Choose another pace to see what changes.', { rate: Math.round(mine.a.rate * 100) }) : t('An estimate, and a rough one until you have answered a dozen questions. Choose another pace to see what changes.')}</p>
      <Bars rows={paces.map(({ m, a }) => ({ name: t('{m} minutes a day', { m }), part: a.ready / a.of, says: `${a.ready}`, on: m === s.minutes, go: () => change(s.id, () => ({ minutes: m })) }))} />
      <label className="due"><span>{t('The day')}</span><input type="date" value={s.due ? new Date(s.due).toISOString().slice(0, 10) : ''} onChange={(e) => change(s.id, () => ({ due: e.target.value ? new Date(`${e.target.value}T09:00`).getTime() : undefined }))} /></label></section>
    <section><h2>{week ? t('You worked on {n} of the last 7 days', { n: week }) : t('Nothing in the last 7 days')}</h2><div className="days" role="img" aria-label={t('Answers in the last four weeks')}>{days.map((d) => <span key={d.from} title={d.n ? t('{day}: {right} of {n} right', { day: day(d.from), right: d.right, n: d.n }) : day(d.from)}><b style={{ height: `${(d.n / top) * 100}%` }}><i style={{ height: `${d.n ? (d.right / d.n) * 100 : 0}%` }} /></b></span>)}</div><p className="key"><i className="a" />{t('Right')}<i className="b" />{t('Not yet')}</p></section>
    <section><h2>{t('Rehearsals')}</h2>{s.runs?.length ? <Bars rows={s.runs.slice(-6).map((r, i) => ({ name: `${i + 1}. ${day(r.at)}`, part: r.right / (r.of || 1), says: t('{n} of {of}', { n: r.right, of: r.of }) }))} /> : <p>{t('None yet. The first one shows you where you are, so don’t wait until you feel ready.')}</p>}<button className="btn pale small" onClick={onRehearse}>{t('Rehearse now')}</button></section>
    {sure.reduce((n, x) => n + x.n, 0) >= 6 && <section><h2>{t('How well you judge yourself')}</h2><p>{t('How often you were right, by how sure you said you were. The three bars should climb.')}</p><Bars rows={sure.map((x) => ({ name: x.name, part: x.n ? x.part : 0, says: x.n ? t('{n} of {of}', { n: Math.round(x.part * x.n), of: x.n }) : t('none yet') }))} /></section>}
    <section><h2>{t('Then and now')}</h2>{pair ? <>{told.length > 1 && <label className="then-pick"><span className="away">{t('Idea')}</span><select value={pair.i.id} onChange={(e) => setWho(e.target.value)}>{told.map((x) => <option key={x.i.id} value={x.i.id}>{x.i.name}</option>)}</select></label>}<div className="then"><figure><figcaption>{day(pair.l[0].at)}</figcaption><blockquote>{pair.l[0].said}</blockquote></figure>{pair.l.length > 1 && <figure className="now"><figcaption>{day(pair.l.at(-1)!.at)}</figcaption><blockquote>{pair.l.at(-1)!.said}</blockquote></figure>}</div>{pair.l.length < 2 && <p>{t('Explain it again in a few weeks and both stand side by side here.')}</p>}<button className="btn pale small" onClick={() => onExplain(pair.i.id)}>{t('Explain it again')}</button></> : <><p>{t('Explain an idea in your own words today. In a month you can read what you used to think.')}</p><button className="btn pale small" onClick={() => onExplain([...s.ideas].sort((a, b) => known(b.id, s.attempts, now).full - known(a.id, s.attempts, now).full)[0].id)}>{t('Explain one now')}</button></>}</section>
  </section>;
}
