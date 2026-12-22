// One real question, answered on the spot.
import React, { useState } from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
import type { Words } from '../types.ts';
import { cx } from '../ui.tsx';

const QUESTIONS = [{ id: 'q1', right: 'b' }, { id: 'q2', right: 'a' }, { id: 'q3', right: 'a' }] as const;
const key = (text: string) => text as Key;

export interface PackQuestion { type: string; item: { stem: Words; options?: { id: string; text: Words }[] }; answer: { correct?: string[]; explain?: Words } }

/** Without `only` or `from`, the visitor chooses one of the three jobs. `from`: a question of a pack. */
export function Try({ only, from }: { only?: 0 | 1 | 2; from?: PackQuestion }) {
  const { t, say } = useSpeak(), [at, setAt] = useState<number>(only ?? 0), [answer, setAnswer] = useState<string | null>(null), site = QUESTIONS[at], one = only !== undefined || from !== undefined;
  // In a pack the right answer is written first, so here it is shown second.
  const [first, ...rest] = from?.item.options ?? [];
  const question = from ? { id: 'own', stem: say(from.item.stem), right: from.answer.correct?.[0], why: say(from.answer.explain ?? {}), options: [rest[0], first, ...rest.slice(1)].map((option) => [option.id, say(option.text)] as const) }
    : { id: site.id, stem: t(key(`site.${site.id}.stem`)), right: site.right as string, why: t(key(`site.${site.id}.why`)), options: (['a', 'b'] as const).map((option) => [option, t(key(`site.${site.id}.${option}`))] as const) };
  return <section className="try" aria-labelledby="try-title" data-ground="tint">
    <div className="try-say"><h2 id="try-title" data-rise>{t('site.try')}</h2>{!one && <p data-fade>{t('site.try.lead')}</p>}</div>
    <div className="try-box" data-fade>
      {!one && <div className="try-jobs" role="group" aria-label={t('site.try')}>{QUESTIONS.map(({ id }, index) => <button key={id} type="button" aria-pressed={index === at} onClick={() => { setAt(index); setAnswer(null); }}>{t(key(`site.${id}.job`))}</button>)}</div>}
      <p className="try-q" key={question.id}>{question.stem}</p>
      {question.options.map(([option, words]) => <button key={option} type="button" aria-pressed={answer === option} className={cx('option', answer && option === question.right && 'right', answer === option && option !== question.right && 'wrong')} onClick={() => setAnswer(option)}>{words}</button>)}
      <p className="try-why" aria-live="polite">{answer && <span><strong>{t(answer === question.right ? 'site.try.right' : 'site.try.wrong')}</strong> {question.why}</span>}</p>
    </div>
  </section>;
}
