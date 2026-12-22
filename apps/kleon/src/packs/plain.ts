// The newer job packs are written as plain lines, 'English | Русский | O‘zbekcha', and put
// together here, so every job gets the same complete set: two lessons with a short check after
// each, a conversation to practise, a test, an interview guide, an offer letter, the way through
// hiring, a plan for the first days and the vacancy itself. A line without all three languages
// stops the build's tests.
import * as make from './make.ts';
import { LETTER, Own, type T, w } from './make.ts';

export const l = (line: string): T => {
  const parts = line.split(' | ');
  if (parts.length !== 3 || parts.some((part) => !part.trim())) throw new Error(`Three languages, please: ${line}`);
  return parts as unknown as T;
};
const all = (lines: readonly string[]) => lines.map(l), mine = (line: string) => new Own(l(line));

export const page = (title: string) => make.page(l(title));
export const text = (line: string) => make.text(l(line));
export const warning = (line: string) => make.warning(l(line));
export const steps = (...lines: string[]) => make.steps(...all(lines));
export const cards = (...rows: [front: string, back: string][]) => make.cards(...rows.map(([front, back]) => [l(front), l(back)] as const));
export const compare = (good: string[], bad: string[]) => make.compare(all(good), all(bad));
export const check = (stem: string, choices: string[], right: number, why: string) => make.check(l(stem), all(choices), right, l(why));
export const ask = (stem: string) => make.ask(l(stem));
/** `right` is the place of the best reply, counted from 0. */
export const talk = (who: string, scene: string, turns: { says: string; right: number; why: string; replies: [reply: string, back: string][] }[], end: string) =>
  make.talk(l(who), l(scene), turns.map((turn) => ({ says: l(turn.says), right: turn.right, why: l(turn.why), replies: turn.replies.map(([reply, back]) => [l(reply), l(back)] as const) })), l(end));

/** Questions of one skill. The first choice is the right one; every test shuffles them. */
export const about = (skill: string) => ({
  one: (stem: string, choices: string[], why: string) => make.one(skill, l(stem), all(choices), l(why)),
  many: (stem: string, right: string[], wrong: string[], why: string) => make.many(skill, l(stem), all(right), all(wrong), l(why)),
  yes: (stem: string, value: boolean, why: string) => make.yes(skill, l(stem), value, l(why)),
  count: (stem: string, value: number, why: string) => make.count(skill, l(stem), value, l(why)),
  order: (stem: string, lines: string[], why: string) => make.order(skill, l(stem), all(lines), l(why)),
  scene: (stem: string, reactions: [score: number, text: string][], why: string) => make.scene(skill, l(stem), reactions.map(([score, line]) => [score, l(line)] as const), l(why)),
});

type Item = { kind: 'session' | 'document' | 'task' | 'checkin'; title: string; text?: string; day: number; at?: string; minutes: number };
export interface Job {
  id: string;
  name: string; // How staff lists call it.
  basics: { title: string; summary: string; outcomes: string[] };
  lessons: { title: string; minutes: number; blocks: unknown[]; quiz: string; practice: string }[];
  talk: { title: string; minutes: number; blocks: unknown[] };
  test: { title: string; minutes: number; skills: [skill: string, count: number, weight: number, pass: number][] };
  questions: unknown[];
  meet: { title: string; name: string; minutes: number; competencies: { id: string; name: string; weight: number; question: string; low: string; high: string }[] };
  days: { count: number; week: number[]; start: string; end: string; items: Item[] };
  vacancy: { title: string; summary: string; duties: string; hard: string; needs: [text: string, reason: string][] };
}
const GUIDE = 'Ask every person the same questions in the same order. Write your marks before you talk to each other. | Задавайте всем одни и те же вопросы в одном порядке. Поставьте оценки до того, как обсудите. | Hammaga bir xil savollarni bir xil tartibda bering. Muhokamadan oldin baholaringizni yozing.';
const named = (name: string, tail: string) => { const a = l(name), b = l(tail); return new Own([`${a[0]}: ${b[0]}`, `${a[1]}: ${b[1]}`, `${a[2]}: ${b[2]}`]); };

export function pack(job: Job) {
  const { basics, lessons, test, meet, days, vacancy } = job, title = w(l(basics.title)), tested = w(l(test.title));
  return {
    source: `Kleon: ${job.id} 1`,
    lessons: [...lessons.map((lesson, n) => ({ key: `lesson${n + 1}`, title: w(l(lesson.title)), minutes: lesson.minutes, blocks: lesson.blocks })), { key: 'talk', title: w(l(job.talk.title)), minutes: job.talk.minutes, blocks: job.talk.blocks }],
    questions: job.questions,
    tests: [{ key: 'ready', title: tested, minutes: test.minutes, review_margin: 10, skills: test.skills.map(([skill, count, weight, pass]) => ({ skill, count, weight, pass })) },
      ...lessons.map((lesson, n) => ({ key: `check${n + 1}`, title: w(l(lesson.quiz)), minutes: 3, review_margin: 0, skills: [{ skill: lesson.practice, count: 3, weight: 1, pass: 60 }] }))],
    courses: [{ key: 'basics', title, summary: w(l(basics.summary)), outcomes: all(basics.outcomes).map(w), certificate: true, valid_months: null, sections: [
      ...lessons.map((lesson, n) => ({ id: `s${n + 1}`, title: w(l(lesson.title)), items: [{ id: `l${n + 1}`, kind: 'lesson', ref: `lesson${n + 1}` }, { id: `q${n + 1}`, kind: 'quiz', ref: `check${n + 1}` }] })),
      { id: 's9', title: w(l(job.talk.title)), items: [{ id: 'l9', kind: 'lesson', ref: 'talk' }] }] }],
    interviews: [{ key: 'meet', name: mine(meet.name), minutes: meet.minutes, mode: 'onsite', guide: mine(GUIDE), competencies: meet.competencies.map((one) => ({ id: one.id, name: mine(one.name), weight: one.weight, question: mine(one.question), low: mine(one.low), high: mine(one.high) })) }],
    offers: [{ key: 'letter', name: named(job.name, 'offer | предложение | taklif'), body: LETTER, terms: { probation_months: 3 }, valid_days: 5 }],
    programmes: [
      { kind: 'hiring', name: named(job.name, 'choosing | отбор | tanlov'), duration_days: 8, items: [
        { id: 'course', kind: 'course', title, ref: 'basics', due_days: 2 }, { id: 'test', kind: 'test', title: tested, ref: 'ready', due_days: 3 }, { id: 'meet', kind: 'interview', title: w(l(meet.title)), ref: 'meet', due_days: 4 }] },
      { kind: 'onboarding', name: named(job.name, 'first days | первые дни | birinchi kunlar'), duration_days: days.count, work_days: days.week, day_start: days.start, day_end: days.end, items: [
        ...days.items.map((item, n) => ({ id: `d${n + 1}`, kind: item.kind, title: w(l(item.title)), ...(item.text ? { text: w(l(item.text)) } : {}), day: item.day, ...(item.at ? { start_time: item.at } : {}), minutes: item.minutes, ...(item.kind === 'document' ? {} : { signoff: true }) })),
        { id: 'talk1', kind: 'checkin', title: w(l('Ten minutes: how is it going? | Десять минут: как дела? | O‘n daqiqa: ishlar qalay?')), day: 2, minutes: 10, signoff: true },
        { id: 'again', kind: 'quiz', title: w(l('Do you still remember? | Ещё помните? | Hali esingizdami?')), ref: 'ready', day: 3, minutes: 20 },
        { id: 'talk2', kind: 'checkin', title: w(l('How the first days went | Итог первых дней | Birinchi kunlar yakuni')), day: days.count, minutes: 20, signoff: true }] }],
    vacancy: { title: mine(vacancy.title), about: { summary: w(l(vacancy.summary)), duties: w(l(vacancy.duties)), hard_parts: w(l(vacancy.hard)), pay_from: null, pay_to: null, requirements: vacancy.needs.map(([need, reason]) => ({ text: w(l(need)), reason: w(l(reason)) })) } },
  };
}
