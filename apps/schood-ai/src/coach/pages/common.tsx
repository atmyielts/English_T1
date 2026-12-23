import { useEffect, useState } from 'react';
import { Link2, LogIn } from 'lucide-react';
import { Button, ButtonLink, Card, signInUrl, useT } from '../../core/index.ts';
import { insideTelegram, onTelegramLink, openOutside, telegramLink } from '../telegram-session.ts';

// What a coach page shows to someone who is not signed in: on the web, sign in;
// inside Telegram, link the Schood account (one account for the web and every bot).

export function useTelegramLink() {
  const [state, setState] = useState(telegramLink());
  useEffect(() => onTelegramLink(() => setState(telegramLink())), []);
  return state;
}

export function SignedOut() {
  const t = useT(), link = useTelegramLink();
  if (insideTelegram()) {
    if (link.state === 'failed') return <Card><h2 className="m-0 font-display text-xl font-bold">{t('coach.signin.failedTitle')}</h2><p className="mb-0 text-sm text-gray-700">{t(link.code === 'session_unavailable' || link.code === 'session_not_allowed' ? 'coach.signin.useWeb' : 'coach.signin.failed')}</p></Card>;
    return <Card className="flex flex-col gap-3">
      <h2 className="m-0 font-display text-xl font-bold">{t('coach.link.title')}</h2>
      <p className="m-0 text-sm leading-6 text-gray-700">{t('coach.link.lead')}</p>
      {link.linkUrl && <Button onClick={() => openOutside(link.linkUrl!)} icon={<Link2 size={16} aria-hidden="true"/>}>{t('coach.link.open')}</Button>}
    </Card>;
  }
  return <Card className="flex flex-col gap-3">
    <h2 className="m-0 font-display text-xl font-bold">{t('coach.signin.title')}</h2>
    <p className="m-0 text-sm leading-6 text-gray-700">{t('coach.signin.lead')}</p>
    <div><ButtonLink href={signInUrl()}><LogIn size={16} aria-hidden="true"/>{t('coach.signin.button')}</ButtonLink></div>
  </Card>;
}
