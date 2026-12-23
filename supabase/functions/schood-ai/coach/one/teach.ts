import { ANY, ANY_VERSION, type OutButton } from '../../../../../packages/coach-packs/src/mod.ts';
import { nextTashkentMidnight } from '../../../../../packages/ai-core/src/mod.ts';
import { SchoodAIError } from '../../types.ts';
import { learnerSeam } from '../seam.ts';
import type { Turn } from '../store.ts';
import { localParts } from '../time.ts';
import { wayToPay, withAI, type LessonAI } from './access.ts';
import type { Chat } from './chat.ts';
import { resume, tooMany } from './engine.ts';
import { planLines, planText, toHtml } from './format.ts';
import { lessonMessages, lessonSchema, type Lesson } from './lesson.ts';
import { fillSums, numberIn, sameNumber, work, wrongSums } from './maths.ts';
import { addNote, addPoint, closeStep, findTitle, finished, newSubject, type Subject } from './state.ts';

// A lesson message: checks who may learn, asks the model once (and once more only when a
// calculation in its answer does not hold), then applies the result by the coach's rules.
// The learner pays only when an answer arrives.

/** Longer than a question or an answer needs; a text to learn from has its own way in. */
export const MAX_MESSAGE = 3000;
const HISTORY = 12;
/** After this break, or this many messages, the lesson goes on in a new transcript. */
const BREAK_MS = 12 * 3_600_000, LONG = 160;
/** Finished transcripts are deleted after this long; plans, notes and progress stay. */
const KEEP_MS = 30 * 86_400_000;

/** The model wants a subject that is already saved: nothing was taught, so nothing is charged. */
class GoTo extends Error { constructor(readonly subject: Subject) { super('go_to_subject'); } }
class Full extends Error {}

export async function teach(chat: Chat, message: string, options: { button?: boolean } = {}): Promise<void> {
  const { ctx } = chat, said = message.trim();
  if (!said) return;
  if (said.length > MAX_MESSAGE) { chat.text(chat.say('too_long', { max: MAX_MESSAGE })); return; }
  const way = await wayToPay(ctx, chat.rt.config.oneAccess, chat.usedToday);
  if (!way.ok) { refuse(chat, way.reason); return; }
  try { await learnerSeam().consent(ctx, chat.access); } catch (cause) { consentNeeded(chat, cause); return; }
  if (!chat.subject && chat.full) { tooMany(chat); return; }
  if (way.pay === 'day' && chat.rt.config.oneAccess.kind === 'everyone' && !(await chat.takeDay(chat.rt.config.oneAccess.perDay))) { refuse(chat, 'day_done'); return; }

  const subject = chat.subject;
  const turns = subject?.sessionId ? await chat.store.turns(subject.sessionId) : [];
  const typed = subject?.awaiting?.number ? numberIn(said) : null;
  const checked = subject?.awaiting?.number && typed !== null && !options.button
    ? { right_answer: subject.awaiting.number, learner_wrote: typed, is_right: sameNumber(typed, Number(subject.awaiting.number)) } : null;
  const messages = lessonMessages({
    state: chat.state, subject, locale: chat.locale, chosen: chat.state.chosen, message: said, checked, full: chat.full,
    history: turns.filter((turn) => turn.content).slice(-HISTORY).map((turn) => ({ role: turn.role, content: turn.content })),
    links: learnerSeam().links.map(({ id, label }) => ({ id, label })),
  });
  let lesson: Lesson;
  try {
    lesson = await withAI(ctx, chat.access, way.pay, `${ANY}:${ctx.user.id}:${chat.request?.updateId ?? ctx.requestId}`.slice(0, 200), async (ai) => {
      const first = await ai.json({ messages, schema: lessonSchema, maxTokens: 1500, temperature: 0.4 });
      const target = first.refused ? null : elsewhere(chat, first);
      if (target) throw new GoTo(target);
      if (!first.refused && first.subject && !findTitle(chat.state, first.subject.title) && chat.full) throw new Full();
      return await exact(ai, messages, first);
    });
  } catch (cause) {
    if (way.pay === 'day') chat.giveBackDay();
    if (cause instanceof GoTo) { await resume(chat, cause.subject); return; }
    if (cause instanceof Full) { tooMany(chat); return; }
    aiFailed(chat, cause);
    return;
  }
  if (options.button) chat.clearButtons = true;
  await apply(chat, said, lesson, checked, turns);
}

/** The saved subject the model asks to go to, when it is not the current one. */
function elsewhere(chat: Chat, lesson: Lesson): Subject | null {
  const title = lesson.subject?.title ?? lesson.switchTo;
  const found = title ? findTitle(chat.state, title) : null;
  return found && found.id !== chat.state.active ? found : null;
}

/** Puts exact results into the answer. A calculation that fails, or a written sum that is wrong, is sent back once. */
async function exact(ai: LessonAI, messages: Parameters<LessonAI['json']>[0]['messages'], lesson: Lesson): Promise<Lesson> {
  const filled = fillSums(lesson.reply), wrong = wrongSums(filled.text);
  const badAnswer = lesson.numberAnswer !== null && work(lesson.numberAnswer) === null;
  if (!filled.failed.length && !wrong.length) return { ...lesson, reply: filled.text, numberAnswer: badAnswer ? null : lesson.numberAnswer };
  const problems = [
    ...filled.failed.map((sum) => `"${sum.slice(0, 80)}" could not be calculated (use only numbers and the allowed signs)`),
    ...wrong.map((sum) => `"${sum.written.slice(0, 80)}" is wrong: the calculator says ${sum.right}`),
  ].slice(0, 5);
  try {
    const second = await ai.json({
      messages: [...messages, { role: 'assistant', content: JSON.stringify({ reply: lesson.reply }) }, { role: 'user', content: `Check the numbers in your reply: ${problems.join('; ')}. Send the whole JSON again with this put right. Leave a wrong sum only where you are showing the learner their own mistake.` }],
      schema: lessonSchema, maxTokens: 1500, temperature: 0,
    });
    return { ...lesson, reply: fillSums(second.reply).text, numberAnswer: second.numberAnswer && work(second.numberAnswer) !== null ? second.numberAnswer : null, asksQuestion: second.asksQuestion };
  } catch {
    return { ...lesson, reply: filled.text, numberAnswer: badAnswer ? null : lesson.numberAnswer };
  }
}

async function apply(chat: Chat, said: string, lesson: Lesson, checked: { is_right: boolean } | null, turns: Turn[]): Promise<void> {
  const now = chat.ctx.now();
  if (lesson.lang && !chat.state.chosen) chat.setLocale(lesson.lang);
  // An unsafe request leaves no trace in the plan, the notes or the transcript.
  if (lesson.refused) { chat.text(toHtml(lesson.reply)); chat.touch(); return; }

  let subject = chat.subject, head = '', closed: number | null = null, offer = false;
  if (lesson.subject && lesson.steps.length && !findTitle(chat.state, lesson.subject.title)) {
    subject = newSubject({ ...lesson.subject, steps: lesson.steps }, now);
    chat.state.subjects.push(subject);
    chat.state.active = subject.id;
    chat.state.intro = null;
    head = planText(chat.locale, subject);
  } else if (subject) {
    closed = judge(chat, subject, lesson, checked);
    if (lesson.steps.length && lesson.steps.join('\n') !== subject.steps.slice(subject.step).map((step) => step.title).join('\n')) { subject.proposal = lesson.steps; offer = true; }
    if (closed !== null) head = `<i>${chat.say('step_done', { n: closed, total: subject.steps.length })}</i>`;
  } else {
    chat.state.intro = { said: [chat.state.intro?.said, said].filter(Boolean).join('\n').slice(-1000), asked: lesson.reply.slice(0, 1000) };
  }
  if (subject) {
    const number = lesson.asksQuestion && lesson.numberAnswer ? work(lesson.numberAnswer) : null;
    if (lesson.asksQuestion) subject.awaiting = number === null ? {} : { number };
    if (lesson.note) addNote(subject, lesson.note);
    if (lesson.point) addPoint(subject, lesson.point);
    await keep(chat, subject, said, lesson.reply, turns);
    subject.lastAt = now.toISOString();
    chat.update({ lastActiveDay: chat.today });
  }

  const rows: OutButton[][] = [];
  chat.state.replies = null;
  if (lesson.quickReplies.length && chat.request) {
    chat.state.replies = { id: chat.request.updateId, texts: lesson.quickReplies };
    for (const [index, text] of lesson.quickReplies.entries()) rows.push([{ text, data: `q:${chat.request.updateId}:${index}` }]);
  }
  const link = lesson.link ? learnerSeam().links.find((entry) => entry.id === lesson.link) : undefined;
  if (link) rows.push([{ text: chat.plain('btn_practice', { name: link.label }), url: link.url }]);
  chat.touch();
  chat.text([head, toHtml(lesson.reply)].filter(Boolean).join('\n\n'), rows);
  if (subject && offer && subject.proposal) {
    chat.text(`${chat.say('plan_offer')}\n${planLines({ ...subject, steps: subject.proposal.map((title) => ({ title, done: null })), step: -1 })}`, [[chat.button('btn_plan_yes', 'p:yes')], [chat.button('btn_plan_no', 'p:no')]]);
  }
  if (subject && closed !== null && finished(subject)) chat.text(chat.say('finished', { title: subject.title }), [[chat.button('btn_new', 'n')]]);
}

/** Applies the answer to the question that was open. A number is judged by the calculator, never by the model. */
function judge(chat: Chat, subject: Subject, lesson: Lesson, checked: { is_right: boolean } | null): number | null {
  if (!subject.awaiting) return null;
  const answer = checked ? (checked.is_right ? 'right' : lesson.answerWas === 'partly' ? 'partly' : 'wrong') : lesson.answerWas;
  if (answer === 'no_answer') return null;
  subject.checks.asked += 1;
  if (answer === 'right') {
    subject.checks.right += 1;
    if (lesson.stepFinished) return closeStep(subject, chat.today);
    subject.awaiting = null;
    subject.tries = 0;
    return null;
  }
  // After a second miss the model showed the worked answer, so counting starts again.
  subject.tries = subject.tries >= 1 ? 0 : subject.tries + 1;
  return null;
}

/** Adds the exchange to the transcript, opening a new one after a break. A failure here never costs the learner the answer. */
async function keep(chat: Chat, subject: Subject, said: string, reply: string, turns: Turn[]): Promise<void> {
  const { ctx, store, enrollment } = chat, now = ctx.now(), who = { userId: enrollment.userId, pack: ANY };
  try {
    if (!subject.sessionId || subject.rested || turns.length >= LONG || now.getTime() - Date.parse(subject.lastAt) > BREAK_MS) {
      if (subject.sessionId && !subject.rested) await store.updateSession(subject.sessionId, { status: 'finished', finishedAt: now.toISOString() });
      const session = await store.createSession({ enrollmentId: enrollment.id, ...who, packVersion: ANY_VERSION, kind: 'lesson', activityId: subject.id, mode: null, rubric: null, source: 'telegram' });
      subject.sessionId = session.id;
      subject.rested = false;
      const live = chat.state.subjects.map((entry) => entry.sessionId).filter((id): id is string => id !== null);
      ctx.after(() => store.purgeSessions(who.userId, ANY, new Date(now.getTime() - KEEP_MS).toISOString(), live));
    }
    const turn = { sessionId: subject.sessionId, ...who, promptRef: null, clip: null, metrics: {}, timing: {}, keep: false };
    await store.addTurn({ ...turn, role: 'learner', kind: 'message', content: said, inputMode: 'text' });
    await store.addTurn({ ...turn, role: 'coach', kind: 'message', content: reply, inputMode: null });
  } catch (cause) {
    console.error(JSON.stringify({ event: 'schood_one_coach_transcript_failed', request_id: ctx.requestId, error: String(cause).slice(0, 200) }));
  }
}

// --- when a lesson cannot go on -------------------------------------------------------------------------

function refuse(chat: Chat, reason: 'private' | 'no_plan' | 'day_done'): void {
  if (reason === 'private') chat.text(chat.say('private'));
  else if (reason === 'day_done') chat.text(chat.say('day_done'));
  else chat.text(chat.say('no_plan'), [[{ text: chat.plain('btn_plans'), url: `${chat.rt.config.appUrl}/pricing` }]]);
}

function consentNeeded(chat: Chat, cause: unknown): void {
  if (!(cause instanceof SchoodAIError) || cause.code !== 'consent_required') throw cause;
  const state = cause.details.state;
  chat.text(chat.say(state === 'guardian_required' ? 'consent_guardian' : state === 'parent_link_required' ? 'consent_parent' : 'consent_required'), [
    [{ text: chat.plain('btn_site'), url: `${chat.rt.config.appUrl}/consent?next=/coach/${ANY}/link` }],
  ]);
}

export function aiFailed(chat: Chat, cause: unknown): void {
  if (!(cause instanceof SchoodAIError)) throw cause;
  switch (cause.code) {
    case 'plan_required': case 'role_required': chat.text(chat.say('no_plan'), [[{ text: chat.plain('btn_plans'), url: `${chat.rt.config.appUrl}/pricing` }]]); return;
    case 'consent_required': consentNeeded(chat, cause); return;
    case 'insufficient_credits': case 'budget_exhausted': chat.text(chat.say('no_credits')); return;
    case 'capped': {
      const at = localParts(typeof cause.details.retry_after === 'string' ? new Date(cause.details.retry_after) : nextTashkentMidnight(chat.ctx.now()), chat.tz);
      chat.text(chat.say('capped', { time: `${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}` }));
      return;
    }
    case 'ai_disabled': case 'ai_unavailable': chat.text(chat.say('paused')); return;
    default: chat.text(chat.say('failed'));
  }
}
