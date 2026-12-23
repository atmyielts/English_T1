import { useState } from 'react';
import { cloud, signInUrl, useAccount } from '../account';
import { Icon, Over } from '../parts';
import { t } from '../say';
import type { Space } from '../store';
import { live, shareable } from '../brought';
import { cards, markdown, names, save, share, whole } from './carry';

/** Share the course, take the work out, copy it, or let it go. */
export function Give({ s, onClose, onCopy, onDrop }: { s: Space; onClose: () => void; onCopy: () => void; onDrop: () => void }) {
  const { user } = useAccount(), [link, setLink] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), own = live(s).length > 0, nothing = own && !shareable(s).pages.length;
  const make = async () => { setBusy(true); setSaid(''); try { const l = await share(s); setLink(l); await navigator.clipboard?.writeText(l).then(() => setSaid(t('Copied. Send it to anyone.')), () => {}); } catch { setSaid(t('The link couldn’t be made. Check your connection and try again.')); } setBusy(false); };
  const stop = async () => { const slug = link.split('/').pop(); const { error } = await cloud()!.rpc('noeos_unshare', { p_slug: slug }); if (error) return setSaid(t('That didn’t work. Try again.')); setLink(''); setSaid(t('The link no longer opens.')); };
  return <Over className="drawer" label={t('Share or take out')} onClose={onClose}><header><h2>{t('Share or take out')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>
    <section className="give"><h3>{t('Give the course to somebody')}</h3><p>{t('They get their own copy of your pages, ideas and questions. Your answers, recordings and books stay with you.')}</p>{own && <p>{nothing ? t('Everything in this space comes from your own essays, so there is nothing here to give away.') : t('What you brought from English Writing stays with you too.')}</p>}
      {nothing ? null : user ? link ? <><p className="give-link"><input readOnly value={link} aria-label={t('The link')} onFocus={(e) => e.target.select()} /><button className="btn small" onClick={() => void navigator.clipboard.writeText(link).then(() => setSaid(t('Copied. Send it to anyone.')))}>{t('Copy')}</button></p><button className="btn clear small" onClick={() => void stop()}>{t('Close this link')}</button></> : <button className="btn aqua" disabled={busy} onClick={() => void make()}>{busy ? t('Making it') : t('Make a link')}</button> : <a className="btn aqua" href={signInUrl()}>{t('Sign in to make a link')}</a>}<p aria-live="polite" className="soft">{said}</p></section>
    <section className="give"><h3>{t('Take your work out')}</h3><p>{t('It is yours. These open in other apps, and the Noeos file brings everything back.')}</p><ul className="toolbox"><li><button onClick={() => save(`${names(s)}.md`, markdown(s), 'text/markdown')}><strong>Markdown</strong><span>{t('For Obsidian, Notion or any editor')}</span></button></li><li><button onClick={() => save(`${names(s)}.txt`, cards(s), 'text/plain')}><strong>{t('Cards for Anki')}</strong><span>{t('Every idea and question, front and back')}</span></button></li><li><button onClick={() => save(`${names(s)}.noeos`, whole(s), 'application/json')}><strong>{t('A Noeos file')}</strong><span>{t('Everything here, with books and answers, without recordings')}</span></button></li><li><button onClick={() => { onClose(); setTimeout(() => print(), 250); }}><strong>{t('Paper')}</strong><span>{t('Print this page')}</span></button></li></ul></section>
    <section className="give"><h3>{t('This space')}</h3><div className="told-do">{!nothing && <button className="btn pale" onClick={onCopy}>{t('Start it again as a copy')}</button>}<button className="btn clear" onClick={onDrop}>{t('Remove it')}</button></div></section></Over>;
}
