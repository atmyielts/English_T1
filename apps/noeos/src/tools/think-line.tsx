import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { many, t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { Line, Long, Seg, useLand, useNewest, useWide } from './speak-kit';
import { at, judgeDate, lanes, middle, place, readDate, said, scale, spread, yearAt, yearSaid, type Guess, type Scale, type When } from './think-time';

type Event = { id: string; what: string; when: string };
type Link = { id: string; from: string; to: string; why: string };
type Known = Event & { w: When };
type Rec = Record<string, { n: number; right: number; off?: number }>;
const uid = () => crypto.randomUUID().slice(0, 8);
const ROME: { events: Event[]; links: Link[] } = {
  events: [['r1', 'The Roman Republic begins', '509 BC'], ['r2', 'Hannibal crosses the Alps', '218 BC'], ['r3', 'Caesar crosses the Rubicon', 'January 49 BC'], ['r4', 'Caesar is killed', '15 March 44 BC'], ['r5', 'Augustus rules', '27 BC – AD 14'], ['r6', 'The last emperor in the west falls', '476']].map(([id, what, when]) => ({ id, what, when })),
  links: [{ id: 'k1', from: 'r3', to: 'r4', why: 'Winning the war made him ruler alone, and senators feared a king.' }, { id: 'k2', from: 'r4', to: 'r5', why: 'The wars after his death ended the Republic.' }],
};
const weakFirst = <T extends { id: string }>(l: T[], rec: Rec) => { const v = (x: T) => { const r = rec[x.id]; return r ? r.right / r.n + r.n / 100 : .5; }; return [...l].sort((a, b) => v(a) - v(b)); };
/** "12 years", or months when the event has a month and the miss is small. */
const gapSaid = (off: number) => { const y = Math.abs(off); return y < .95 ? many(Math.max(1, Math.round(y * 12)), 'month', 'months') : many(Math.round(y), 'year', 'years'); };

/** Events at their true distances, what caused what, and both asked for again with the dates or the links hidden. */
export const Timeline: ToolView = ({ data, set, proof }) => {
  const events: Event[] = data.events ?? [], links: Link[] = data.links ?? [], rec: Rec = data.rec ?? {}, linkRec: Rec = data.linkRec ?? {}, now = useNewest(data);
  const list = useMemo(() => events.flatMap((e): Known[] => { const w = e.what.trim() ? readDate(e.when) : null; return w ? [{ ...e, w }] : []; }).sort((a, b) => at(a.w) - at(b.w)), [events]), live = links.filter((l) => [l.from, l.to].every((id) => list.some((e) => e.id === id)));
  const enough = list.length > 1, view: 'edit' | 'look' | 'dates' | 'links' = !enough ? 'edit' : data.view === 'links' && !live.length ? 'look' : data.view ?? 'edit', zoom: number = data.zoom ?? 1;
  const change = (id: string, patch: Partial<Event>) => set({ ...data, events: events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }), box = useRef<HTMLDivElement>(null);
  const more = () => { const id = uid(); set({ ...data, events: [...events, { id, what: '', when: '' }] }); requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus()); };
  if (view === 'edit') return <div className="kit" ref={box}>
    <ol className="line-rows">{events.map((e, i) => { const w = readDate(e.when), bad = !!e.when.trim() && !w; return <li key={e.id}>
      <Line data-row={e.id} aria-label={t('Date of event {n}', { n: i + 1 })} aria-invalid={bad} placeholder={['1789', '44 BC', '14 July 1789', '1914–1918'][i % 4]} value={e.when} onText={(when) => change(e.id, { when })} />
      <Long aria-label={t('Event {n}', { n: i + 1 })} placeholder={t('What happened?')} value={e.what} onText={(what) => change(e.id, { what })} onEnter={() => i === events.length - 1 && more()} />
      <button className="round" aria-label={t('Remove event {n}', { n: i + 1 })} onClick={() => set({ ...data, events: events.filter((x) => x.id !== e.id), links: links.filter((l) => l.from !== e.id && l.to !== e.id) })}><Icon name="close" /></button>
      {bad && <p className="soft">{t('I can’t read this date. Write it like 1789, 44 BC, 14 July 1789 or 1914–1918.')}</p>}</li>; })}</ol>
    <div><button className="btn pale small" onClick={more}><Icon name="plus" />{t('Event')}</button></div>
    <div className="tool-row">{!events.some((e) => e.what || e.when) && <button className="btn clear small" onClick={() => set({ ...data, ...ROME, view: 'look' })}>{t('Use an example')}</button>}<button className="btn small" disabled={!enough} onClick={() => set({ ...data, view: 'look' })}>{t('Draw the line')}</button></div></div>;
  const head = <div className="kit-head"><Seg label={t('What to do')} value={view} of={[['look', t('The line')], ['dates', t('Place dates')], ...(live.length ? [['links', t('Links')] as ['links', string]] : [])]} onPick={(v) => set({ ...data, view: v })} /><button className="btn clear small" onClick={() => set({ ...data, view: 'edit' })}>{t('Change')}</button></div>;
  const near = (z: number) => set({ ...now.current, zoom: z });
  if (view === 'dates') return <div className="kit">{head}<Dates key={list.map((e) => e.id + e.when).join()} list={list} rec={rec} zoom={zoom} onZoom={near} onTry={(e, g, cause, wrote) => { const r = now.current.rec?.[e.id] ?? { n: 0, right: 0 }; set({ ...now.current, rec: { ...(now.current.rec ?? {}), [e.id]: { n: r.n + 1, right: r.right + Number(g.right), off: Math.round(g.off * 100) / 100 } } }); proof({ right: g.right, kind: 'recall', said: wrote, cause }); }} /></div>;
  if (view === 'links') return <div className="kit">{head}<Links list={list} links={live} rec={linkRec} zoom={zoom} onZoom={near} onTry={(l, right, took) => { const r = now.current.linkRec?.[l.id] ?? { n: 0, right: 0 }; set({ ...now.current, linkRec: { ...(now.current.linkRec ?? {}), [l.id]: { n: r.n + 1, right: r.right + Number(right) } } }); const name = (id: string) => list.find((e) => e.id === id)!.what; proof({ right, kind: 'recall', said: name(took), cause: right ? undefined : { id: 'timeline.cause', says: t('Said “{a}” led to “{b}”', { a: name(l.from), b: name(took) }) } }); }} /></div>;
  return <div className="kit">{head}<Look list={list} links={live} zoom={zoom} onZoom={near} onLinks={(l) => set({ ...now.current, links: l })} /></div>;
};

/** The line itself. Dots, spans and arcs stand at their true places; only the labels move, and a thin line ties each to its dot. */
function Chart({ list, links = [], zoom, onZoom, dates = true, only, pick, picked, lit, tap, guess, truth, room }: { /** Keeps the place of the arcs free before they show. */ room?: boolean; list: Known[]; links?: Link[]; zoom: number; onZoom: (z: number) => void; dates?: boolean; /** Events that may be seen; all when left out. */ only?: string[]; pick?: (id: string) => void; picked?: string[]; lit?: string; tap?: (year: number, s: Scale) => void; guess?: number; truth?: number }) {
  const [box, w] = useWide<HTMLDivElement>(640), roll = useRef<HTMLDivElement>(null), seen = list.filter((e) => !only || only.includes(e.id)), names = useRef(new Map<string, HTMLElement>()), [tall, setTall] = useState<Record<string, number>>({}), [over, setOver] = useState<number | null>(null);
  useLayoutEffect(() => { const h = Object.fromEntries([...names.current].map(([id, e]) => [id, e.offsetHeight])); if (JSON.stringify(h) !== JSON.stringify(tall)) setTall(h); });
  const need = seen.reduce((n, e) => n + (tall[e.id] ?? 48) + 6, 12), px = Math.max(400 * zoom, need), s = scale(list.flatMap((e) => [at(e.w), at(e.w.to ?? e.w)]), px), arcs = links.filter((l) => seen.some((e) => e.id === l.from) && seen.some((e) => e.id === l.to)), side = Math.max(...s.ticks.map((k) => k.says.length)) * 7 + 18, bend = arcs.length || room ? (w < 460 ? 26 : 52) : 0, X = side;
  const spans = seen.filter((e) => e.w.to), lane = lanes(spans.map((e) => ({ from: at(e.w), to: at(e.w.to!) }))), wide = spans.length ? (Math.max(...lane) + 1) * 13 : 0, L = X + wide + (w < 460 ? 16 : 34), y = (v: number) => place(s, v), dot = (e: Known) => y(middle(e.w)), span = Math.min(w - L - bend, bend ? 330 : 9999), tied = new Set(arcs.flatMap((l) => [l.from, l.to])), at0 = spread(seen.map(dot), seen.map((e) => tall[e.id] ?? 48), 0, px, 6);
  // Zooming keeps the same year in the middle of the window.
  const zoomTo = (z: number) => { const r = roll.current, mid = r ? (r.scrollTop + r.clientHeight / 2) / px : .5; onZoom(z); requestAnimationFrame(() => requestAnimationFrame(() => { const e = roll.current; if (e) e.scrollTop = mid * e.scrollHeight - e.clientHeight / 2; })); };
  const spot = (e: PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); return yearAt(s, Math.min(px, Math.max(0, e.clientY - b.top))); };
  const mark = (v: number, cls: string, says: string) => <div className={`line-mark ${cls}`} style={{ top: y(v), left: side - 6 }}><b>{says}</b></div>;
  return <div className="line-wrap">
    <div className="line-roll" ref={roll} tabIndex={0} role="group" aria-label={t('Timeline from {a} to {b}', { a: yearSaid(at(list[0].w)), b: yearSaid(Math.max(...list.map((e) => at(e.w.to ?? e.w)))) })}>
      <div ref={box} className={`line-in${tap ? ' taps' : ''}`} style={{ height: px }} onPointerMove={tap ? (e) => { if (e.pointerType === 'mouse') setOver(spot(e)); } : undefined} onPointerLeave={() => setOver(null)} onClick={tap ? (e) => tap(spot(e as unknown as PointerEvent), s) : undefined}>
        <svg width={w} height={px} aria-hidden="true">
          {s.ticks.map((k) => <g key={k.at}><path className="tick" d={`M${side} ${y(k.at)}H${w}`} /><text x={side - 8} y={y(k.at) + 4.5}>{k.says}</text></g>)}
          <path className="axis" d={`M${X} 0V${px}`} />
          {arcs.map((l) => { const i = seen.findIndex((e) => e.id === l.from), k = seen.findIndex((e) => e.id === l.to), d = Math.sign(at0[k] - at0[i]) || 1, a = at0[i] + 8 * d, b = at0[k] - 8 * d, far = Math.min(bend - 4, 12 + Math.abs(b - a) * .2) * 1.33, R = L + span + 4; return <g key={l.id} className={`arc${lit === l.id ? ' lit' : ''}`}><path d={`M${R} ${a}C${R + far} ${a} ${R + far} ${b} ${R + 1} ${b}`} /><path d={`M${R + 7} ${b - 5}L${R + 1} ${b}L${R + 7} ${b + 5}`} /></g>; })}
          {spans.map((e, i) => <rect key={e.id} className="span" x={X + 5 + lane[i] * 13} y={y(at(e.w))} width="9" height={Math.max(9, y(at(e.w.to!)) - y(at(e.w)))} rx="4.5" />)}
          {seen.map((e, i) => { const n = spans.indexOf(e), from = n < 0 ? X + 7 : X + 14 + lane[n] * 13; return <path key={e.id} className="tie" d={`M${from} ${dot(e)}L${L - (w < 460 ? 5 : 10)} ${at0[i]}H${L - 2}`} />; })}
          {seen.filter((e) => !e.w.to).map((e) => <circle key={e.id} className={`dot${picked?.includes(e.id) ? ' on' : ''}`} cx={X} cy={dot(e)} r="7" />)}
          {guess !== undefined && truth !== undefined && Math.abs(y(guess) - y(truth)) > 4 && <path className="miss" d={`M${X} ${y(guess)}V${y(truth)}`} />}
        </svg>
        {seen.map((e, i) => { const inside = <><strong>{e.what}</strong>{dates && <span>{said(e.w)}</span>}</>, p = { ref: (n: HTMLElement | null) => { if (n) names.current.set(e.id, n); else names.current.delete(e.id); }, style: { left: L, width: span, transform: `translateY(${at0[i]}px) translateY(-50%)` } }; return pick ? <button key={e.id} {...p} className={`line-name${picked?.includes(e.id) ? ' on' : ''}`} aria-pressed={!!picked?.includes(e.id)} onClick={() => pick(e.id)}>{inside}</button> : <div key={e.id} {...p} className={`line-name${tied.has(e.id) ? ' tied' : ''}`}>{inside}</div>; })}
        {over !== null && tap && mark(over, 'over', yearSaid(over))}{guess !== undefined && mark(guess, truth === undefined ? 'mine' : guess > truth ? 'mine low' : 'mine high', truth === undefined ? yearSaid(guess) : t('You: {date}', { date: yearSaid(guess) }))}
      </div>
    </div>
    <div className="line-zoom"><button className="btn clear small" disabled={zoom <= 1} onClick={() => zoomTo(Math.max(1, zoom / 1.8))}>{t('Zoom out')}</button><button className="btn clear small" disabled={zoom > 30} onClick={() => zoomTo(zoom * 1.8)}>{t('Zoom in')}</button></div>
  </div>;
}

function Look({ list, links, zoom, onZoom, onLinks }: { list: Known[]; links: Link[]; zoom: number; onZoom: (z: number) => void; onLinks: (l: Link[]) => void }) {
  const [draw, setDraw] = useState<{ from?: string; to?: string } | null>(null), [why, setWhy] = useState(''), name = (id: string) => list.find((e) => e.id === id)?.what ?? '';
  const pick = (id: string) => setDraw((d) => (!d?.from ? { from: id } : id === d.from ? {} : { from: d.from, to: id })), keep = () => { if (!draw?.from || !draw.to) return; onLinks([...links.filter((l) => !(l.from === draw.from && l.to === draw.to)), { id: uid(), from: draw.from, to: draw.to, why: why.trim() }]); setDraw(null); setWhy(''); };
  return <>
    <Chart list={list} room={!!draw} links={links} zoom={zoom} onZoom={onZoom} pick={draw ? pick : undefined} picked={draw ? [draw.from, draw.to].filter((x): x is string => !!x) : undefined} />
    {draw && <div className="line-ask"><p role="status">{!draw.from ? t('Press the event that was the cause.') : !draw.to ? t('“{event}” led to what? Press it.', { event: name(draw.from) }) : t('How did “{a}” lead to “{b}”?', { a: name(draw.from), b: name(draw.to) })}</p>{draw.to && <Long focus aria-label={t('How it led there')} placeholder={t('In one sentence, if you can')} value={why} onText={setWhy} onEnter={keep} />}<div className="tool-row"><button className="btn clear small" onClick={() => { setDraw(null); setWhy(''); }}>{t('Never mind')}</button>{draw.to && <button className="btn small" onClick={keep}>{t('Keep the link')}</button>}</div></div>}
    {!!links.length && !draw && <ul className="line-links">{links.map((l) => <li key={l.id}><p><b>{t('{a} led to {b}', { a: name(l.from), b: name(l.to) })}</b>{l.why && <span className="soft">{l.why}</span>}</p><button className="round" aria-label={t('Remove the link from {a} to {b}', { a: name(l.from), b: name(l.to) })} onClick={() => onLinks(links.filter((x) => x.id !== l.id))}><Icon name="close" /></button></li>)}</ul>}
    {!draw && <div className="tool-row"><button className="btn pale small" onClick={() => setDraw({})}>{t('Show what caused what')}</button></div>}
  </>;
}

/** One event at a time, weakest first. The line keeps its years; the person puts the event where it belongs. */
function Dates({ list, rec, zoom, onZoom, onTry }: { list: Known[]; rec: Rec; zoom: number; onZoom: (z: number) => void; onTry: (e: Known, g: Guess, cause: { id: string; says: string } | undefined, wrote: string) => void }) {
  const [queue, setQueue] = useState(() => weakFirst(list, rec).map((e) => e.id)), [done, setDone] = useState<{ id: string; off: number }[]>([]), [wrote, setWrote] = useState(''), [tapped, setTapped] = useState<{ v: number; slack: number } | null>(null), [out, setOut] = useState<(Guess & { v: number }) | null>(null), field = useLand<HTMLInputElement>(`${queue[0]}${!!out}`), next = useLand<HTMLButtonElement>(!!out);
  const e = list.find((x) => x.id === queue[0]), typed = wrote.trim() ? readDate(wrote) : null, v = tapped?.v ?? (typed ? middle(typed) : undefined);
  if (!e) { const off = done.filter((d) => d.off), all: ReactNode = <ul className="kit-list">{done.map((d) => { const x = list.find((y) => y.id === d.id)!; return <li key={d.id}><span>{x.what}<small>{said(x.w)}</small></span><b>{d.off ? t('{n} off', { n: gapSaid(d.off) }) : t('right')}</b></li>; })}</ul>; return <div className="kit-result"><p className="kit-big" role="status">{t('{right} of {all} in their place', { right: done.length - off.length, all: done.length })}</p>{all}<div className="tool-row"><button className="btn small" onClick={() => { setQueue(weakFirst(list, rec).map((x) => x.id)); setDone([]); setWrote(''); setTapped(null); setOut(null); }}>{t('Again, weakest first')}</button></div></div>; }
  const check = () => {
    if (v === undefined || out) return; const others = list.filter((x) => x !== e), g = judgeDate(v, e.w, others.map((x) => x.w), tapped?.slack ?? 0, !tapped && !!typed && !typed.month && !typed.to), first = g.crossed.map((i) => others[i]).sort((a, b) => Math.abs(middle(a.w) - middle(e.w)) - Math.abs(middle(b.w) - middle(e.w)))[0], before = v < middle(e.w);
    setOut({ ...g, v }); onTry(e, g, g.right ? undefined : first ? { id: 'timeline.order', says: before ? t('Put “{a}” before “{b}”', { a: e.what, b: first.what }) : t('Put “{a}” after “{b}”', { a: e.what, b: first.what }) } : { id: 'timeline.date', says: t('“{a}” was {n} off', { a: e.what, n: gapSaid(g.off) }) }, tapped ? yearSaid(tapped.v) : wrote.trim());
  };
  const crossed = out && !out.right ? out.crossed.map((i) => list.filter((x) => x !== e)[i].what) : [];
  return <>
    <div className="line-ask"><p className="kit-say">{t('When was this? {event}', { event: e.what })}</p>
      <div className="line-slot">{out ? <p aria-live="polite">{out.right ? t('Right: {date}.', { date: said(e.w) }) : out.off < 0 ? t('It was {date}. Your answer was {n} too early.', { date: said(e.w), n: gapSaid(out.off) }) : t('It was {date}. Your answer was {n} too late.', { date: said(e.w), n: gapSaid(out.off) })}{!!crossed.length && ` ${t('That put it on the wrong side of: {events}.', { events: crossed.join(', ') })}`}</p>
        : <Line ref={field} aria-label={t('Date')} placeholder={t('Write the date, or press its place on the line')} value={wrote} onText={(x) => { setWrote(x); setTapped(null); }} onEnter={check} />}</div>
      {!out && !!wrote.trim() && !typed && !tapped && <p className="soft">{t('Write it like 1789, 44 BC or 14 July 1789.')}</p>}
      <div className="tool-row"><span className="soft">{t('{n} left', { n: queue.length })}</span>{out ? <button ref={next} className="btn small" onClick={() => { setDone([...done, { id: e.id, off: out.off }]); setQueue(queue.slice(1)); setWrote(''); setTapped(null); setOut(null); }}>{queue.length > 1 ? t('Next event') : t('See how it went')}</button> : <button className="btn small" disabled={v === undefined} onClick={check}>{t('Check')}</button>}</div></div>
    <Chart list={list} zoom={zoom} onZoom={onZoom} only={[...done.map((d) => d.id), ...(out ? [e.id] : [])]} picked={out ? [e.id] : undefined} guess={out?.v ?? v} truth={out ? middle(e.w) : undefined} tap={out ? undefined : (year, s) => { setTapped({ v: year, slack: (s.to - s.from) / s.px * 9 }); setWrote(yearSaid(year)); }} />
  </>;
}

/** The arcs are gone: what did this one lead to? */
function Links({ list, links, rec, zoom, onZoom, onTry }: { list: Known[]; links: Link[]; rec: Rec; zoom: number; onZoom: (z: number) => void; onTry: (l: Link, right: boolean, took: string) => void }) {
  const [queue, setQueue] = useState(() => weakFirst(links, rec).map((l) => l.id)), [took, setTook] = useState(''), [right, setRight] = useState(0), next = useLand<HTMLButtonElement>(!!took), l = links.find((x) => x.id === queue[0]), name = (id: string) => list.find((e) => e.id === id)?.what ?? '';
  if (!l) return <div className="kit-result"><p className="kit-big" role="status">{t('{right} of {all} links remembered', { right, all: links.length })}</p><div className="tool-row"><button className="btn small" onClick={() => { setQueue(weakFirst(links, rec).map((x) => x.id)); setTook(''); setRight(0); }}>{t('Again, weakest first')}</button></div></div>;
  const fits = links.filter((x) => x.from === l.from), hit = fits.find((x) => x.to === took), shown = hit ?? l;
  const choose = (id: string) => { if (took || id === l.from) return; const ok = fits.some((x) => x.to === id); setTook(id); if (ok) setRight(right + 1); onTry(l, ok, id); };
  return <>
    <div className="line-ask"><p className="kit-say">{t('What did this lead to? {event}', { event: name(l.from) })}</p><p aria-live="polite" className={`line-slot${took ? '' : ' soft'}`}>{!took ? t('Press the event it led to.') : `${hit ? t('Right.') : t('You said “{said}”. It led to “{event}”.', { said: name(took), event: name(l.to) })} ${shown.why}`}</p>
      <div className="tool-row"><span className="soft">{t('{n} left', { n: queue.length })}</span>{took && <button ref={next} className="btn small" onClick={() => { setQueue(queue.slice(1)); setTook(''); }}>{queue.length > 1 ? t('Next link') : t('See how it went')}</button>}</div></div>
    <Chart list={list} room links={took ? [shown] : []} lit={shown.id} zoom={zoom} onZoom={onZoom} pick={choose} picked={took ? [l.from, shown.to] : [l.from]} />
  </>;
}
