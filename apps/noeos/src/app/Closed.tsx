import { useMemo, useState } from 'react';
import { came, type Came } from '../find';
import { attempt, type Page, type Space } from '../store';
import { Grow } from '../parts';
import { t } from '../say';

/** The cover: it swings shut over the page, you write what is left in your head, and it opens on what came back. */
export function Closed({ space, page, onOpen }: { space: Space; page: Page; onOpen: () => void }) {
  const [wrote, setWrote] = useState(''), [open, setOpen] = useState(false), [fix, setFix] = useState<Record<string, Came>>({});
  const ideas = useMemo(() => { const on = page.blocks.flatMap((b) => (b.type === 'idea' ? [b.idea] : [])); return space.ideas.filter((i) => on.includes(i.id)); }, [page, space.ideas]);
  const got = ideas.map((i) => ({ i, c: fix[i.id] ?? came(i, wrote) })), back = got.filter((g) => g.c === 'back').length, turn: Record<Came, Came> = { back: 'missing', partly: 'back', missing: 'back' }, say: Record<Came, string> = { back: t('Came back'), partly: t('Partly'), missing: t('Missing') };
  const keep = () => { got.forEach((g) => attempt(space.id, { idea: g.i.id, kind: 'recall', right: g.c !== 'missing', helped: g.c === 'partly', said: wrote.slice(0, 1500) })); onOpen(); };
  return <div className={`cover${open ? ' open' : ''}`} role="dialog" aria-label={t('The book is closed')}>
    {!open ? <div className="cover-in"><h2>{t('{page}: what do you remember?', { page: page.title || t('This page') })}</h2><Grow focus value={wrote} onText={setWrote} aria-label={t('What you remember')} placeholder={t('Write it as it comes. Order and spelling don’t matter.')} /><div className="cover-do"><button className="btn" disabled={!wrote.trim()} onClick={() => setOpen(true)}>{t('Open the book')}</button><button className="btn clear" onClick={onOpen}>{t('Not now')}</button></div></div>
      : <div className="cover-in compare"><h2>{ideas.length ? (back === ideas.length ? t('All of it came back') : t('{some} of {all} came back', { some: back, all: ideas.length })) : t('Now read the page again and look for what you left out')}</h2>
        {!!ideas.length && <p>{t('I compare words, not meaning. If I got one wrong, press it.')}</p>}
        <ul>{got.map(({ i, c }) => <li key={i.id} className={c}><button onClick={() => setFix({ ...fix, [i.id]: turn[c] })} aria-label={t('{idea}: {how}. Press to change', { idea: i.name, how: say[c] })}><b>{say[c]}</b><span><strong>{i.name}</strong>{i.text}</span></button></li>)}</ul>
        <details><summary>{t('What you wrote')}</summary><p>{wrote}</p></details>
        <div className="cover-do"><button className="btn" onClick={keep}>{ideas.length ? t('Keep this and go on') : t('Back to the page')}</button></div></div>}
  </div>;
}
