import { causeName, changed, compare, live, taskUrl, untried, without, type Brought, type Change } from '../brought';
import { Icon } from '../parts';
import { dated, many, t } from '../say';
import { change, type Page, type Space } from '../store';
import type { Want } from './plan';
import './views.css';

export const when = (at: number) => dated(at, { year: true });
/** How often each cause was marked last time and this time. */
export const Changes = ({ before, causes }: { before: Brought; causes: Change[] }) => <section className="then-now"><h2>{t('Compared with last time')}</h2><p className="soft">{t('“{essay}”, {date}', { essay: before.title, date: when(before.made) })}</p><ul>{causes.map((c) => <li key={c.cause}><strong>{causeName(c.cause)}</strong><span>{changed(c)}</span></li>)}</ul><p className="soft">{t('English Writing marks the places that matter most, not every one. So “not seen” is a good sign and not yet a proof.')}</p></section>;

/** At the top of an essay's page: where it is from, the way back, and what is different from the essay before. */
export function FromWriting({ s, page, onRun }: { s: Space; page: Page; onRun: (w: Want) => void }) {
  const b = live(s).find((x) => x.page === page.id); if (!b) return null; const than = compare(s, b), url = taskUrl(b);
  return <section className="from-essay"><p className="soft">{t('From English Writing, {date}. This is a copy: what you change here stays here.', { date: when(b.made) })}</p>
    <div className="told-do">{!!b.items.length && <button className="btn aqua" onClick={() => onRun({ page: page.id })}>{t('Put your sentences right')}<Icon name="arrow" /></button>}{url && <a className="btn clear" href={url}>{t('Open the task')}</a>}</div>{than && <Changes {...than} />}</section>;
}

/** In the mistake book, under a name of its own: marked somewhere else, and nobody has tried it here yet. */
export function Marked({ s, onRun }: { s: Space; onRun: (w: Want) => void }) {
  const all = untried(s); if (!all.length) return null;
  return <section className="marked"><h2>{t('Marked in English Writing')}</h2><p className="soft">{t('You haven’t tried these here yet, so they don’t count as your mistakes in Noeos. Wrong about you? Remove it and it won’t come back.')}</p>
    <ul className="slips">{all.map((g) => <li key={g.cause}><div><strong>{causeName(g.cause)}</strong><span>{many(g.items.length, 'sentence', 'sentences')}</span></div><button className="btn pale small" onClick={() => onRun({ idea: g.idea })}>{t('Work on it')}</button>
      <details><summary>{t('What was marked')}</summary><ul>{g.items.map(({ q, from }) => <li key={q.id} className="mark"><div><p>{q.was}</p><p className="soft">{t('Suggested: {sentence}', { sentence: q.answer })}</p><p className="soft">{t('“{essay}”, {date}', { essay: from.title, date: when(from.made) })}</p></div><button className="btn clear small" onClick={() => change(s.id, (x) => without(x, q.id))}>{t('Remove')}</button></li>)}</ul></details></li>)}</ul></section>;
}
