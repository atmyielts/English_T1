import { ANY } from '../../../../../packages/coach-packs/src/mod.ts';
import type { RequestContext } from '../../types.ts';
import type { CoachRuntime } from '../runtime.ts';
import type { Chat } from './chat.ts';
import { readState, type Quiz, type Subject } from './state.ts';

// Quick checks as Telegram's own quiz: Telegram shows at once whether the answer is right,
// and this file counts it. Neither needs AI.

export const sendQuiz = (chat: Chat, quiz: Quiz) =>
  chat.messages.push({ kind: 'poll', question: quiz.question, options: quiz.options, correct: quiz.answer, ...(quiz.why ? { explanation: quiz.why } : {}), ref: `q:${quiz.id}` });

/** What the transcript keeps of a quiz, so the model knows what was asked. */
export const quizLine = (quiz: Quiz) => `[Quiz] ${quiz.question}\n${quiz.options.map((option, index) => `${index + 1}) ${option}`).join('\n')}\nRight answer: ${quiz.answer + 1}`;

const waitingFor = (subjects: Subject[], id: number) => subjects.find((subject) => subject.awaiting?.quiz?.id === id && !subject.awaiting.done);

/** Telegram gave the poll its id: remember which question it is. */
export async function quizSent(ctx: RequestContext, rt: CoachRuntime, ref: string, pollId: string): Promise<boolean> {
  const id = Number(/^q:(\d{1,15})$/.exec(ref)?.[1] ?? Number.NaN), enrollment = await rt.store.enrollment(ctx.user.id, ANY);
  const subject = enrollment ? waitingFor(readState(enrollment.state).subjects, id) : undefined;
  if (!subject?.sessionId) return false;
  await rt.store.addPoll({ pollId, userId: ctx.user.id, pack: ANY, sessionId: subject.sessionId, cardId: `quiz.${id}`, correct: subject.awaiting!.quiz!.answer });
  return true;
}

export async function quizAnswered(chat: Chat, pollId: string, chosen: number[]): Promise<void> {
  const poll = await chat.store.answerPoll(pollId, chat.ctx.now().toISOString());
  if (!poll || poll.userId !== chat.enrollment.userId || poll.pack !== ANY || chosen.length !== 1) return;
  const subject = waitingFor(chat.state.subjects, Number(poll.cardId.slice(5)));
  // Another answer came first (typed in the chat, or the lesson moved on): nothing to count.
  if (!subject) return;
  const quiz = subject.awaiting!.quiz!, right = chosen[0] === poll.correct;
  subject.checks.asked += 1;
  if (right) { subject.checks.right += 1; subject.tries = 0; } else subject.tries = Math.min(subject.tries + 1, 1);
  subject.awaiting = { quiz, done: right ? 'right' : 'wrong' };
  chat.state.active = subject.id;
  chat.update({ lastActiveDay: chat.today });
  await chat.store.addTurn({ sessionId: poll.sessionId, ...chat.who, role: 'learner', kind: 'quiz_answer', promptRef: null, content: `[Quiz answer] ${chosen[0] + 1}) ${quiz.options[chosen[0]] ?? ''} (${right ? 'right' : 'wrong'})`, inputMode: 'text', clip: null, metrics: { correct: right }, timing: {}, keep: false });
  chat.text(chat.say(right ? 'quiz_right' : 'quiz_wrong', { answer: quiz.options[quiz.answer] }), right ? [[chat.button('btn_continue', 'c')]] : [[chat.button('btn_explain', 'x')], [chat.button('btn_continue', 'c')]]);
}
