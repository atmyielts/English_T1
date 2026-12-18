import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Compass } from 'lucide-react';
import { useI18n } from '../i18n';
import type { TodayCard, TodayPlan } from '../lib/platformClient';

const LABELS = {
  maths_questions: 'today.label.maths_questions',
  sat_module: 'today.label.sat_module',
  sat_half_mock: 'today.label.sat_half_mock',
  sat_tutor_session: 'today.label.sat_tutor_session',
} as const;

const useTodayText = () => {
  const { locale, t } = useI18n();
  const service = (track: TodayCard['track']) => t(`today.track.${track}`);
  return {
    t,
    service,
    title: (card: TodayCard): string => {
      if (card.kind === 'review') return t('today.reviewTitle');
      if (card.kind === 'start') return t('today.start', { service: service(card.track) });
      if (card.title) return card.title;
      return card.label in LABELS
        ? t(LABELS[card.label as keyof typeof LABELS], { count: card.count ?? 0 })
        : t('today.label.activity', { service: service(card.track) });
    },
    due: (value: string | null | undefined): string => {
      const date = value ? new Date(value) : null;
      if (!date || Number.isNaN(date.getTime())) return t('today.noDeadline');
      // Browsers ship no Uzbek month names and print "M12", so Uzbek uses the local 18.12, 20:00.
      return locale === 'uz'
        ? new Intl.DateTimeFormat('ru', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date)
        : new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
    },
    reviewCount: (count: number): string => count > 99 ? t('today.reviewMany') : t('today.reviewCount', { count }),
  };
};

/** Inside the Telegram Mini App a plain link would replace the app, so links go to Telegram's own browser. */
type OpenLink = (href: string) => void;
const linkProps = (href: string, onOpen?: OpenLink) => ({
  href,
  onClick: onOpen ? (event: React.MouseEvent) => { event.preventDefault(); onOpen(href); } : undefined,
});

const TodayRow: React.FC<{ card: TodayCard; onOpen?: OpenLink }> = ({ card, onOpen }) => {
  const { t, service, title, due, reviewCount } = useTodayText();
  const name = title(card);
  const urgent = card.reason === 'homework_overdue' || card.reason === 'homework_today';
  const details = card.kind === 'homework'
    ? [card.context, due(card.due_at)]
    : card.kind === 'review' ? [reviewCount(card.count ?? 0)] : [];

  return (
    <li className={`student-today__row${card.done ? ' is-done' : ''}${urgent ? ' is-urgent' : ''}`}>
      <span className="student-today__mark" aria-hidden>{card.done ? <Check size={16} /> : null}</span>
      <div className="student-today__copy">
        <small><b>{service(card.track)}</b><span>{t(`today.reason.${card.reason}`)}</span></small>
        <h3>{name}</h3>
        {details.filter(Boolean).length ? <p>{details.filter(Boolean).join(' · ')}</p> : null}
        {card.parts && card.parts.length > 1 ? (
          <div className="student-today__parts">
            {card.parts.map((part) => (
              <a key={part.track} {...linkProps(part.href, onOpen)}>{service(part.track)} <b>{part.count > 99 ? '99+' : part.count}</b></a>
            ))}
          </div>
        ) : null}
      </div>
      <span className="student-today__minutes">{card.done ? t('today.taskDone') : t('today.minutes', { minutes: card.minutes })}</span>
      <a className="student-center__round-action" {...linkProps(card.href, onOpen)} aria-label={t(card.kind === 'start' ? 'today.startTask' : 'today.openTask', { title: name })}>
        <ArrowRight size={18} aria-hidden />
      </a>
    </li>
  );
};

/** One list for the day across every service. The server chooses the cards; this only shows them. */
export const TodayPanel: React.FC<{ plan: TodayPlan; onOpen?: OpenLink }> = ({ plan, onOpen }) => {
  const { t, service, title, due } = useTodayText();
  const total = plan.cards.length;
  const finished = total > 0 && plan.done_count === total;

  return (
    <section className="student-center__today student-today" id="today" aria-labelledby="today-title">
      <div className="student-center__section-heading">
        <div>
          <span>{t('today.eyebrow')}</span>
          <h2 id="today-title">{t('today.title', { minutes: plan.minutes })}</h2>
        </div>
        {total ? <p>{t('today.done', { done: plan.done_count, total })}</p> : null}
      </div>

      {plan.exams.length ? (
        <ul className="student-today__exams">
          {plan.exams.map((exam) => (
            <li key={exam.track}>{exam.days === 0
              ? t('today.examToday', { service: service(exam.track) })
              : t('today.examDays', { service: service(exam.track), days: exam.days })}</li>
          ))}
        </ul>
      ) : null}

      {finished ? <p className="student-today__finished"><CheckCircle2 size={20} aria-hidden /> {t('today.allDone')}</p> : null}

      {total ? <ol className="student-today__list">{plan.cards.map((card) => <TodayRow card={card} key={card.id} onOpen={onOpen} />)}</ol> : (
        <div className="student-center__empty">
          <Compass size={28} aria-hidden />
          <div><h3>{t('today.emptyTitle')}</h3><p>{t('today.emptyBody')}</p></div>
          {onOpen
            ? <a {...linkProps(`${window.location.origin}/plans`, onOpen)}>{t('today.emptyAction')}</a>
            : <Link to="/plans">{t('today.emptyAction')}</Link>}
        </div>
      )}

      {plan.unavailable.length ? (
        <p className="student-today__note" role="status">{t('today.unavailable', { services: plan.unavailable.map(service).join(', ') })}</p>
      ) : null}

      {plan.later.length ? (
        <details className="student-today__later">
          <summary>{t('today.later')} ({plan.later.length})</summary>
          <ul>
            {plan.later.map((card) => (
              <li key={card.id}><a {...linkProps(card.href, onOpen)}><b>{title(card)}</b><span>{[card.context, due(card.due_at)].filter(Boolean).join(' · ')}</span></a></li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
};
