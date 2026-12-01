import { curriculumOutcomes } from './english-curriculum.ts';
import { intensiveLevels, sessionMinutes, type IntensiveLevel, type IntensiveSkill, type UnitOverview } from './english-intensive.ts';

export const guidedSkills = ['reading', 'grammar', 'vocabulary', 'writing', 'speaking', 'immersion'] as const;
type GuidedSkill = typeof guidedSkills[number];
export const nativeGuidedTypes = ['reading.article', 'grammar.unit', 'vocabulary.deck', 'writing.prompt', 'speaking.prompt', 'immersion.mission'];
export const guidedTargetMinutes = 72 * 60;

export type PlanActivity = {
  id: string; href: string; title: string; skill: GuidedSkill | 'listening'; level: IntensiveLevel;
  minutes: number; state: 'done' | 'ready' | 'locked' | 'coming-soon';
};
export type NativeGuidedItem = {
  id: string; source_ref: string; title: string; service_key: string; cefr_level: IntensiveLevel; estimated_minutes: number;
};
export type GuidedProject = { key: string; title: string; level: IntensiveLevel; minutes: number; track: 'work' | 'study' | 'everyday' };
export type GuidedWeek = {
  key: string; title: string; description: string; activities: PlanActivity[];
  project: (GuidedProject & { state: PlanActivity['state'] }) | null;
};
export type GuidedPlan = {
  level: IntensiveLevel; weeks: GuidedWeek[]; today: PlanActivity[]; dailyMinutes: number;
  skillLevels: Partial<Record<GuidedSkill, IntensiveLevel>>;
  catalogue: Record<GuidedSkill | 'listening', { ready: number; comingSoon: number; minutes: number }>;
  availableMinutes: number; plannedMinutes: number;
};

export const safeGuidedSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const includesSkill = (x: string): x is GuidedSkill => (guidedSkills as readonly string[]).includes(x);

export function buildGuidedPlan(input: {
  level: IntensiveLevel; units: UnitOverview[]; native: NativeGuidedItem[]; projects: GuidedProject[];
  complete: Set<string>; unlocked: Set<IntensiveSkill>; skillLevels: GuidedPlan['skillLevels']; dailyMinutes: number;
  focus?: GuidedSkill | null;
}): GuidedPlan {
  const { level, complete, unlocked, skillLevels } = input;
  const state = (id: string, skill: IntensiveSkill) => complete.has(id) ? 'done' : unlocked.has(skill) ? 'ready' : 'locked';
  const anchor = new Map(curriculumOutcomes[level].map((outcome, index) => [outcome.unit, index]));
  const units = input.units.filter((unit) => unit.level === level && safeGuidedSlug.test(unit.slug))
    .sort((a, b) => (anchor.get(a.slug) ?? 99) - (anchor.get(b.slug) ?? 99));
  const weeks: GuidedWeek[] = units.map((unit) => ({
    key: unit.slug, title: unit.title, description: unit.summary, project: null,
    activities: [...guidedSkills, 'listening' as const].map((skill) => {
      const id = `intensive/${unit.slug}/${skill}`;
      return { id, title: unit.title, href: `/${id}`, skill, level, minutes: sessionMinutes(skill),
        state: skill === 'listening' && !unit.listening_ready ? 'coming-soon' : state(id, skill) };
    }),
  }));

  const nativeBySkill = new Map<GuidedSkill, PlanActivity[]>(guidedSkills.map((skill) => [skill, []]));
  const seen = new Set<string>();
  for (const item of input.native) {
    const skill = item.service_key;
    if (!includesSkill(skill) || !safeGuidedSlug.test(item.source_ref) || seen.has(`${skill}/${item.source_ref}`) ||
        !Number.isFinite(item.estimated_minutes) || item.estimated_minutes <= 0) continue;
    const path = `${skill}/${item.source_ref}`;
    seen.add(path);
    const id = `native/${item.id}`;
    nativeBySkill.get(skill)!.push({ id, href: `/${path}`, title: item.title, skill, level: item.cefr_level,
      minutes: item.estimated_minutes, state: state(id, skill) });
  }
  for (const [offset, skill] of guidedSkills.entries()) {
    const bucket = nativeBySkill.get(skill)!.filter((task) => task.level === level);
    if (!weeks.length) continue;
    bucket.forEach((task, index) => weeks[(index + offset) % weeks.length]!.activities.push(task));
  }
  const projects = input.projects.filter((project) => project.level === level);
  if (weeks.length) projects.forEach((project, i) => {
    if (i >= weeks.length) return;
    weeks[Math.floor(i * weeks.length / projects.length)]!.project = {
      ...project, state: state(`project/${project.key}`, 'immersion'),
    };
  });

  const dailyMinutes = Math.min(240, Math.max(5, Math.round(input.dailyMinutes) || 60));
  const current = weeks.find((week) => week.activities.some((activity) => activity.state === 'ready'));
  const rank = (skill: string) => {
    const measured = skillLevels[skill as GuidedSkill];
    return measured ? intensiveLevels.indexOf(measured) : intensiveLevels.indexOf(level);
  };
  const today: PlanActivity[] = [];
  const alternates: PlanActivity[] = [];
  let total = 0;
  for (const skill of [...guidedSkills].sort((a, b) =>
    Number(b === input.focus) - Number(a === input.focus) || rank(a) - rank(b))) {
    if (!unlocked.has(skill)) continue;
    const target = skillLevels[skill] ?? level;
    const native = nativeBySkill.get(skill)!;
    const choices = [...(target === level ? [] : native.filter((item) => item.level === target)),
      ...(current?.activities.filter((item) => item.skill === skill) ?? []),
      ...native.filter((item) => item.level === level)].filter((item) => item.state === 'ready');
    alternates.push(...choices);
    const task = choices.find((item) => total + item.minutes <= dailyMinutes);
    if (!task) continue;
    today.push(task);
    total += task.minutes;
  }
  if (!today.length && alternates.length) today.push(alternates.sort((a, b) => a.minutes - b.minutes)[0]!);

  const catalogue = Object.fromEntries([...guidedSkills, 'listening'].map((skill) => [skill, {
    ready: 0, comingSoon: 0, minutes: 0,
  }])) as GuidedPlan['catalogue'];
  for (const activity of weeks.flatMap((week) => week.activities)) {
    const bucket = catalogue[activity.skill];
    if (activity.state === 'coming-soon') bucket.comingSoon++;
    else {
      bucket.ready++;
      bucket.minutes += activity.minutes;
    }
  }
  for (const project of projects.slice(0, weeks.length)) {
    catalogue.immersion.ready++;
    catalogue.immersion.minutes += project.minutes;
  }
  const plannedMinutes = Object.values(catalogue).reduce((sum, item) => sum + item.minutes, 0);
  const availableMinutes = weeks.reduce((sum, week) => sum + week.activities.reduce((subtotal, activity) =>
    subtotal + (activity.state === 'done' || activity.state === 'ready' ? activity.minutes : 0), 0) +
    (week.project && week.project.state !== 'locked' ? week.project.minutes : 0), 0);
  return { level, weeks, today, dailyMinutes, skillLevels, catalogue, availableMinutes, plannedMinutes };
}
