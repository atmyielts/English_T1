import { start } from '../../supabase/functions/schood-ai/coach/one/testkit.ts';
import { readLesson, type Lesson } from '../../supabase/functions/schood-ai/coach/one/lesson.ts';
import { check, plain, type Finding, type Seen } from './checks.ts';
import type { Topic } from './topics.ts';

// Takes each topic through the real worker and the real coach code over memory stores and a
// fake Telegram. Only the model differs: written answers, or a live one.

/** Answers one model call. `at` is the learner message it is for; the returned text is what the model wrote. */
export type Model = (topic: Topic, at: number, messages: { role: string; content: unknown }[]) => Promise<string> | string;
export interface Result { topic: Topic; turns: { said: string; sent: string[]; raw: string | null; findings: Finding[] }[] }

export const written: Model = (topic, at) => JSON.stringify(topic.replies[at]);

export async function run(topic: Topic, model: Model): Promise<Result> {
  const t = await start(), turns: Result['turns'] = [];
  for (const [at, said] of topic.says.entries()) {
    if (model === written && !topic.replies[at]) break;
    let raw: string | null = null;
    t.s.knobs.lesson = async (input) => raw = await model(topic, at, input.messages);
    const before = await t.credits(), calls = await t.send(said, undefined, topic.lang);
    const lesson = ((): Lesson | null => { try { return raw === null ? null : readLesson(JSON.parse(raw)); } catch { return null; } })();
    const state = await t.state().catch(() => null), current = state?.subjects.find((entry) => entry.id === state.active);
    const seen: Seen = {
      topic, at, lesson, sent: calls.filter((call) => call.method === 'sendMessage').map((call) => plain(String(call.body.text))),
      quizzes: calls.filter((call) => call.method === 'sendPoll').length, subjects: state?.subjects.length ?? 0, steps: current?.steps.length ?? 0, stepsDone: current?.step ?? 0, creditsUsed: before - await t.credits(),
    };
    turns.push({ said, sent: seen.sent, raw, findings: check(seen) });
    if (!lesson) break;
  }
  t.s.restore();
  return { topic, turns };
}
export const failures = (result: Result) => result.turns.flatMap((turn, at) => turn.findings.filter((finding) => !finding.ok).map((finding) => ({ at, ...finding })));
