import { writingCriteria, type WritingReview } from '../../../../../supabase/functions/_shared/english-guided-rubric';
import { useT } from '../../i18n';
import type { CefrLevel } from '../../lib/skills';

const references: Record<CefrLevel, { brief: string; draft: string; revised: string; decisions: string[] }> = {
  A1: { brief: 'Tell Paulo when the bus leaves and where to meet.', draft: 'Bus at eight. Come there.',
    revised: 'Hi Paulo. The bus leaves at eight. Please meet me by the ticket office.',
    decisions: ['Give the place as well as the time.', 'Put the time first, then say where to meet.', 'A greeting and “please” suit a message to a friend.', 'Use “leaves” with the singular noun “bus”.'] },
  A2: { brief: 'Tell a neighbour about a parcel. Explain when they can pick it up and ask for a reply.',
    draft: 'I take your parcel yesterday. Come later and tell me.',
    revised: 'Hi Daria. I collected your parcel yesterday. You can pick it up after six this evening. Please text me when you’re on your way.',
    decisions: ['Name a usable collection time and the reply you need.', 'Introduce the parcel before giving collection instructions.', 'The request is friendly and clear.', 'Use the past form “collected” for the completed action.'] },
  B1: { brief: 'Tell a colleague the cover rota changed. Give the revised dates and agree how you’ll confirm.',
    draft: 'The rota is different now. I can cover early next week. Let me know.',
    revised: 'Hi Nina. I can cover Monday 12 and Tuesday 13 August. The new rota still has Friday open. Please confirm the two dates by Wednesday so I can update the shared calendar.',
    decisions: ['Identify the exact dates, remaining gap, and confirmation deadline.', 'Give the offer before the calendar action.', 'Avoid making the remaining shift sound agreed.', 'Keep singular and plural references clear when naming the two dates.'] },
  B2: { brief: 'Tell a volunteer group what to do after a collection pilot and why the evidence is provisional.',
    draft: 'The trial was successful, so we should use the new system. People liked it. It may have some problems.',
    revised: 'I recommend another two-week trial before changing the permanent rota. The new system reduced missed collections on weekdays, but Sunday data are incomplete. Keep the current Sunday rota and record missed pickups on both schedules during the extension.',
    decisions: ['Give a concrete interim recommendation and evidence condition.', 'Lead with the decision, then the basis and implementation step.', 'Use measured language about a provisional result.', 'Keep the comparison specific about the days covered.'] },
  C1: { brief: 'Correct a note that called a one-month parking restriction permanent. Give recipients a forwarding-ready update.',
    draft: 'The parking information was misleading. The situation is temporary and everyone should share this with others.',
    revised: 'Correction for staff and visitors. The west car park will close from 3 to 30 June while the drains are replaced. Existing permits remain valid at the east car park during that period. Please forward these dates in place of the earlier permanent-closure notice.',
    decisions: ['Bind the correction to exact dates and a practical alternative.', 'Make the notice understandable when read without the original.', 'Use direct institutional wording and take responsibility for the correction.', 'Make the reference “during that period” unambiguous.'] },
  C2: { brief: 'Revise a public index entry when the collection records one group’s view and other accounts remain unresolved.',
    draft: 'The committee was in favour and the opposing accounts have not been proven. We should treat the result as provisional.',
    revised: 'Surviving minutes record support among the members present at the April meeting. Later interviews disagree on how absent members viewed the proposal. The index records the meeting’s position while leaving wider committee support unresolved.',
    decisions: ['Limit the claim to what the source can establish.', 'Keep the source observation and the interpretive boundary in separate sentences.', 'Represent competing accounts without implying that one is discredited.', 'Make “wider support” refer to the committee beyond the people present.'] },
};

export function WritingAnchor({ level, open = false }: { level: CefrLevel; open?: boolean }) {
  const t = useT();
  const sample = references[level];
  return <details className="course-syllabus-week" open={open || undefined}>
    <summary>{t('pathway.writingAnchor')}</summary>
    <p lang="en">{sample.brief}</p>
    <div className="course-compare" lang="en">
      <div><strong>{t('course.before')}</strong><blockquote>{sample.draft}</blockquote></div>
      <div><strong>{t('course.after')}</strong><blockquote>{sample.revised}</blockquote></div>
    </div>
    <dl>{writingCriteria.map((criterion, index) => <div key={criterion}>
      <dt><b>{t(`pathway.criterion.${criterion}`)}</b></dt><dd lang="en">{sample.decisions[index]}</dd>
    </div>)}</dl>
  </details>;
}

export function WritingFeedback({ reviews }: { reviews: WritingReview[] }) {
  const t = useT();
  if (!reviews.length) return null;
  return <section className="course-feedback" aria-label={t('pathway.feedback')}>
    <h3>{t('pathway.feedback')}</h3>
    {reviews.map((review, index) => <div key={`${index}/${review.quote}`}>
      <p><strong>{t('pathway.reviewer', { count: index + 1 })}</strong></p>
      <blockquote lang="en">{review.quote}</blockquote><p lang="en">{review.note}</p>
      <ul>{writingCriteria.map((criterion) => <li key={criterion}>
        {t(`pathway.criterion.${criterion}`)} · {t(`pathway.rating.${review.scores[criterion]}`)}
      </li>)}</ul>
    </div>)}
  </section>;
}
