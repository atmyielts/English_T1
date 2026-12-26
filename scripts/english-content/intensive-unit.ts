// An authored intensive lesson may keep study steps in its summary as "Reading: ..." paragraphs.
// Learners see them in the study plan, so they move from the summary to the guide before publishing.
import { intensiveSkills, type IntensiveSkill, type Unit } from '../../supabase/functions/_shared/english-intensive.ts';

export const splitGuide = (unit: Unit): Unit => {
  const intro: string[] = [];
  const guide = { ...unit.guide };
  for (const paragraph of unit.summary.split(/\r?\n\s*\r?\n/)) {
    const prefix = paragraph.match(/^([a-z]+)(?:\s+\(when available\))?:\s+/i);
    const skill = prefix?.[1]?.toLowerCase() as IntensiveSkill | undefined;
    if (prefix && skill && intensiveSkills.includes(skill)) guide[skill] = paragraph.slice(prefix[0].length);
    else intro.push(paragraph);
  }
  return { ...unit, summary: intro.join('\n\n'), guide };
};
