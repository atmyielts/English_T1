import { languageOf } from './checks.ts';
import { failures, run, written } from './run.ts';
import { BAD, TOPICS } from './topics.ts';

const ok = (value: unknown, message: string) => { if (!value) throw new Error(message); };

Deno.test('the topics cover three languages and every kind of request', () => {
  ok(TOPICS.length >= 20 && new Set(TOPICS.map((topic) => topic.id)).size === TOPICS.length, 'at least 20 different topics');
  for (const lang of ['uz', 'ru', 'en']) ok(TOPICS.filter((topic) => topic.lang === lang).length >= 6, `enough in ${lang}`);
  for (const topic of TOPICS) for (const said of topic.says.filter((text) => text.split(' ').length > 5)) ok([topic.lang, null].includes(languageOf(said)), `${topic.id}: the learner writes ${topic.lang}`);
});

for (const topic of TOPICS) {
  Deno.test(`${topic.lang} ${topic.id}: the written answers keep every rule`, async () => {
    const result = await run(topic, written), wrong = failures(result);
    ok(result.turns.length === topic.replies.length, 'every message was answered');
    ok(!wrong.length, wrong.map((entry) => `message ${entry.at + 1}, ${entry.check}: ${entry.detail}`).join('\n'));
  });
}

Deno.test('each broken answer is caught by its own check', async () => {
  for (const bad of BAD) {
    const topic = TOPICS.find((entry) => entry.id === bad.of)!;
    const result = await run({ ...topic, replies: topic.replies.map((reply, at) => (at === bad.at ? bad.reply : reply)) }, written);
    ok(failures(result).some((entry) => entry.check === bad.why && entry.at === bad.at), `${bad.of}: expected "${bad.why}", got ${JSON.stringify(failures(result))}`);
  }
});
