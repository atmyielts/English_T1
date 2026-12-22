import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../parts';
import { t } from '../say';
import { bringTemplate, groups, useBriefsLater, type Brief, type Template } from '../templates';
import type { Way } from './frames';
import { groupsOf, ways } from './ways';

/** A template or an older way by its id. `undefined` while it comes, `null` when it couldn't. */
export function useTemplateSoon(id?: string): Template | null | undefined {
  const [x, set] = useState<{ id: string; it: Template | null }>();
  useEffect(() => { if (!id) return; let on = true; void bringTemplate(id).then((it) => { if (on) set({ id, it: it ?? null }); }, () => { if (on) set({ id, it: null }); }); return () => { on = false; }; }, [id]);
  return x && x.id === id ? x.it : undefined;
}
/** How long it takes. An hour that happens once has no minutes a day. */
export const lasts = (b: Brief) => (b.id === 'first-hour' ? b.length : t('{length}, {n} minutes a day', { length: b.length, n: b.minutes }));
export const matches = (q: string, ...x: string[]) => q.toLowerCase().split(/\s+/).every((w) => x.some((y) => y.toLowerCase().includes(w)));

/** Every template, and the ways made for one kind of subject after them. */
export function AllTemplates({ now, first = [], onPick, children }: { now?: string; first?: string[]; onPick: (id: string) => void; children?: ReactNode }) {
  const l = useBriefsLater(), [q, setQ] = useState(''), fits = (b: Brief) => matches(q, b.name, b.what, b.when, ...b.for), own = ways.filter((w) => !w.hidden && matches(q, t(w.name), t(w.what)));
  const row = (id: string, name: string, what: string, more?: string) => <li key={id} className={id === now ? 'first' : ''}><button onClick={() => onPick(id)} aria-current={id === now ? 'true' : undefined}><strong>{name}</strong><span>{what}</span>{more && <em>{more}</em>}</button></li>, brief = (b: Brief) => row(`t-${b.id}`, b.name, b.what, lasts(b));
  const best = first.flatMap((x) => l.filter((b) => b.id === x)), hits = l.filter(fits);
  return <><label className="shelf-find"><Icon name="find" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Find a template')} placeholder={t('An exam, a language, a book, a skill')} /></label>{children}
    {q ? <ul className="toolbox tall">{hits.map(brief)}</ul> : <>{!!best.length && <section><h3>{t('These fit here')}</h3><ul className="toolbox tall">{best.map(brief)}</ul></section>}{groups.map(([g, name]) => <section key={g}><h3>{t(name)}</h3><ul className="toolbox tall">{l.filter((b) => b.group === g && !best.includes(b)).map(brief)}</ul></section>)}</>}
    {!!own.length && <section><h3>{t('Made for one kind of subject')}</h3><ul className="toolbox">{(q ? own : groupsOf.flatMap((g) => own.filter((w) => w.group === g))).map((w: Way) => row(w.id, t(w.name), t(w.what)))}</ul></section>}
    {q && !hits.length && !own.length && <p className="soft">{t('No template speaks of that. Try a plainer word, or start with an empty page.')}</p>}</>;
}
/** One template before it is used: what happens in it, and the usual mistake. */
export function OneTemplate({ id, onBack, onUse, note }: { id: string; onBack: () => void; onUse: (x: Template | Way) => void; note?: string }) {
  const x = useTemplateSoon(id.startsWith('t-') ? id.slice(2) : undefined), way = ways.find((w) => w.id === id), it = x ?? way;
  if (!it) return <div className="one-template"><button className="btn clear small" onClick={onBack}><Icon name="back" />{t('All templates')}</button>{x === null && <p role="alert">{t('This template couldn’t be loaded. Check your connection and try again.')}</p>}</div>;
  return <div className="one-template"><button className="btn clear small" onClick={onBack}><Icon name="back" />{t('All templates')}</button><h3>{t(it.name)}</h3><p>{t(it.what)}</p><ol>{it.stages.map((s) => <li key={s.name}><strong>{t(s.name)}</strong><span>{t(s.do)}</span></li>)}</ol>{x && <p className="soft">{x.trap}</p>}{note && <p className="soft">{note}</p>}<button className="btn aqua" onClick={() => onUse(it)}>{t('Use it here')}</button></div>;
}
