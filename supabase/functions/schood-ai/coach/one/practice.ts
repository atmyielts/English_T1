import { escapeHtml, quoteFound, type AnyText, type OutButton } from '../../../../../packages/coach-packs/src/mod.ts';
import type { Chat } from './chat.ts';
import type { Feedback } from './lesson.ts';
import { ACTIVITIES, type Activity } from './state.ts';

// Ways to practise besides question and answer. The learner picks one from /practice (or
// asks for it in words); the model plays its part by these rules, and the feedback at the
// end may only quote what the learner really wrote.

export const RULES_OF: Record<Activity, string> = {
  role_play: 'You play the other person in a real situation of this subject (choose one that fits the current step and say who you are in the first message). Stay in the role: one to three short sentences, at most one question. If the subject is a language, play in that language at the learner\'s level. Correct only what blocks the meaning.',
  explain_back: 'The learner explains the idea of the current step to you as if you knew nothing about it. Listen, and ask one simple question where the explanation has a gap or a mistake. Do not explain it yourself before the end.',
  code: 'Give one small exercise with a clear example of input and expected output. When the learner sends code, read it line by line, name the line that has a problem and give a hint. You read code; you cannot run it. Never say you ran it and never present its output as something you saw.',
};
/** After this many messages the coach is asked to finish and give feedback. */
export const ACTIVITY_MAX = 10;
const NAMES: Record<Activity, AnyText> = { role_play: 'btn_role_play', explain_back: 'btn_explain_back', code: 'btn_code' };
export const isActivity = (value: string): value is Activity => (ACTIVITIES as readonly string[]).includes(value);

export function practiceMenu(chat: Chat): void {
  const subject = chat.subject;
  if (!subject) { chat.text(chat.say('practice_none')); return; }
  const rows: OutButton[][] = [[chat.button('btn_quiz', 'w:quiz'), chat.button('btn_cards', 'w:cards')], ...ACTIVITIES.map((kind) => [chat.button(NAMES[kind], `a:${kind}`)])];
  chat.text(chat.say('practice', { title: subject.title }), subject.activity ? [[chat.button('btn_finish', 'a:end')]] : rows);
}

/** The feedback as a message, or null when nothing in it quotes the learner's own words. */
export function feedbackText(chat: Chat, feedback: Feedback, learner: string): string | null {
  const strong = feedback.strong.filter((entry) => quoteFound(entry.quote, learner));
  const improve = feedback.improve.filter((entry) => quoteFound(entry.quote, learner) && entry.quote.trim().toLowerCase() !== entry.better.trim().toLowerCase());
  if (!strong.length && !improve.length) return null;
  const quote = (text: string) => `«${escapeHtml(text)}»`;
  return [
    ...(strong.length ? [`<b>${chat.say('feedback_strong')}</b>`, ...strong.map((entry) => `• ${quote(entry.quote)}${entry.comment ? `. ${escapeHtml(entry.comment)}` : ''}`)] : []),
    ...(improve.length ? [`${strong.length ? '\n' : ''}<b>${chat.say('feedback_improve')}</b>`, ...improve.map((entry) => `• ${quote(entry.quote)} → ${quote(entry.better)}${entry.why ? `. ${escapeHtml(entry.why)}` : ''}`)] : []),
  ].join('\n');
}
