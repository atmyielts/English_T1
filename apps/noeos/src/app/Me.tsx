import { useState } from 'react';
import { cloud, pull, signInUrl, signOut, useAccount } from '../account';
import { connect, setAi, useAi } from '../ai';
import { Icon, Over } from '../parts';
import { choose, look, setLook } from '../reader';
import { setLog } from './time';
import { dated, many, speaking, t, type Locale } from '../say';
import { getState, useStore } from '../store';
import { save, whole } from './carry';
import { Circle } from './Circle';
import { called, mb, Plans } from './Plans';

/** One line that says where the work is right now. */
export function Safe() {
  const { user, offline, saved } = useAccount(), { kept, spaces } = useStore();
  if (user === undefined) return null; const wait = spaces.some((s) => kept[s.id] === 'saving');
  return <span className="soft">{!user ? t('Kept on this device') : offline ? t('Kept here, saved when you are online') : wait || !saved ? t('Saving') : spaces.some((s) => kept[s.id] === 'full') ? t('Some spaces are on this device only') : t('Saved in your account')}</span>;
}

export function Me({ onClose }: { onClose: () => void }) {
  const { user, name, email, me } = useAccount(), { spaces } = useStore(), [night, setNight] = useState(look()), [sure, setSure] = useState(false), [said, setSaid] = useState(''), ai = useAi();
  const forget = async () => { const { error } = await cloud()!.rpc('noeos_forget'); if (error) return setSaid(t('That didn’t work. Try again.')); setLog((l) => l.filter((x) => !spaces.some((y) => y.id === x.space))); indexedDB.deleteDatabase(`noeos-${user}`); await cloud()!.auth.signOut({ scope: 'local' }); location.assign('/'); };
  return <Over className="drawer me" label={t('You and Noeos')} onClose={onClose}><header><h2>{user ? name || email || t('Your account') : t('Your account')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>
    {user === undefined ? null : !user ? <section className="give"><p>{t('Everything you do is kept on this device. Sign in with your Schood account and it is safe in your account too, on your phone and your computer.')}</p><a className="btn aqua" href={signInUrl()}>{t('Sign in with Schood')}</a></section>
      : <section className="give"><h3>{me && me.plan !== 'free' ? t('You have {plan}', { plan: called(me.plan) }) : t('You don’t have a plan yet')}</h3>{me ? <><p>{me.plan !== 'free' && me.until ? t('Until {date}. After that nothing is taken away: you can still open, read and download all of it.', { date: dated(new Date(me.until), { year: true }) }) : t('Everything you made can be opened, read and downloaded. To work on it, choose a plan.')}</p>
        {me.plan !== 'free' && <p className="soft">{t('In your account: {spaces}, {books} of books.', { spaces: many(me.spaces, 'space', 'spaces') + (me.limits.spaces ? ` / ${me.limits.spaces}` : ''), books: `${mb(me.bytes)} / ${mb(me.limits.bytes)}` })}</p>}<details className="plans-see"><summary className="btn pale small">{t('Compare the plans')}</summary><Plans back={location.href} now={me.guest ? 'free' : me.plan} /></details></> : <p className="soft">{t('Looking')}</p>}<button className="btn clear small" onClick={() => void pull()}>{t('Look for changes now')}</button></section>}
    {user && <Circle />}
    <section className="give"><h3>{t('Comfort')}</h3><div className="set"><span>{t('Language')}</span><div className="seg" role="group" aria-label={t('Language')}>{([['en', 'English'], ['ru', 'Русский'], ['uz', 'O‘zbekcha']] as [Locale, string][]).map(([l, n]) => <button key={l} aria-pressed={speaking() === l} onClick={() => void choose(l)}>{n}</button>)}</div></div>
      <div className="set"><span>{t('Light')}</span><div className="seg" role="group" aria-label={t('Light')}>{(['day', 'night', 'auto'] as const).map((x) => <button key={x} aria-pressed={night === x} onClick={() => { setLook(x); setNight(x); }}>{x === 'day' ? t('Day') : x === 'night' ? t('Night') : t('Like the device')}</button>)}</div></div>
      <p className="soft">{t('Ctrl K finds anything. Alt and an arrow moves a line. Ctrl Z takes back the last step.')}</p></section>
    <section className="give"><h3>{t('AI')}</h3><div className="set"><span>{t('Offer it')}</span><div className="seg" role="group" aria-label={t('Offer it')}><button aria-pressed={!ai.off} onClick={() => setAi({ off: false })}>{t('Yes')}</button><button aria-pressed={!!ai.off} onClick={() => setAi({ off: true })}>{t('No, hide it')}</button></div></div>
      {!ai.off && <><p>{ai.key ? t('Your own OpenRouter account answers. The connection is kept on this device only.') : t('Your plan has a share of AI for each day. For more, connect an account of your own at OpenRouter: Noeos then asks it directly, and uses only its free models.')}</p><button className="btn pale small" onClick={() => (ai.key ? setAi({ key: undefined }) : void connect())}>{ai.key ? t('Disconnect it') : t('Connect my own')}</button></>}</section>
    {!!spaces.length && <section className="give"><h3>{t('Your work')}</h3><button className="btn pale small" onClick={() => getState().spaces.forEach((s, i) => setTimeout(() => save(`${s.title || 'noeos'}.noeos`, whole(s), 'application/json'), i * 400))}>{t('Download all of it')}</button></section>}
    {user && <section className="give"><div className="told-do"><button className="btn clear small" onClick={() => void signOut().then(() => onClose())}>{t('Sign out')}</button><button className="btn clear small" onClick={() => setSure(!sure)}>{t('Delete everything in Noeos')}</button></div>{sure && <><p>{t('This removes every space, book and answer from your account and this device. Your Schood account stays. It can’t be undone.')}</p><button className="btn" onClick={() => void forget()}>{t('Yes, delete all of it')}</button></>}<p aria-live="polite">{said}</p></section>}
  </Over>;
}
