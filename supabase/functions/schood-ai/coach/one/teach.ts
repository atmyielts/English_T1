import { ANY, ANY_VERSION, escapeHtml, type OutButton } from '../../../../../packages/coach-packs/src/mod.ts';
import { nextTashkentMidnight } from '../../../../../packages/ai-core/src/mod.ts';
import { SchoodAIError } from '../../types.ts';
import { learnerSeam } from '../seam.ts';
import type { Turn } from '../store.ts';
import { localParts } from '../time.ts';
import { wayToPay, withAI, type LessonAI, type Recording } from './access.ts';
import { addCards } from './cards.ts';
import type { Chat } from './chat.ts';
import { resume, tooMany } from './engine.ts';
import { planLines, planText, toHtml } from './format.ts';
import { articleMessage, lessonMessages, lessonSchema, type Lesson } from './lesson.ts';
import { fitting, materialText, outline } from './material.ts';
import { fillSums, numberIn, sameNumber, work, wrongSums } from './maths.ts';
import { feedbackText } from './practice.ts';
import { quizLine, sendQuiz } from './quiz.ts';
import { addNote, addPoint, closeStep, findTitle, finished, newSubject, type Material, type Quiz, type Subject } from './state.ts';
import { lookUp, type Article } from './wiki.ts';

// A lesson message: checks who may learn, asks the model once (and once more only when a
// calculation in its answer does not hold, or it wants to read an article first), then
// applies the result by the coach's rules. The learner pays only when an answer arrives.

/** Telegram's own limit for one message. */
export const MAX_MESSAGE = 4096;
export const MAX_VOICE_SECONDS = 180;
const HISTORY = 12;
/** After this break, or this many messages, the lesson goes on in a new transcript. */
const BREAK_MS = 12 * 3_600_000, LONG = 160;
/** Finished transcripts are deleted after this long; plans, notes and progress stay. */
const KEEP_MS = 30 * 86_400_000;
/** A second model call starts only while the first left enough time for it. */
const TIME_FOR_SECOND_MS = 20_000;

/** The model wants a subject that is already saved: nothing was taught, so nothing is charged. */
class GoTo extends Error { constructor(readonly subject: Subject) { super('go_to_subject'); } }
class Full extends Error {}
class Silence extends Error {}

export interface Said {
  text?: string;
  /** A tapped button: its buttons go away once the answer arrives. */
  button?: boolean;
  /** What a practice or material button asks for, told to the model as the coach's own words. */
  wish?: string;
  image?: { data: string; mime: string; caption: string };
  voice?: { recording: Recording; seconds: number };
  linksNotOpened?: boolean;
}

/** Access and consent, checked before anything is saved or any model is asked. */
export async function mayLearn(chat: Chat, said = ''): Promise<'credits' | 'day' | null> {
  const way = await wayToPay(chat.ctx, chat.rt.config.oneAccess, chat.usedToday);
  if (!way.ok) { refuse(chat, way.reason); return null; }
  try { await learnerSeam().consent(chat.ctx, chat.access); } catch (cause) {
    consentNeeded(chat, cause);
    // A new wish is kept for after the step on the site, so nobody has to write it twice; an answer inside a lesson is not a wish.
    if (said && !chat.subject) { chat.state.waiting = said.slice(0, 1000); chat.touch(); }
    return null;
  }
  return way.pay;
}

export async function teach(chat: Chat, input: Said): Promise<void> {
  const { ctx } = chat, mode = chat.rt.config.oneAccess;
  const typed = (input.image ? input.image.caption : input.text ?? '').trim();
  if (!typed && !input.image && !input.voice) return;
  if (typed.length > MAX_MESSAGE) { chat.text(chat.say('too_long', { max: MAX_MESSAGE })); return; }
  if (input.voice && input.voice.seconds > MAX_VOICE_SECONDS) { chat.text(chat.say('voice_long', { minutes: MAX_VOICE_SECONDS / 60 })); return; }
  const pay = await mayLearn(chat, input.button || input.image || input.voice ? '' : typed);
  if (!pay) return;
  if (!chat.subject && chat.full) { tooMany(chat); return; }
  if (pay === 'day' && mode.kind === 'everyone' && !(await chat.takeDay(mode.perDay))) { refuse(chat, 'day_done'); return; }

  const subject = chat.subject, started = Date.now();
  const turns = subject?.sessionId ? await chat.store.turns(subject.sessionId) : [];
  const held = subject ? subject.material : chat.state.material, text = held ? await materialText(chat, held) : '';
  const messagesFor = (said: string, checked: Checked | null) => lessonMessages({
    state: chat.state, subject, locale: chat.locale, chosen: chat.state.chosen, message: said, checked, full: chat.full,
    history: turns.filter((turn) => turn.content).slice(-HISTORY).map((turn) => ({ role: turn.role, content: turn.content })),
    links: learnerSeam().links.map(({ id, label }) => ({ id, label })),
    material: held && text ? { title: held.title, from: FROM[held.kind], text: input.wish?.startsWith('check') ? text.slice(0, 6_000) : fitting(text, [said, subject?.steps[subject.step]?.title ?? ''].join(' ')), ...(subject?.steps.length ? {} : { outline: outline(text) }) } : null,
    wish: input.wish ?? null, image: input.image ? `data:${input.image.mime};base64,${input.image.data}` : null, linksNotOpened: !!input.linksNotOpened,
  });

  let heard = false, result: { lesson: Lesson; said: string; checked: Checked | null; article: Article | null };
  try {
    result = await withAI(ctx, chat.access, pay, `${ANY}:${ctx.user.id}:${chat.request?.updateId ?? ctx.requestId}`.slice(0, 200), { image: !!input.image }, async (ai) => {
      let said = typed || chat.plain('say_photo');
      if (input.voice) {
        said = (await ai.hear(input.voice.recording)).trim().slice(0, MAX_MESSAGE);
        heard = true;
        if (!said) throw new Silence();
      }
      const checked = input.button || input.image ? null : check(subject, said), messages = messagesFor(said, checked);
      let lesson = await ai.json({ messages, schema: lessonSchema, maxTokens: 1800, temperature: 0.4 }), article: Article | null = null;
      const target = lesson.refused ? null : elsewhere(chat, lesson);
      if (target) throw new GoTo(target);
      if (!lesson.refused && lesson.subject && !findTitle(chat.state, lesson.subject.title) && chat.full) throw new Full();
      if (lesson.lookUp && !lesson.refused && Date.now() - started < TIME_FOR_SECOND_MS) {
        const found = await lookUp(chat.rt.fetch, lesson.lookUp, lesson.lang ?? chat.locale);
        if (found) {
          try {
            const second = await ai.json({ messages: [...messages, { role: 'assistant', content: JSON.stringify({ reply: lesson.reply, look_up: lesson.lookUp }) }, articleMessage({ title: found.title, text: fitting(found.text, `${said} ${lesson.lookUp}`, 5_000) })], schema: lessonSchema, maxTokens: 1800, temperature: 0.3 });
            // What the first answer decided about the lesson stays; the article only changes the teaching.
            lesson = { ...second, refused: false, subject: lesson.subject, steps: lesson.steps, answerWas: lesson.answerWas, stepFinished: lesson.stepFinished, photoText: lesson.photoText, note: lesson.note };
            if (second.sourceUsed) article = found;
          } catch { /* the first answer stands */ }
        }
      }
      return { lesson: await exact(ai, messages, lesson), said, checked, article };
    });
  } catch (cause) {
    if (pay === 'day') chat.giveBackDay();
    if (cause instanceof GoTo) { used(chat); await resume(chat, cause.subject); return; }
    if (cause instanceof Full) { tooMany(chat); return; }
    if (cause instanceof Silence) { chat.text(chat.say('voice_empty')); return; }
    if (cause instanceof SchoodAIError && cause.code === 'ai_unavailable' && (input.image || (input.voice && !heard))) { chat.text(chat.say(input.image ? 'photo_unread' : 'voice_unread')); return; }
    aiFailed(chat, cause);
    return;
  }
  if (input.button) chat.clearButtons = true;
  used(chat);
  await apply(chat, input, result, turns);
}

/** The kept wish is dropped only once a lesson has answered, so Start still works after a failure. */
function used(chat: Chat): void { if (chat.state.waiting) { chat.state.waiting = null; chat.touch(); } }

const FROM: Record<Material['kind'], string> = { text: 'pasted by the learner', page: 'a Wikipedia page the learner chose', file: 'a file the learner sent' };
export interface Checked { right_answer: string; learner_wrote: string; is_right: boolean }
/** A number is checked by the calculator, and a typed answer to a quiz by its own key. */
function check(subject: Subject | null, said: string): Checked | null {
  const waiting = subject?.awaiting;
  if (!waiting || waiting.done) return null;
  if (waiting.quiz) {
    const { options, answer } = waiting.quiz, typed = said.toLowerCase().replace(/[.!)\s]+$/, '').trim();
    const chosen = /^[1-4]$/.test(typed) ? Number(typed) - 1 : options.findIndex((option) => option.toLowerCase() === typed);
    return options[chosen] === undefined ? null : { right_answer: options[answer], learner_wrote: options[chosen], is_right: chosen === answer };
  }
  const typed = waiting.number ? numberIn(said) : null;
  return waiting.number && typed !== null ? { right_answer: waiting.number, learner_wrote: typed, is_right: sameNumber(typed, Number(waiting.number)) } : null;
}

/** The saved subject the model asks to go to, when it is not the current one. */
function elsewhere(chat: Chat, lesson: Lesson): Subject | null {
  const title = lesson.subject?.title ?? lesson.switchTo;
  const found = title ? findTitle(chat.state, title) : null;
  return found && found.id !== chat.state.active ? found : null;
}

/** Puts exact results into the answer. A calculation that fails, or a written sum that is wrong, is sent back once. */
async function exact(ai: LessonAI, messages: Parameters<LessonAI['json']>[0]['messages'], given: Lesson): Promise<Lesson> {
  // Quiz and card numbers are filled in the same way; the reply is where a wrong sum can be corrected.
  const comma = given.lang === 'uz' || given.lang === 'ru', sums = (text: string) => fillSums(text, comma).text, lesson: Lesson = {
    ...given,
    quiz: given.quiz && { ...given.quiz, question: sums(given.quiz.question), options: given.quiz.options.map(sums), why: sums(given.quiz.why) },
    cards: given.cards.map((card) => ({ front: sums(card.front), back: sums(card.back) })),
  };
  const filled = fillSums(lesson.reply, comma), wrong = wrongSums(filled.text);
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
    return { ...lesson, reply: fillSums(second.reply, comma).text, numberAnswer: second.numberAnswer && work(second.numberAnswer) !== null ? second.numberAnswer : null, asksQuestion: second.asksQuestion };
  } catch {
    return { ...lesson, reply: filled.text, numberAnswer: badAnswer ? null : lesson.numberAnswer };
  }
}

async function apply(chat: Chat, input: Said, result: { lesson: Lesson; said: string; checked: Checked | null; article: Article | null }, turns: Turn[]): Promise<void> {
  const { lesson, said, checked, article } = result, now = chat.ctx.now();
  if (lesson.lang && !chat.state.chosen) chat.setLocale(lesson.lang);
  const heard = input.voice ? `<i>${chat.say('heard', { text: said.length > 300 ? `${said.slice(0, 300)}…` : said })}</i>` : '';
  // An unsafe request leaves no trace in the plan, the notes or the transcript.
  if (lesson.refused) { chat.text([heard, toHtml(lesson.reply)].filter(Boolean).join('\n\n')); chat.touch(); return; }

  let subject = chat.subject, head = '', closed: number | null = null, offer = false, added = 0, feedback: string | null = null;
  if (lesson.subject && lesson.steps.length && !findTitle(chat.state, lesson.subject.title)) {
    subject = newSubject({ ...lesson.subject, steps: lesson.steps }, now);
    // The text they sent before choosing a subject is what the subject is about.
    if (!chat.subject) { subject.material = chat.state.material; chat.state.material = null; }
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

  let reply = lesson.reply;
  const quiz = subject && lesson.quiz && lesson.quiz.answer !== null && chat.request ? shuffled(lesson.quiz as Omit<Quiz, 'id'>, chat.request.updateId) : null;
  // A quiz whose right option is not named cannot be checked by Telegram: it becomes a plain question.
  if (lesson.quiz && !quiz) reply = `${reply}\n\n${lesson.quiz.question}\n${lesson.quiz.options.map((option, index) => `${index + 1}) ${option}`).join('\n')}`;
  if (subject) {
    const number = lesson.asksQuestion && lesson.numberAnswer ? work(lesson.numberAnswer) : null;
    if (quiz) subject.awaiting = { quiz };
    else if (lesson.asksQuestion || lesson.quiz) subject.awaiting = number === null ? {} : { number };
    if (lesson.note) addNote(subject, lesson.note);
    if (lesson.point) addPoint(subject, lesson.point);
    const learned = input.image ? [`[Photo] ${lesson.photoText ?? ''}`.trim(), input.image.caption].filter(Boolean).join('\n') : said;
    feedback = lesson.feedback ? feedbackText(chat, lesson.feedback, await learnerWords(chat, subject, input, learned, turns)) : null;
    practise(subject, lesson);
    await keep(chat, subject, { text: learned, mode: input.voice ? 'voice' : input.image ? 'photo' : 'text' }, quiz ? `${reply}\n\n${quizLine(quiz)}` : reply, turns);
    try { added = await addCards(chat, subject, lesson.cards); } catch (cause) { console.error(JSON.stringify({ event: 'schood_one_coach_cards_failed', request_id: chat.ctx.requestId, error: String(cause).slice(0, 200) })); }
    subject.lastAt = now.toISOString();
    chat.update({ lastActiveDay: chat.today });
  }

  const rows: OutButton[][] = [], updateId = chat.request?.updateId;
  chat.state.replies = null;
  if (lesson.quickReplies.length && updateId !== undefined && !quiz) {
    chat.state.replies = { id: updateId, texts: lesson.quickReplies };
    for (const [index, text] of lesson.quickReplies.entries()) rows.push([{ text, data: `q:${updateId}:${index}` }]);
  } else if (subject?.awaiting && !quiz && !subject.activity) rows.push([chat.button('btn_hint', 'h')]);
  const link = lesson.link ? learnerSeam().links.find((entry) => entry.id === lesson.link) : undefined;
  if (link) rows.push([{ text: chat.plain('btn_practice', { name: link.label }), url: link.url }]);
  if (subject?.activity) rows.push([chat.button('btn_finish', 'a:end')]);
  chat.touch();
  chat.text([
    heard, head, toHtml(reply), feedback,
    article ? `<i>${chat.say('source')} <a href="${escapeHtml(article.url)}">Wikipedia, ${escapeHtml(article.title)}</a> (CC BY-SA)</i>` : '',
    added ? `<i>${chat.say('cards_added', { count: added })}</i>` : '',
  ].filter(Boolean).join('\n\n'), rows);
  if (quiz) sendQuiz(chat, quiz);
  if (subject && offer && subject.proposal) {
    chat.text(`${chat.say('plan_offer')}\n${planLines({ ...subject, steps: subject.proposal.map((title) => ({ title, done: null })), step: -1 })}`, [[chat.button('btn_plan_yes', 'p:yes')], [chat.button('btn_plan_no', 'p:no')]]);
  }
  if (subject && closed !== null && finished(subject)) chat.text(chat.say('finished', { title: subject.title }), [[chat.button('btn_new', 'n')]]);
}

/** Models like to put the right option first; the learner should not learn that. */
function shuffled(quiz: Omit<Quiz, 'id'>, id: number): Quiz {
  const order = quiz.options.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint8Array(1))[0] % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return { id, question: quiz.question, options: order.map((index) => quiz.options[index]), answer: order.indexOf(quiz.answer), why: quiz.why };
}

/** The practice after this message: started, going on for one more, or over. */
function practise(subject: Subject, lesson: Lesson): void {
  if (!lesson.activity || lesson.feedback) subject.activity = null;
  else subject.activity = { kind: lesson.activity, turns: subject.activity?.kind === lesson.activity ? subject.activity.turns + 1 : 0 };
}

/** Everything the learner said in this practice, or the text they asked to check: the only words feedback may quote. */
async function learnerWords(chat: Chat, subject: Subject, input: Said, said: string, turns: Turn[]): Promise<string> {
  const own = [...turns.filter((turn) => turn.role === 'learner').slice(-(subject.activity?.turns ?? 0) - 1).map((turn) => turn.content), said];
  if (input.wish?.startsWith('check') && subject.material) own.push(await materialText(chat, subject.material));
  return own.join('\n');
}

/** Applies the answer to the question that was open. A number or a quiz is judged by its key, never by the model. */
function judge(chat: Chat, subject: Subject, lesson: Lesson, checked: Checked | null): number | null {
  const waiting = subject.awaiting;
  if (!waiting) return null;
  // The quiz was answered in Telegram and counted there.
  if (waiting.done) {
    subject.awaiting = null;
    subject.tries = 0;
    return waiting.done === 'right' && lesson.stepFinished ? closeStep(subject, chat.today) : null;
  }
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
async function keep(chat: Chat, subject: Subject, said: { text: string; mode: 'voice' | 'photo' | 'text' }, reply: string, turns: Turn[]): Promise<void> {
  const { ctx, store, enrollment } = chat, now = ctx.now(), who = chat.who;
  try {
    if (!subject.sessionId || subject.rested || turns.length >= LONG || now.getTime() - Date.parse(subject.lastAt) > BREAK_MS) {
      if (subject.sessionId && !subject.rested) await store.updateSession(subject.sessionId, { status: 'finished', finishedAt: now.toISOString() });
      const session = await store.createSession({ enrollmentId: enrollment.id, ...who, packVersion: ANY_VERSION, kind: 'lesson', activityId: subject.id, mode: null, rubric: null, source: 'telegram' });
      subject.sessionId = session.id;
      subject.rested = false;
      const live = [...chat.state.subjects.flatMap((entry) => [entry.sessionId, entry.material?.sessionId]), chat.state.material?.sessionId].filter((id): id is string => !!id);
      ctx.after(() => store.purgeSessions(who.userId, ANY, new Date(now.getTime() - KEEP_MS).toISOString(), live));
    }
    const turn = { sessionId: subject.sessionId, ...who, promptRef: null, clip: null, metrics: {}, timing: {}, keep: false };
    await store.addTurn({ ...turn, role: 'learner', kind: 'message', content: said.text, inputMode: said.mode });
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
    [{ text: chat.plain('btn_site'), url: `${chat.rt.config.appUrl}/consent?next=/coach/${ANY}/link%3Fready%3D1` }],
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
