import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { came, type Came } from '../find';
import { address } from '../address';
import { A, go } from '../go';
import { Grow, Icon } from '../parts';
import { speaking, t } from '../say';
import { Depth } from '../depth';
import { packList } from '../packs';
import { money } from '../app/Plans';
import { NOEOS_PLANS } from '../plans';
import { Silk } from './Silk';
import { tools as first } from '../tools/first';
import type { Tool } from '../tools/types';
import type { Problem } from '../engine/types';

const story = [
  { id: 'fast', name: 'We forget fast', text: 'We forget the most in the first few days after reading.', show: 'back' as Came },
  { id: 'again', name: 'Reading it again helps little', text: 'Reading the same page again is easy, but it helps very little.' },
  { id: 'own', name: 'Say it in your own words', text: 'Close the book and tell it in your own words: then it stays with you.' },
  { id: 'later', name: 'Come back to it', text: 'Repeat it tomorrow, and once more a week later.' },
  { id: 'sleep', name: 'Sleep well', text: 'Sleep well, because the brain keeps what you learned while you sleep.' },
];

export function Begin({ label = t('What do you want to learn?'), id }: { label?: string; id?: string }) {
  const [q, setQ] = useState(''), send = (e: FormEvent) => { e.preventDefault(); go(`/new${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); };
  return <form className="begin" onSubmit={send}><input id={id} value={q} onChange={(e) => setQ(e.target.value)} aria-label={label} placeholder={label} /><button className="btn aqua" type="submit" aria-label={t('Start')}><span>{t('Start')}</span><Icon name="arrow" /></button></form>;
}

/** The app in one glance. It plays twice and rests on what came back. */
function Show() {
  const memory = t('We forget the most in the first few days. If I tell it in my own words, it stays. And sleep helps.');
  const [at, setAt] = useState<'read' | 'shut' | 'open'>('open'), [n, setN] = useState(memory.length);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let gone = false; const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    void (async () => { for (let turn = 0; turn < 2; turn++) { setAt('read'); setN(0); await wait(turn ? 3200 : 2600); if (gone) return; setAt('shut'); await wait(1150); for (let i = 1; i <= memory.length; i++) { if (gone) return; setN(i); await wait(memory[i - 1] === '.' ? 340 : 30); } await wait(700); if (gone) return; setAt('open'); await wait(5200); if (gone) return; } })();
    return () => { gone = true; };
  }, []);
  return <div className={`show ${at}`} role="img" aria-label={t('A page is read, closed, written from memory, and opened again to show what came back')}><div className="show-page" aria-hidden="true"><div className="show-read"><h2>{t('Why do we forget what we read?')}</h2>{story.map((i) => <p key={i.id}>{t(i.text)}</p>)}</div>
    <div className="show-back"><h2>{t('Three of five came back')}</h2><ul>{story.map((i, k) => { const yes = [0, 2, 4].includes(k); return <li key={i.id} className={yes ? '' : 'no'} style={{ '--i': k } as React.CSSProperties}><span>{t(i.name)}</span><b>{yes ? t('Came back') : t('Missing')}</b></li>; })}</ul></div></div>
    <div className="show-cover" aria-hidden="true"><h2>{t('What do you remember?')}</h2><p>{memory.slice(0, n)}</p></div></div>;
}

const rank: Came[] = ['back', 'partly', 'missing'];
/** One minute of the real thing: read five sentences, close the book, write, see what came back. */
function Try() {
  const [at, setAt] = useState<'read' | 'shut' | 'open'>('read'), [wrote, setWrote] = useState(''), got = story.map((i) => ({ ...i, c: [i.text, i.name].map((x) => came({ name: t(i.name), text: t(x) }, wrote)).sort((a, b) => rank.indexOf(a) - rank.indexOf(b))[0] })), back = got.filter((g) => g.c !== 'missing').length;
  return <section className="try" id="try"><div className="try-side"><h2>{t('Learn one thing now')}</h2><p>{at === 'read' ? t('Read this page, close it and write what you remember. This is how Noeos shows what you know and what you forgot.') : at === 'shut' ? t('Write what is left in your head. No looking.') : back === 5 ? t('You remembered all five. On your own page, Noeos would ask you again tomorrow.') : t('Read again only what is missing.')}</p></div>
    <div className="stage"><div className="try-book"><div className="try-page" inert={at === 'shut'}>{at === 'open' ? <ul className="compare-lite">{got.map((g) => <li key={g.id} className={g.c}><b>{g.c === 'back' ? t('Came back') : g.c === 'partly' ? t('Partly') : t('Missing')}</b><span>{t(g.text)}</span></li>)}</ul> : <div className="try-text"><h3>{t('Why do we forget what we read?')}</h3>{story.map((i) => <p key={i.id}>{t(i.text)}</p>)}</div>}
      <div className="try-do">{at === 'read' ? <button className="btn" onClick={() => setAt('shut')}><Icon name="shut" />{t('Close the book')}</button> : <><button className="btn pale" onClick={() => { setWrote(''); setAt('read'); }}>{t('Read it again')}</button><A className="btn" href="/new">{t('Do this with my own book')}</A></>}</div></div>
      <div className={`cover${at === 'shut' ? '' : ' open'} static`} inert={at !== 'shut'}><div className="cover-in"><h3>{t('What do you remember?')}</h3><Grow value={wrote} onText={setWrote} focus={at === 'shut'} aria-label={t('What you remember from the page')} placeholder={t('I remember that…')} /><div className="cover-do"><button className="btn" disabled={!wrote.trim()} onClick={() => setAt('open')}>{t('Open the book')}</button></div></div></div></div></div></section>;
}

const stages = [
  { name: 'Met', full: .1, say: 'You read it. That is where most people stop.' },
  { name: 'Recalled', full: .5, say: 'You said it with the book closed, on two different days.' },
  { name: 'Used', full: .78, say: 'You solved something you had never seen before.' },
  { name: 'Explained', full: 1, say: 'You made it clear to somebody else, with nothing left out.' },
];
function Fill() {
  const [n, setN] = useState(1), rooms = useMemo(() => Array.from({ length: 11 }, (_, i) => ({ id: `f${i}`, full: Math.min(1, Math.max(.06, stages[n].full + [0, -.05, .04, -.16, .02, -.08, .05, -.2, -.02, .03, -.1][i])) })), [n]);
  return <section className="fill"><h2>{t('You always see what you really know')}</h2><div className="fill-card"><Depth rooms={rooms} label={t(stages[n].name)} /><div className="fill-pick" role="radiogroup" aria-label={t('Stages')}>{stages.map((s, i) => <button key={s.name} role="radio" aria-checked={i === n} onClick={() => setN(i)}>{t(s.name)}</button>)}</div><p aria-live="polite">{t(stages[n].say)}</p></div></section>;
}

export function Live({ tool, data, from = first }: { tool: string; data?: Record<string, any>; from?: Tool[] }) { const x = from.find((y) => y.id === tool), [d, set] = useState(() => data ?? x?.make() ?? {}); return x ? <article className={`live ${tool}`}><header><h3>{t(x.name)}</h3><p>{t(x.what)}</p></header><div className="tool"><x.View data={d} set={set} proof={() => {}} /></div></article> : null; }

const tries: [string, string, number][] = [['maths.quadratic', 'Algebra', 2], ['maths.derivative', 'Calculus', 2], ['tr.case', 'Turkish', 1], ['en.conditional', 'English', 2]];
const Ask = lazy(() => import('../tools/work-ask').then((m) => ({ default: m.Ask })));
/** A real problem, made when somebody gets here and checked by the same rules as on the desk. */
function Never() {
  const box = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [p, setP] = useState<Problem>(), [n, setN] = useState(0), [near, setNear] = useState(false);
  const next = async (i: number) => { try { const { kindOf } = await import('../kinds'); setP((await kindOf(tries[i][0])).make(Math.random, tries[i][2])); setN((x) => x + 1); } catch { setP(undefined); } };
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); o.disconnect(); } }, { rootMargin: '600px' }); o.observe(box.current!); return () => o.disconnect(); }, []);
  useEffect(() => { if (near) void next(at); }, [at, near]);
  return <section className="never"><div className="never-say"><h2>{t('Problems that never run out')}</h2><p>{t('Each one is made on the spot. When you slip, you hear which slip it was.')}</p><div className="seg" role="group" aria-label={t('Subject')}>{tries.map(([k, name], i) => <button key={k} aria-pressed={i === at} onClick={() => setAt(i)}>{t(name)}</button>)}</div></div>
    <div className="never-card" ref={box}>{p && <Suspense><Ask key={n} problem={p} onDone={() => {}} next={{ says: t('Another one'), go: () => void next(at) }} /></Suspense>}</div></section>;
}

const partners: { name: string; what: string; lines: [string, string, string]; fix?: [string, string, string] }[] = [
  { name: 'A tutor who only asks', what: 'You find it yourself. The answer is never said for you.', lines: ['You say thick magma explodes. Where does the force come from?', 'From the gas in it.', 'And why can’t the gas get out of thick magma, when it can from thin?'] },
  { name: 'Someone you teach', what: 'They don’t understand it yet. Explain until they do.', lines: ['So a fraction with a bigger bottom is bigger, right?', 'No. The bottom says into how many pieces it is cut.', 'Oh. Then a third is more than a quarter?'] },
  { name: 'Someone who disagrees', what: 'They attack your weakest point. Defend it.', lines: ['Learning dates is pointless. Everybody has a phone.', 'Without them I can’t see what led to what.', 'For that you need the order, not the day. Name one case where the day matters.'] },
  { name: 'An examiner', what: 'Six questions, from easy to hard. You hear how it went at the end.', lines: ['Does water always boil at 100 °C?', 'No, on a mountain it boils earlier.', 'Why? Use the word pressure.'] },
  { name: 'A language partner', what: 'A scene in the language you are learning, with your slips noted beside it.', lines: ['Guten Tag! Was möchten Sie trinken?', 'Ich möchte ein Kaffee.', 'Gern! Mit Milch?'], fix: ['ein Kaffee', 'einen Kaffee', 'It is der Kaffee, and here it is what you order.'] },
];
/** What AI is for here: somebody across the table. One short exchange with each of them. */
function Partners() {
  const [n, setN] = useState(0), p = partners[n], say = (x: string) => (p.fix ? x : t(x));
  return <section className="course partners"><h2>{t('Somebody to talk it through with')}</h2><p>{t('An AI that asks more than it tells. It speaks only when you want it to, and what it writes is always marked.')}</p>
    <div className="course-in"><div className="course-ways" role="radiogroup" aria-label={t('Who you can talk to')}>{partners.map((x, i) => <button key={x.name} role="radio" aria-checked={i === n} onClick={() => setN(i)}>{t(x.name)}</button>)}</div>
      <div className="course-sheet" key={n} aria-live="polite"><p>{t(p.what)}</p><ul className="talked"><li>{say(p.lines[0])}</li><li className="me">{say(p.lines[1])}</li>{p.fix && <li className="fix"><s>{p.fix[0]}</s> <b>{p.fix[1]}</b><span>{t(p.fix[2])}</span></li>}<li>{say(p.lines[2])}</li></ul></div></div></section>;
}

const Subjects = () => <section className="opens"><h2>{t('Open a whole subject')}</h2><p>{t('A map of what comes before what, explanations, and fresh problems. Yours to change.')}</p><ul>{packList.map((p) => <li key={p.id}><A href={`/new?pack=${p.file}`}>{t(p.name)}</A></li>)}</ul></section>;

export function Home() {
  const to = (p: string) => address(p, speaking());
  return <>
    <section className="hero"><Silk /><div className="hero-words"><h1>{t('A quiet place to learn anything')}</h1><p>{t('Bring a book, a video or a question. Noeos turns it into lessons, questions and practice.')}</p><Begin /></div><div className="hero-stage"><Show /></div></section>
    <Try />
    <Never />
    <section className="notes"><h2>{t('Notes keep what you wrote. Noeos finds out what you know.')}</h2><ul>{([['It remembers your mistakes', 'By their cause, not by the page. A mistake closes when you get two fresh problems right on different days.'], ['It counts forward to your day', 'You see what you will still know on the date, and which half hour today would change it most.'], ['It knows what stands on what', 'You miss a discriminant because the squares under it are shaky. So you start one step earlier.'], ['It asks when you are about to forget', 'Not before, when it is a waste, and not after, when it is a pity.']] as const).map(([a, b]) => <li key={a}><strong>{t(a)}</strong><span>{t(b)}</span></li>)}</ul><p>{t('All of it is worked out from your own answers, by rules you can follow. No AI needed.')}</p></section>
    <Fill />
    <Subjects />
    <Partners />
    <section className="live-shelf"><h2>{t('Everything within reach')}</h2><div className="live-grid"><Live tool="plot" data={{ text: 'ax² + bx + c', a: 1, b: -2, c: -1 }} /><Live tool="order" data={{ items: [t('Read one page'), t('Close the book'), t('Write what you remember'), t('Check what you missed')] }} /><Live tool="steps" data={{ title: t('x² + 6x + k = 0 has exactly one root'), steps: [t('One root means D = 0'), 'D = 36 − 4k', '36 − 4k = 0', 'k = 9'], hide: 2 }} /></div><p className="more"><A className="btn pale" href={to('/tools')}>{t('See every tool')}<Icon name="arrow" /></A><A className="btn pale" href={to('/ways')}>{t('See every way of learning')}<Icon name="arrow" /></A></p></section>
    <section className="end"><h2>{t('Start today')}</h2><Begin label={t('What will you start with?')} /><p>{t('Try the example without an account. Plans begin at {price} UZS for 30 days.', { price: money(NOEOS_PLANS[0].amount) })}</p></section>
  </>;
}
