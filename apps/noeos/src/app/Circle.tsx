import { useEffect, useState } from 'react';
import { cloud, pull, signInUrl, useAccount } from '../account';
import { A } from '../go';
import { SITE } from '../address';
import { Icon } from '../parts';
import { PEOPLE } from '../plans';
import { t } from '../say';
import './room.css';
import './night.css';

type Said = { ok: boolean; reason?: 'plan' | 'closed' | 'own' | 'taken' | 'slow' };
const call = async (name: string, args: Record<string, unknown> = {}): Promise<Said | undefined> => { const c = cloud(); if (!c) return; const { data, error } = await c.rpc(name, args); return error ? undefined : data as Said; };

/** Together, in the account of whoever bought it: the link, and who is in. Or, for somebody who joined: how to leave. */
export function Circle() {
  const { me } = useAccount(), [said, setSaid] = useState(''), [busy, setBusy] = useState(false), c = me?.circle;
  const run = async (name: string, args?: Record<string, unknown>, done = '') => { setBusy(true); const r = await call(name, args); if (r?.ok) await pull(); setBusy(false); setSaid(r?.ok ? done : r?.reason === 'slow' ? t('That was a lot at once. Wait a little.') : t('That didn’t work. Try again.')); };
  if (me?.guest) return <section className="give"><h3>{t('Somebody shares Plus with you')}</h3><p>{t('They see the name you gave, and nothing of what you learn. If you leave, everything you made stays yours.')}</p><button className="btn pale small" disabled={busy} onClick={() => void run('noeos_circle_leave')}>{t('Leave')}</button><p aria-live="polite">{said}</p></section>;
  if (!c) return null; const link = c.code && `${typeof location === 'undefined' ? SITE : location.origin}/join/${c.code}`, room = PEOPLE - 1 - c.people.length;
  return <section className="give circle"><h3>{t('Your five places')}</h3><p>{room ? t('One is yours. Send the link to the people you want to learn with. Whoever opens it can take a free place, so send it only to them.') : t('All five places are taken.')}</p>
    {!!c.people.length && <ul>{c.people.map((p) => <li key={p.id}><span>{p.name}</span><button className="btn clear small" disabled={busy} aria-label={t('Take out {name}', { name: p.name })} onClick={() => void run('noeos_circle_leave', { p_id: p.id })}>{t('Take out')}</button></li>)}</ul>}
    {link ? <><div className="give-link"><input readOnly value={link} aria-label={t('The link to join')} onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => void navigator.clipboard.writeText(link).then(() => setSaid(t('Copied')), () => setSaid(t('Copy it from the field')))}>{t('Copy')}</button></div><button className="btn clear small" disabled={busy} onClick={() => void run('noeos_circle_link', { p_new: true }, t('The old link doesn’t work any more'))}>{t('Make a new link')}</button></> : <button className="btn" disabled={busy} onClick={() => void run('noeos_circle_link')}>{t('Make the link')}</button>}
    <p aria-live="polite">{said}</p></section>;
}

/** Where the link leads: somebody was given a place in a Together. */
export function Join({ code }: { code: string }) {
  const { user, name, me } = useAccount(), [mine, setMine] = useState<string>(), [state, setState] = useState<'' | 'busy' | 'in' | 'closed' | 'own' | 'taken' | 'slow' | 'failed'>(''), called = mine ?? name;
  useEffect(() => { document.documentElement.scrollTop = 0; }, []);
  const join = async () => { setState('busy'); const r = await call('noeos_circle_join', { p_code: code, p_name: called }); if (r?.ok) await pull(); setState(r?.ok ? 'in' : r?.reason === 'closed' || r?.reason === 'own' || r?.reason === 'taken' || r?.reason === 'slow' ? r.reason : 'failed'); };
  const why = { closed: t('This link doesn’t work any more. Ask for a new one.'), own: t('This is your own link. Send it to somebody else.'), taken: t('All places are taken.'), slow: t('That was a lot at once. Wait a little.'), failed: t('That didn’t work. Try again.') };
  return <main className="join"><title>{t('Join | Noeos')}</title><div>{state === 'in' ? <><h1>{t('You are in')}</h1><p>{t('You have Plus now, in an account of your own.')}</p><A className="btn" href="/desk">{t('Go to your desk')}<Icon name="arrow" /></A></>
    : <><h1>{t('Somebody saved you a place')}</h1><p>{t('They have Noeos Together: Plus for five people. You get any number of spaces, more room for books and more AI, in an account of your own. You pay nothing.')}</p>
      {user === undefined ? null : !user ? <a className="btn" href={signInUrl()}>{t('Sign in with Schood')}</a> : <form onSubmit={(e) => { e.preventDefault(); if (called.trim()) void join(); }}>{(me?.plan === 'pro' || me?.plan === 'together') && <p>{t('You already have a plan as big as this one. You don’t need this place.')}</p>}<label><span>{t('The name they will see')}</span><input value={called} maxLength={60} required autoComplete="name" onChange={(e) => setMine(e.target.value)} /></label><button className="btn" disabled={state === 'busy' || !called.trim()}>{t('Take the place')}</button></form>}
      <p className="small" aria-live="polite">{state && state !== 'busy' ? why[state] : t('They see this name, and nothing of what you learn. You can leave whenever you like.')}</p></>}</div></main>;
}
export default Join;
