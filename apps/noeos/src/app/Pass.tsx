import { useEffect, useRef } from 'react';
import { pull, signInUrl, useAccount } from '../account';
import { go } from '../go';
import { Icon, Over } from '../parts';
import { unask, usePass } from '../pass';
import { t } from '../say';
import { addSpace, useStore, waiting } from '../store';
import { release } from './essays';
import { Plans } from './Plans';
import './app.css';
import './room.css';
import './night.css';

const back = () => `${location.origin}/desk`;
/** For somebody who already has a plan and is told they don't. */
const Have = () => { const { user } = useAccount(); return user ? <button className="btn clear small" onClick={() => void pull()}>{t('I have paid, look again')}</button> : <a className="btn clear small" href={signInUrl()}>{t('I already have a plan, sign in')}</a>; };

/** Asked when somebody without a plan wants to add something, and what waited for the plan is put on the desk. */
export default function Pass() {
  const { open, asking, waiting: waits } = usePass(), { ready, owner } = useStore(), head = useRef<HTMLHeadingElement>(null);
  // It can open in the middle of a word. The heading takes the focus, so that the next space or Enter doesn’t press a button.
  useEffect(() => { if (asking) head.current?.focus(); }, [asking, open]);
  useEffect(() => { if (open && ready) void waiting().then((s) => { if (s && addSpace(s)) go(`/s/${s.id}`); }, () => {}); }, [open, ready]);
  // An essay from English Writing waits for its own person, not for whoever has a plan here.
  useEffect(() => { if (open && ready && owner) void release(owner).catch(() => {}); }, [open, ready, owner]);
  if (!asking || open !== false) return null;
  return <Over className="pass" label={t('Choose a plan')} onClose={unask}><header><div><h2 ref={head} tabIndex={-1}>{waits ? t('Your space is ready') : t('Go on with a plan')}</h2><p>{waits ? t('It waits on this device. Choose a plan and it is on your desk when you come back.') : t('Everything you made stays yours. You can open it, read it and download it at any time. To work on it, choose a plan.')}</p></div><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header><Plans back={back()} /><Have /></Over>;
}

/** On the desk of somebody without a plan. */
export const NoPlan = ({ own }: { own: boolean }) => <section className="desk-plans"><h2>{own ? t('Your work is here, and it stays yours') : t('Take a place')}</h2><p>{own ? t('You can open all of it, read it and download it. To go on working, choose a plan.') : t('Try the example first: everything in it works. When you want a desk of your own, choose a plan.')}</p><Plans back={back()} /><Have /></section>;
