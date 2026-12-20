// One real question, answered on the spot.
import React, { useState } from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
import { cx } from '../ui.tsx';

const QUESTIONS = [{ id: 'q1', right: 'b' }, { id: 'q2', right: 'a' }, { id: 'q3', right: 'a' }] as const;
const key = (text: string) => text as Key;

/** Without `only`, the visitor chooses one of the three jobs. */
export function Try({ only }: { only?: 0 | 1 | 2 }) {
  const { t } = useSpeak(), [at, setAt] = useState<number>(only ?? 0), [answer, setAnswer] = useState<'a' | 'b' | null>(null), question = QUESTIONS[at];
  return <section className="try" aria-labelledby="try-title" data-ground="tint">
    <div className="try-say"><h2 id="try-title" data-rise>{t('site.try')}</h2>{only === undefined && <p data-fade>{t('site.try.lead')}</p>}</div>
    <div className="try-box" data-fade>
      {only === undefined && <div className="try-jobs" role="group" aria-label={t('site.try')}>{QUESTIONS.map(({ id }, index) => <button key={id} type="button" aria-pressed={index === at} onClick={() => { setAt(index); setAnswer(null); }}>{t(key(`site.${id}.job`))}</button>)}</div>}
      <p className="try-q" key={question.id}>{t(key(`site.${question.id}.stem`))}</p>
      {(['a', 'b'] as const).map((option) => <button key={option} type="button" aria-pressed={answer === option} className={cx('option', answer && option === question.right && 'right', answer === option && option !== question.right && 'wrong')} onClick={() => setAnswer(option)}>{t(key(`site.${question.id}.${option}`))}</button>)}
      <p className="try-why" aria-live="polite">{answer && <span><strong>{t(answer === question.right ? 'site.try.right' : 'site.try.wrong')}</strong> {t(key(`site.${question.id}.why`))}</span>}</p>
    </div>
  </section>;
}
