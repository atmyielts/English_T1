import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { inboxText } from '../components/Inbox';
import { useI18n, useT } from '../i18n';
import { getInbox, markInboxRead, setUnreadCount } from '../lib/glue';
import { useResource } from '../lib/useResource';
import { EmptyState, ErrorState, Loading, PageHeader, Panel } from '../ui/kit';
import '../components/glue.css';

/** /inbox: every notice in one place (level-ups, badges, streak, reviews, checks, reports, service notices). */
export const InboxPage = () => {
  const t = useT();
  const { date } = useI18n();
  const navigate = useNavigate();
  const inbox = useResource((signal) => getInbox(signal), []);
  const items = inbox.data?.items ?? [];
  const unread = inbox.data ? items.filter((item) => !item.read).length : 0;

  // Opening the inbox is reading it: the bell goes quiet at once, and the notices stay marked as new until the next visit.
  useEffect(() => {
    if (!unread) return;
    setUnreadCount(0);
    markInboxRead({ all: true }).catch(() => setUnreadCount(unread));
  }, [unread]);

  return (
    <>
      <PageHeader
        eyebrow={t('glue.inbox.eyebrow')}
        title={t('glue.inbox.title')}
        lead={t('glue.inbox.lead')}
      />
      <Panel>
        {inbox.loading && !inbox.data ? <Loading lines={5} /> : null}
        {inbox.error && !inbox.data ? <ErrorState error={inbox.error} onRetry={inbox.reload} /> : null}
        {inbox.data && !items.length ? (
          <EmptyState title={t('glue.inbox.empty.title')} body={t('glue.inbox.empty.body')} action={<Link className="en-button-quiet" to="/today">{t('nav.today')}</Link>} />
        ) : null}
        {items.length ? (
          <ul className="en-list en-inbox">
            {items.map((item) => {
              const text = inboxText(item, t);
              const content = (
                <>
                  <span className={`en-inbox-dot is-${item.kind}`} aria-hidden="true" />
                  <span className="en-item-main">
                    <strong>{text.title}</strong>
                    {text.body ? <span>{text.body}</span> : null}
                    <small className="hint">
                      {item.live ? t('glue.inbox.now') : date(item.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      {item.read ? null : <span className="visually-hidden"> · {t('glue.inbox.unread')}</span>}
                    </small>
                  </span>
                </>
              );
              return (
                <li key={item.id} className={item.read ? 'is-read' : 'is-unread'}>
                  {item.link ? (
                    <button type="button" className="en-item en-inbox-item" onClick={() => navigate(item.link!)}>{content}</button>
                  ) : (
                    <div className="en-item en-inbox-item">
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        <p className="hint" style={{ marginBottom: 0 }}>
          {t('glue.inbox.settingsHint')} <Link to="/settings#notifications">{t('glue.inbox.settingsLink')}</Link>
        </p>
      </Panel>
    </>
  );
};
