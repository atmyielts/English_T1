import { useMemo, useState } from 'react';
import { Icon, Over } from '../parts';
import { t, weekday } from '../say';
import { change, type Habits, type Space } from '../store';
import { Num, Pick, Switch } from './Fields';
import { among, habits } from './plan';

type What = Pick_<'from' | 'ideas' | 'page'>; type Pick_<K extends keyof Habits> = { [k in K]?: Habits[k] };
/** What goes in. The number beside each says how many ideas it would be. */
export function From({ s, value, plain, onValue }: { s: Space; value: What; /** What it is called when nothing is chosen. */ plain: string; onValue: (w: What) => void }) {
  const n = useMemo(() => ({ slips: among(s, { from: 'slips' }).length, fading: among(s, { from: 'fading' }).length }), [s.attempts, s.ideas]), pages = s.pages.filter((p) => among(s, { from: 'page', page: p.id }).length), now = value.from ?? 'plan', [q, setQ] = useState('');
  const all: [Habits['from'] | 'plan', string, number?][] = [['plan', plain], ...(plain === t('All ideas') ? [] : [['mixed', t('Mixed')] as [Habits['from'], string]]), ['slips', t('What slipped'), n.slips], ['fading', t('What is fading'), n.fading], ['ideas', t('Ideas I choose')], ...(pages.length ? [['page', t('One page')] as [Habits['from'], string]] : [])];
  const list = s.ideas.filter((i) => !q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())), had = value.ideas ?? [];
  return <><ul className="chips">{all.map(([k, name, many]) => <li key={k}><button aria-pressed={k === now} disabled={many === 0 && k !== now} onClick={() => onValue(k === 'plan' ? { from: undefined } : k === 'ideas' ? { from: k, ideas: had.length ? had : among(s, {}).slice(0, 3).map((i) => i.id) } : k === 'page' ? { from: k, page: pages.some((p) => p.id === value.page) ? value.page : pages[0].id } : { from: k as Habits['from'] })}>{name}{many !== undefined && <small>{many}</small>}</button></li>)}</ul>
    {now === 'ideas' && <div className="idea-pick">{s.ideas.length > 12 && <label><Icon name="find" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Find an idea')} placeholder={t('Find an idea')} /></label>}<ul>{list.map((i) => <li key={i.id}><label><input type="checkbox" checked={had.includes(i.id)} disabled={had.length === 1 && had[0] === i.id} onChange={() => onValue({ from: 'ideas', ideas: had.includes(i.id) ? had.filter((x) => x !== i.id) : [...had, i.id] })} /><span>{i.name || t('Unnamed idea')}</span></label></li>)}</ul></div>}
    {now === 'page' && <select className="page-pick" value={value.page} aria-label={t('One page')} onChange={(e) => onValue({ from: 'page', page: e.target.value })}>{pages.map((p) => <option key={p.id} value={p.id}>{p.title || t('No name yet')}</option>)}</select>}</>;
}

/** Somebody's own way of practising in this space. What they leave alone stays as Noeos does it. */
export function Options({ s, own, onClose }: { s: Space; /** The questions were not picked by hand, so how many and which can be chosen too. */ own: boolean; onClose: () => void }) {
  const h = habits(s), put = (x: Partial<Habits>) => change(s.id, (y) => { const n = Object.fromEntries(Object.entries({ ...habits(y), ...x }).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as Habits; return { practice: Object.keys(n).length ? n : undefined }; }), much = h.minutes ? 'minutes' : h.count ? 'count' : 'plan', planned = Math.max(1, Math.round(s.minutes / 2.5));
  return <Over className="drawer habits" label={t('Your way of practising')} onClose={onClose}><header><h2>{t('Your way of practising')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>
    {own && <><section><h3>{t('How much')}</h3><div className="much"><Pick label={t('How much')} value={much} onPick={(x) => put({ count: x === 'count' ? planned : undefined, minutes: x === 'minutes' ? s.minutes : undefined })} all={[['plan', t('As planned')], ['count', t('Questions')], ['minutes', t('Minutes')]]} />{much === 'count' ? <Num label={t('Number of questions')} value={h.count!} min={1} max={200} step={5} onValue={(count) => put({ count })} /> : much === 'minutes' ? <Num label={t('Minutes')} value={h.minutes!} min={1} max={240} step={5} onValue={(minutes) => put({ minutes })} /> : null}</div>{much === 'minutes' && <p className="soft">{t('A clock runs. When it is over you finish the question you are on.')}</p>}</section>
      <section><h3>{t('What goes in')}</h3><From s={s} value={h} plain={t('What comes back today')} onValue={put} /></section>
      <section><h3>{t('How you are asked')}</h3><Pick label={t('How you are asked')} value={h.how ?? 'fit'} onPick={(x) => put({ how: x === 'fit' ? undefined : x })} all={[['fit', t('As it fits')], ['recall', t('Recall')], ['use', t('Use')], ['explain', t('Explain')]]} /></section></>}
    <section><h3>{t('One that went wrong comes back')}</h3><Pick label={t('One that went wrong comes back')} value={h.back ?? 'end'} onPick={(x) => put({ back: x === 'end' ? undefined : x })} all={[['now', t('At once')], ['end', t('At the end')], ['tomorrow', t('Tomorrow')]]} /></section>
    <section><Switch on={h.hints !== false} label={t('Hints')} says={t('When they are off, you can still say that you don’t know.')} onTurn={(on) => put({ hints: on ? undefined : false })} /><Switch on={h.sure !== false} label={t('Ask me how sure I am')} onTurn={(on) => put({ sure: on ? undefined : false })} /></section>
    <p className="soft habits-foot">{t('Kept for this space. It counts from the next question on.')} {s.practice && <button className="btn clear small" onClick={() => change(s.id, () => ({ practice: undefined }))}>{t('Back to the usual way')}</button>}</p></Over>;
}

/** Days in the order of the language, Monday first. 5 January 2026 was a Monday. */
const week = () => [1, 2, 3, 4, 5, 6, 0].map((d) => { const at = new Date(2026, 0, 4 + (d || 7)); return { d, short: weekday(at, true), long: weekday(at) }; });
/** Any number of minutes a day, and the days that are free. */
export function Pace({ s }: { s: Space }) {
  const off = (Array.isArray(s.off) ? s.off : []).filter((d) => d >= 0 && d < 7);
  return <div className="pace"><div className="set"><span>{t('Minutes a day')}</span><Num label={t('Minutes a day')} value={s.minutes} min={1} max={600} step={5} onValue={(minutes) => change(s.id, () => ({ minutes }))} /></div>
    <div className="set"><span>{t('Days off')}</span><div className="week" role="group" aria-label={t('Days off')}>{week().map(({ d, short, long }) => <button key={d} aria-pressed={off.includes(d)} aria-label={long} disabled={off.length === 6 && !off.includes(d)} onClick={() => change(s.id, () => { const n = off.includes(d) ? off.filter((x) => x !== d) : [...off, d]; return { off: n.length ? n : undefined }; })}>{short}</button>)}</div></div></div>;
}
