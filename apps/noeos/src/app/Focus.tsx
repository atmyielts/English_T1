import { useEffect, useRef, useState } from 'react';
import { face, going, left, MIN, moment, plan, spent, type Clock, type Plan, type Shape } from '../engine/clock';
import { Icon, Over } from '../parts';
import { many, speaking, t } from '../say';
import { useStore } from '../store';
import { mixes, pause as hush, roomName, ring, useSound } from './sound';
import type { Chime } from './sound/chimes';
import { Num, Pick, Switch } from './Fields';
import { Name, Sounds } from './Sounds';
import { askNotify, away, does, legName, open, says, setWays, start, useTime, type Rhythm } from './time';
import './focus.css';

export const at = (ms: number) => new Intl.DateTimeFormat(speaking() === 'en' ? 'en-GB' : speaking(), { hour: '2-digit', minute: '2-digit' }).format(ms);
/** 1 h 25 min, in words that every language here can say. */
export const long = (minutes: number) => { const h = Math.floor(minutes / 60), m = minutes % 60; return h && m ? t('{h} h {m} min', { h, m }) : h ? t('{h} h', { h }) : t('{n} min', { n: m }); };

const ready: Rhythm[] = [{ id: 'short', name: 'One short stretch', plan: plan({ minutes: 15 }) }, { id: 'rounds', name: 'Rounds of 25', plan: plan({ shape: 'rounds', work: 25, rest: 5, long: 15, every: 4, rounds: 4 }) }, { id: 'long', name: 'Rounds of 50', plan: plan({ shape: 'rounds', work: 50, rest: 10, long: 25, every: 2, rounds: 3 }) }];
const called = (r: Rhythm) => (r.own ? r.name : r.id === 'short' ? t('One short stretch') : r.id === 'rounds' ? t('Rounds of 25') : t('Rounds of 50'));
const parts: Record<Shape, (keyof Plan)[]> = { once: ['minutes'], rounds: ['work', 'rest', 'long', 'every', 'rounds'], until: ['until'], up: [], count: ['count', 'unit'] };
const same = (a: Plan, b: Plan) => a.shape === b.shape && parts[a.shape].every((k) => a[k] === b[k]);
const timeOf = (p: Plan) => { let n = 0; for (let i = 1; i <= p.rounds; i++) n += p.work + (i === p.rounds ? 0 : i % p.every === 0 && p.long ? p.long : p.rest); return n; };

/** How far a clock is, from 1 to 0. A clock that counts up has nothing to empty. */
const share = (c: Clock, now: number, done: number) => (c.goal !== undefined ? Math.max(0, 1 - done / c.goal) : c.leg.total ? (left(c, now) ?? 0) / c.leg.total : 1);
const shown = (c: Clock, now: number, done: number) => (c.goal !== undefined ? t('{n} of {of}', { n: Math.min(done, c.goal), of: c.goal }) : face(left(c, now) ?? spent(c.leg, now), left(c, now) === undefined));
/** The clock in one small place: numbers, or only a line that empties. */
export function Small() {
  const { c, now, done, ways } = useTime(); if (!c) return <>{t('Clock')}</>;
  return c.state === 'over' ? <>{t('Done')}</> : c.state === 'wait' ? <>{legName(c)}</> : ways.face === 'line' ? <i className="empties"><b style={{ transform: `scaleX(${share(c, now, done)})` }} /></i> : <>{shown(c, now, done)}</>;
}
const spoken = (c: Clock | undefined, now: number, done: number) => (!c ? t('Clock') : c.state === 'over' ? says(c) : c.goal !== undefined ? t('Clock: {n} of {of} done', { n: done, of: c.goal }) : left(c, now) === undefined ? t('Clock: {time} so far', { time: long(Math.floor(spent(c.leg, now) / MIN)) }) : t('Clock: {time} left', { time: long(Math.ceil((left(c, now) ?? 0) / MIN)) }));

/** Sound and clock, side by side: in the tray, in a small one of their own on a phone, and on the desk while something runs. */
export function Both({ className }: { className: string }) {
  const { c, now, done } = useTime(), r = useSound();
  return <><button className={className} aria-pressed={r.on} aria-label={r.on ? t('Sound: {name}', { name: roomName(r) }) : t('Sound')} onClick={() => open('sound')}><Icon name="sound" /><span>{r.on ? roomName(r) : t('Sound')}</span></button>
    <button className={`${className} clock${c && c.state !== 'over' && c.leg.what !== 'work' ? ' resting' : ''}`} aria-pressed={!!c} aria-label={spoken(c, now, done)} onClick={() => open('clock')}><Icon name={c?.state === 'on' && !going(c) ? 'pause' : 'clock'} /><span><Small /></span></button></>;
}
/** The time in the corner of a practice, when a clock runs. */
export function Corner() { const { c, now, done } = useTime(); return c?.state === 'on' ? <button className={`corner${c.leg.what === 'work' ? '' : ' resting'}`} aria-label={spoken(c, now, done)} onClick={() => (going(c) ? does.pause() : does.go())}><Icon name={going(c) ? 'clock' : 'pause'} /><Small /></button> : null; }

function Setup({ sid }: { sid?: string }) {
  const { ways } = useTime(), minutes = useStore().spaces.find((s) => s.id === sid)?.minutes ?? 20, [p, setP] = useState(() => ways.plan ?? plan({ minutes })), [aim, setAim] = useState(''), [naming, setNaming] = useState<'new' | string>(), put = (x: Partial<Plan>) => setP(plan({ ...p, ...x })), all = [...ready, ...ways.own], at_ = all.find((r) => same(r.plan, p)), mine = at_?.own ? at_ : undefined, ends = p.shape === 'until' ? moment(p.until, Date.now()) : 0, begin = () => start(p, aim, sid);
  return <><input className="aim" value={aim} maxLength={200} onChange={(e) => setAim(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { begin(); open(); } }} aria-label={t('What will you do?')} placeholder={t('What will you do?')} />
    <ul className="chips" aria-label={t('Rhythms')}>{all.map((r) => <li key={r.id}><button aria-pressed={r === at_} onClick={() => { setP(plan({ ...p, ...r.plan })); setNaming(undefined); }}>{called(r)}</button></li>)}</ul>
    <Pick label={t('Kind of clock')} value={p.shape} onPick={(shape) => put({ shape })} all={[['once', t('Once')], ['rounds', t('Rounds')], ['until', t('Until')], ['up', t('Counting up')], ['count', t('By answers')]]} />
    <section className="shape">{p.shape === 'once' ? <><Num big label={t('Minutes')} value={p.minutes} min={1} max={600} step={5} onValue={(n) => put({ minutes: n })} /><p>{t('minutes')}</p><div className="quick">{[5, 10, 20, 30, 45, 60, 90].map((n) => <button key={n} aria-pressed={p.minutes === n} aria-label={t('{n} min', { n })} onClick={() => put({ minutes: n })}>{n}</button>)}</div></>
      : p.shape === 'rounds' ? <><div className="set"><span>{t('Work')}</span><Num label={t('Minutes of work')} value={p.work} min={1} max={240} step={5} onValue={(work) => put({ work })} /></div><div className="set"><span>{t('Break')}</span><Num label={t('Minutes of break')} value={p.rest} min={0} max={120} onValue={(rest) => put({ rest })} /></div><div className="set"><span>{t('Long break')}</span><Num label={t('Minutes of long break')} value={p.long} min={0} max={180} step={5} onValue={(l) => put({ long: l })} /></div><div className="set"><span>{t('A long break after')}</span><Num label={t('Rounds before a long break')} value={p.every} min={1} max={12} onValue={(every) => put({ every })} /></div><div className="set wraps"><span>{t('Rounds')}</span>{p.rounds ? <Num label={t('Number of rounds')} value={p.rounds} min={1} max={24} onValue={(rounds) => put({ rounds })} /> : null}<Pick label={t('Rounds')} value={p.rounds ? 'n' : 'on'} onPick={(x) => put({ rounds: x === 'n' ? 4 : 0 })} all={[['n', t('Counted')], ['on', t('No end')]]} /></div><p className="soft">{p.rounds ? t('{time} together, done at {at}.', { time: long(timeOf(p)), at: at(Date.now() + timeOf(p) * MIN) }) : t('It goes on until you end it.')}</p></>
      : p.shape === 'until' ? <><input className="hour" type="time" value={p.until} required onChange={(e) => { if (e.target.value) put({ until: e.target.value }); }} aria-label={t('Until')} /><p>{new Date(ends).getDate() === new Date().getDate() ? t('That is in {time}.', { time: long(Math.round((ends - Date.now()) / MIN)) }) : t('That is tomorrow, in {time}.', { time: long(Math.round((ends - Date.now()) / MIN)) })}</p></>
      : p.shape === 'up' ? <p className="says">{t('It counts how long you are at it. You end it when you are done.')}</p>
      : <><Num big label={t('How many')} value={p.count} min={1} max={500} step={5} onValue={(count) => put({ count })} /><Pick label={t('What is counted')} value={p.unit} onPick={(unit) => put({ unit })} all={[['questions', t('questions')], ['ideas', t('different ideas')]]} /><p className="soft">{t('Every answer you give in this space counts, in a practice and on its pages.')}</p></>}</section>
    <button className="btn aqua begin-it" data-close autoFocus onClick={begin}><Icon name="play" />{t('Start')}</button>
    {naming ? <Name first={naming === 'new' ? '' : mine?.name} label={t('Name of this rhythm')} says={t('Keep')} onLeave={() => setNaming(undefined)} onKeep={(n) => { const name = n.trim(); setWays({ plan: p, own: naming === 'new' ? [...ways.own, { id: `own-${Date.now().toString(36)}`, name, plan: p, own: true }] : ways.own.map((r) => (r.id === naming ? { ...r, name } : r)) }); setNaming(undefined); }} />
      : mine ? <p className="sounds-do"><button className="btn clear small" onClick={() => setNaming(mine.id)}>{t('Rename')}</button><button className="btn clear small" onClick={() => { if (confirm(t('Remove the rhythm “{name}”?', { name: mine.name }))) setWays({ own: ways.own.filter((r) => r.id !== mine.id) }); }}>{t('Remove')}</button></p> : !at_ && <p className="sounds-do"><button className="btn clear small" onClick={() => setNaming('new')}><Icon name="plus" />{t('Keep this rhythm')}</button></p>}</>;
}

function Running({ c }: { c: Clock }) {
  const { now, done, ways } = useTime(), on = going(c), l = left(c, now), rest = c.leg.what !== 'work', open_ = c.leg.total === undefined && c.goal === undefined;
  return <section className={`running${rest ? ' resting' : ''}`}><p>{c.plan.shape === 'rounds' ? (rest ? legName(c) : c.plan.rounds ? t('Round {n} of {of}', { n: c.leg.n, of: c.plan.rounds }) : t('Round {n}', { n: c.leg.n })) : c.aim || c.title || t('Work')}</p>
    {ways.face === 'line' ? <p className="time words">{!on && c.state === 'on' ? t('Paused') : legName(c)}</p> : <p className="time" role="timer">{shown(c, now, done)}</p>}{!open_ && <i className="empties"><b style={{ transform: `scaleX(${share(c, now, done)})` }} /></i>}
    <p className="soft">{c.plan.shape === 'rounds' && c.aim ? `${c.aim}. ` : ''}{c.state === 'wait' ? says(c) : !on ? t('Paused') : l !== undefined ? t('Until {at}', { at: at(now + l) }) : t('Since {at}', { at: at(c.at) })}</p>
    <div className="running-do"><button className="btn" autoFocus onClick={() => (on ? does.pause() : does.go())}><Icon name={on ? 'pause' : 'play'} />{on ? t('Pause') : c.state === 'wait' ? t('Start') : t('Go on')}</button>{!open_ && c.state === 'on' && <button className="btn pale" onClick={does.more}>{c.goal !== undefined ? t('5 more') : t('5 min more')}</button>}{c.plan.shape === 'rounds' && <button className="btn pale" onClick={does.skip}>{rest ? t('Skip the break') : t('On to the next')}</button>}<button className="btn pale" onClick={does.again}>{t('From the start')}</button><button className="btn pale" data-close onClick={does.end}>{t('End')}</button></div></section>;
}

/** How it ends, what happens in between, and what it looks like. Set once, then forgotten. */
function Manner() {
  const { ways } = useTime(), r = useSound(), [no, setNo] = useState(false), can = typeof Notification !== 'undefined', hear = (chime: Chime, level = ways.level) => { setWays({ chime, level }); void ring(chime, level).catch(() => {}); };
  return <details className="manner"><summary>{t('How it behaves')}</summary>
    <div className="set"><span>{t('The next part')}</span><Pick label={t('The next part')} value={ways.auto ? 'self' : 'wait'} onPick={(x) => setWays({ auto: x === 'self' })} all={[['self', t('Starts by itself')], ['wait', t('Waits for me')]]} /></div>
    <div className="set"><span>{t('At the end')}</span><Pick label={t('At the end')} value={ways.chime} onPick={(x) => hear(x)} all={[['bowl', t('Bowl')], ['bell', t('Bell')], ['steps', t('Three notes')], ['wood', t('Wood')], ['none', t('Only a sign')]]} /></div>
    {ways.chime !== 'none' && <label className="set"><span>{t('How loud')}</span><input type="range" min=".1" max="1" step=".05" value={ways.level} style={{ '--full': `${((ways.level - .1) / .9) * 100}%` } as React.CSSProperties} onChange={(e) => setWays({ level: Number(e.target.value) })} onPointerUp={() => hear(ways.chime)} onKeyUp={(e) => { if (e.key.startsWith('Arrow')) hear(ways.chime); }} /></label>}
    {can && <Switch on={ways.notify && Notification.permission === 'granted'} label={t('Tell me when I’m in another window')} says={no ? t('This browser said no. You can allow it in the settings of the browser.') : undefined} onTurn={(on) => { if (!on) setWays({ notify: false }); else void askNotify().then((ok) => setNo(!ok)); }} />}
    <label className="set"><span>{t('Sound in a break')}</span><select value={ways.breaks} onChange={(e) => setWays({ breaks: e.target.value })}><option value="same">{t('Goes on')}</option><option value="quiet">{t('Fades away')}</option>{mixes(r).map((m) => <option key={m.id} value={m.id}>{m.own ? m.name : t(m.name)}</option>)}</select></label>
    {'wakeLock' in navigator && <Switch on={ways.awake} label={t('Keep the screen on while I work')} onTurn={(awake) => setWays({ awake })} />}
    <Switch on={ways.alone} label={t('Only the page while I work')} onTurn={(x) => setWays({ alone: x })} />
    <div className="set"><span>{t('Show')}</span><Pick label={t('Show')} value={ways.face} onPick={(x) => setWays({ face: x })} all={[['numbers', t('The time')], ['line', t('Only a line')]]} /></div></details>;
}

/** What says that something ended. It waits beside the tray and asks for nothing. */
function Sign({ c }: { c: Clock }) {
  const { log, sign } = useTime(), ms = log.filter((x) => x.clock === c.id).reduce((n, x) => n + x.ms, 0), over = c.state === 'over';
  if (!over && c.state !== 'wait' && !sign) return null;
  return <section className={`sign${c.state !== 'over' && c.leg.what !== 'work' ? ' resting' : ''}`} role="status"><div><strong>{over ? (ms >= MIN ? t('{time} done', { time: long(Math.round(ms / MIN)) }) : t('Your time is over')) : says(c)}</strong>{c.aim && <p>{over && ms ? t('{aim}. Did you?', { aim: c.aim }) : c.aim}</p>}</div>
    {over ? (c.aim && ms ? <div className="sign-do"><button className="btn small" onClick={() => away('yes')}>{t('Yes')}</button><button className="btn pale small" onClick={() => away('partly')}>{t('Partly')}</button><button className="btn pale small" onClick={() => away('no')}>{t('Not this time')}</button></div> : <div className="sign-do"><button className="btn small" onClick={() => start(c.plan, c.aim ?? '', c.space)}>{t('Once more')}</button></div>) : c.state === 'wait' ? <div className="sign-do"><button className="btn small" onClick={does.go}>{t('Start')}</button><button className="btn pale small" onClick={does.skip}>{c.leg.what === 'work' ? t('Pass over') : t('Skip the break')}</button></div> : null}
    {(over || c.state === 'wait') && <button className="round" aria-label={over ? t('Put it away') : t('End')} onClick={() => (over ? away() : does.end())}><Icon name="close" /></button>}</section>;
}

/** Lives beside every working screen, so that the clock and the sound go along from a space to the desk and into another space. */
export default function Keeper({ path }: { path: string }) {
  const x = useTime(), r = useSound(), sid = /^\/s\/([\w-]+)$/.exec(path)?.[1], first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } open(); }, [path]); useEffect(() => () => hush(), []);
  return <>{(sid || x.c || r.on) && <div className={`both${sid ? ' in-room' : ''}`} role="toolbar" aria-label={t('Sound and clock')}><Both className="" /></div>}{x.c && <Sign c={x.c} />}
    {x.open === 'sound' && <Sounds onClose={() => open()} />}
    {x.open === 'clock' && <Over className="drawer clock-drawer" label={t('Clock')} onClose={() => open()}><header><h2>{x.c && x.c.state !== 'over' ? t('Your time') : t('A time for this')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>{x.c && x.c.state !== 'over' ? <Running c={x.c} /> : <Setup sid={sid} />}<Manner /></Over>}</>;
}
