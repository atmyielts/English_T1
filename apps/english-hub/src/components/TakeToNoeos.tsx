import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { noeosTakesEssays, takeToNoeosUrl } from '../lib/noeosLink';

/** Under the corrections of a checked essay: practise them in Noeos. Opens a new tab, so the feedback stays open here. */
export const TakeToNoeos = ({ attemptId }: { attemptId: string | null | undefined }) => {
  const { t, locale } = useI18n();
  const [ready, setReady] = useState(false);
  const href = takeToNoeosUrl(attemptId, locale);

  useEffect(() => {
    if (!href) return;
    let active = true;
    void noeosTakesEssays().then((takes) => { if (active) setReady(takes); });
    return () => { active = false; };
  }, [href]);

  if (!href || !ready) return null;
  return (
    <aside className="wr-noeos">
      <div>
        <strong>{t('writing.noeos.title')}</strong>
        <p>{t('writing.noeos.lead')}</p>
      </div>
      <a className="en-button-quiet" href={href} target="_blank" rel="noopener">{t('writing.noeos.take')}</a>
    </aside>
  );
};
