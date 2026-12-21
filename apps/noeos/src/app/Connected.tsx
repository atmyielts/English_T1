import { useEffect, useState } from 'react';
import { connected } from '../ai';
import { A, go } from '../go';
import { t } from '../say';
import './room.css';
import './night.css';

/** Where OpenRouter sends somebody back after they allowed Noeos to use their account. */
export default function Connected() {
  const [bad, setBad] = useState<string>();
  useEffect(() => { let off = false; void connected().then((r) => { if (off) return; if (r.ok) go(r.back, { replace: true }); else setBad(r.back); }); return () => { off = true; }; }, []);
  return <main className="lost"><title>{t('Connecting | Noeos')}</title><h1>{bad ? t('The connection didn’t work') : t('Connecting your account')}</h1>{bad && <><p className="soft">{t('Nothing was changed. You can try again from your settings.')}</p><A className="btn" href={bad}>{t('Go back')}</A></>}</main>;
}
