// A short way to write starter packs in three languages at once, [English, Russian, Uzbek].
// What comes out is exactly what `library/import` accepts; the server checks it again.
export type T = readonly [en: string, ru: string, uz: string];
export type Locale = 'en' | 'ru' | 'uz';
export const w = ([en, ru, uz]: T) => ({ en, ru, uz });
const ids = 'abcdefghij';
const options = (rows: readonly T[]) => rows.map((row, index) => ({ id: ids[index], text: w(row) }));
const explain = (why?: T) => why ? { explain: w(why) } : {};

/** Questions. The first option is always the right one: every test shuffles them. */
export const one = (skill: string, stem: T, choices: readonly T[], why: T) => ({ skill, type: 'single_choice', item: { stem: w(stem), options: options(choices) }, answer: { correct: ['a'], ...explain(why) }, points: 1 });
export const many = (skill: string, stem: T, right: readonly T[], wrong: readonly T[], why: T) => ({ skill, type: 'multi_choice', item: { stem: w(stem), options: options([...right, ...wrong]) }, answer: { correct: right.map((_, index) => ids[index]), ...explain(why) }, points: 1 });
export const yes = (skill: string, stem: T, value: boolean, why: T) => ({ skill, type: 'true_false', item: { stem: w(stem) }, answer: { value, ...explain(why) }, points: 1 });
export const count = (skill: string, stem: T, value: number, why: T, unit?: string) => ({ skill, type: 'numeric', item: { stem: w(stem), ...(unit ? { unit } : {}) }, answer: { value, tolerance: 0, ...explain(why) }, points: 1 });
export const order = (skill: string, stem: T, steps: readonly T[], why: T) => ({ skill, type: 'ordering', item: { stem: w(stem), options: options(steps) }, answer: { order: steps.map((_, index) => ids[index]), ...explain(why) }, points: 1 });
/** A work situation: every reaction earns something from 0 to 100. */
export const scene = (skill: string, stem: T, reactions: readonly (readonly [number, T])[], why: T) => ({ skill, type: 'scenario', item: { stem: w(stem), options: options(reactions.map(([, text]) => text)) }, answer: { scores: Object.fromEntries(reactions.map(([score], index) => [ids[index], score])), ...explain(why) }, points: 1 });

/** Parts of a lesson. */
export const text = (line: T) => ({ type: 'text', text: w(line) });
export const warning = (line: T) => ({ type: 'warning', text: w(line) });
export const steps = (...lines: T[]) => ({ type: 'steps', items: lines.map(w) });
export const check = (stem: T, choices: readonly T[], right: number, why: T) => ({ type: 'check', stem: w(stem), options: options(choices), correct: ids[right], ...explain(why) });
/** A conversation. `right` says which reply is the best one, counted from 0. */
export const talk = (who: T, scene: T, turns: readonly { says: T; replies: readonly (readonly [reply: T, back: T])[]; right: number; why: T }[], end: T) => ({ type: 'talk', who: w(who), text: w(scene), end: w(end), turns: turns.map((turn, index) => ({ id: `t${index + 1}`, stem: w(turn.says), options: options(turn.replies.map(([reply]) => reply)), correct: ids[turn.right], back: Object.fromEntries(turn.replies.map(([, back], at) => [ids[at], w(back)])), ...explain(turn.why) })) });
/** Starts a new page of the lesson. */
export const page = (line: T) => ({ type: 'chapter', text: w(line) });
export const cards = (...rows: (readonly [front: T, back: T])[]) => ({ type: 'cards', items: rows.map(([front, back]) => ({ front: w(front), back: w(back) })) });
export const compare = (good: readonly T[], bad: readonly T[]) => ({ type: 'compare', good: good.map(w), bad: bad.map(w) });
/** Answered in their own words; people at the company read it. */
export const ask = (stem: T, required = false) => ({ type: 'ask', stem: w(stem), required });

/** Texts only staff read exist once, in the language of whoever adds the pack. */
export class Own { constructor(public line: T) {} }
export const own = (en: string, ru: string, uz: string) => new Own([en, ru, uz]);
export function inLanguage(pack: unknown, locale: Locale): unknown {
  if (pack instanceof Own) return pack.line[locale === 'en' ? 0 : locale === 'ru' ? 1 : 2];
  if (Array.isArray(pack)) return pack.map((entry) => inLanguage(entry, locale));
  return pack && typeof pack === 'object' ? Object.fromEntries(Object.entries(pack).map(([key, value]) => [key, inLanguage(value, locale)])) : pack;
}

export const LETTER = own(
  'Dear {name},\n\n{company} is glad to offer you the job of {position}.\n\nPay: {salary}\nFirst day: {start}\n\nPlease answer on this page. This letter is an offer, not an employment contract: we sign the contract with you separately, after the safety briefing.',
  'Здравствуйте, {name}!\n\n{company} рада предложить вам работу: {position}.\n\nОплата: {salary}\nПервый день: {start}\n\nПожалуйста, ответьте на этой странице. Это письмо — предложение, а не трудовой договор: договор мы подпишем с вами отдельно, после инструктажа по безопасности.',
  'Hurmatli {name}!\n\n{company} sizga {position} ishini taklif qilishdan mamnun.\n\nMaosh: {salary}\nBirinchi kun: {start}\n\nIltimos, shu sahifada javob bering. Bu xat taklif, mehnat shartnomasi emas: shartnomani xavfsizlik yo‘riqnomasidan keyin alohida imzolaymiz.');
