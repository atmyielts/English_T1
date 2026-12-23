import { useEffect, useState, type ReactNode } from 'react';
import { signInUrl, useAccount } from '../account';
import { asked, causeName, compare, groups, holding, home, type Essay } from '../brought';
import { A, go } from '../go';
import { Brand, Icon } from '../parts';
import { usePass } from '../pass';
import { many, t } from '../say';
import { useStore } from '../store';
import { Changes, when } from './Brought';
import { keep, load, show, wait } from './essays';
import './app.css';
import './room.css';
import './night.css';

const Say = ({ title, children }: { title: string; children: ReactNode }) => <main className="lost" aria-live="polite"><title>{`${title} | Noeos`}</title><meta name="robots" content="noindex" /><h1>{title}</h1>{children}</main>;
const Desk = () => <A className="btn pale" href="/desk">{t('Go to your desk')}</A>;

/** Where “Take to Noeos” leads: a checked essay is shown the way it would arrive, and nothing is kept before somebody says so. */
export default function Take() {
  const { user, email, offline } = useAccount(), { spaces, ready, owner } = useStore(), { open } = usePass(), ref = asked(location.search), [tries, setTries] = useState(0), [got, setGot] = useState<{ who: string; essay: Essay | null } | 'bad'>();
  // Somebody else signs in: what was on the screen belongs to the person before.
  useEffect(() => { setGot(undefined); if (!user || !ref) return; let off = false; load(ref, user).then((essay) => { if (!off) setGot({ who: user, essay }); }, () => { if (!off) setGot('bad'); }); return () => { off = true; }; }, [user, ref, tries]);
  if (!ref) return <Say title={t('This link isn’t complete')}><p className="soft">{t('Open your essay in English Writing and press “Take to Noeos” there.')}</p><Desk /></Say>;
  if (user === '') return <Say title={t('Sign in to see your essay')}><p className="soft">{t('Use the account you wrote it with. You come back to this page.')}</p><a className="btn aqua" href={signInUrl()}>{t('Sign in')}</a></Say>;
  if (got === 'bad' || (user === undefined && ready)) return <Say title={t('This couldn’t be opened')}><p className="soft">{t('Check your connection and try again.')}</p><button className="btn" onClick={() => (user === undefined ? location.reload() : setTries(tries + 1))}>{t('Try again')}</button></Say>;
  if (!user || !got || got.who !== user || owner !== user) return <div className="opening" role="status" aria-label={t('Opening your essay')}><img src="/mark.svg" alt="" width="64" height="67" /></div>;
  const e = got.essay;
  if (!e) return <Say title={t('This essay isn’t in your account')}><p className="soft">{email ? t('You are signed in as {email}. If you wrote it with another account, sign in with that one.', { email }) : t('If you wrote it with another account, sign in with that one.')}</p><Desk /></Say>;
  if (holding(spaces, e.ref)) return <Say title={t('This essay is already in Noeos')}><p className="soft">{t('You took it before. It is where you left it.')}</p><button className="btn aqua" onClick={() => show(e.ref)}>{t('Open it')}</button></Say>;
  if (!e.marks.length) return <Say title={t('Nothing was marked here')}><p className="soft">{t('There are no corrections in this essay, so there is nothing to practise from it.')}</p><Desk /></Say>;

  const all = groups(e.marks), most = all[0].marks.length > (all[1]?.marks.length ?? 0) && all.length > 1, first = all[0].marks[0], s = home(spaces), than = s && compare(s, { ref: e.ref, made: e.made, items: e.marks });
  return <div className="start take-essay"><title>{`${t('Take your essay to Noeos')} | Noeos`}</title><meta name="robots" content="noindex" /><header className="desk-top"><A href="/desk" aria-label={t('Go to your desk')}><Brand /></A></header>
    <main><section className="start-sheet"><h1 className="start-title">{e.title || t('My essay')}</h1><p className="soft">{t('From English Writing, {date}', { date: when(e.made) })}</p>
      <p className="lead">{`${many(e.marks.length, 'correction', 'corrections')}, ${many(all.length, 'cause', 'causes')}.`}{most && ` ${t('Most of them: {cause}.', { cause: causeName(all[0].cause) })}`}</p>
      <ul className="given">{all.map((g) => <li key={g.cause}><strong>{causeName(g.cause)}</strong><ul>{g.marks.map((m) => <li key={m.id}><p>{m.was}</p><p className="soft">{t('Suggested: {sentence}', { sentence: m.better })}</p></li>)}</ul></li>)}</ul>{than && <Changes {...than} />}</section>
      <aside className="start-side"><div>{open === false
        ? <><h2>{t('Your first practice')}</h2><p>{t('Put your own sentence right:')}</p><blockquote>{first.was}</blockquote><p className="soft">{t('To practise in Noeos you need a plan. If you choose one, this essay waits for you on this device.')}</p><button className="btn aqua" onClick={() => void wait(e)}>{t('See the plans')}</button><button className="btn clear" onClick={() => go('/desk')}>{t('Not now')}</button></>
        : <><h2>{s ? t('It joins “{space}”', { space: s.title || t('My space') }) : t('It opens a space of its own')}</h2><ol className="list"><li>{t('Your essay, as it is today')}</li><li>{t('One idea for each cause')}</li><li>{t('Your own sentences, for you to put right')}</li></ol>{offline && <p className="soft">{t('Check your connection and try again.')}</p>}<button className="btn aqua" onClick={() => keep(e)}>{t('Keep it in Noeos')}<Icon name="arrow" /></button></>}</div></aside></main></div>;
}
