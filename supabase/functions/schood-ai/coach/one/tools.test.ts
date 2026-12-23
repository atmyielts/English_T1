import { anyPlain } from '../../../../../packages/coach-packs/src/mod.ts';
import { equal, ID, ok } from '../../fixture.test.ts';
import type { LessonAsk } from '../harness.ts';
import { fitting, outline, partsOf } from './material.ts';
import { wrongSums } from './maths.ts';
import { all, CHAT, reply, start } from './testkit.ts';
import { wikiAddress } from './wiki.ts';

// The coach's tools: quizzes, cards, look-ups, the learner's own material, photos, voice
// and practice. Each is checked for what it does and for what it must never pretend.

const lesson = (over: Record<string, unknown> = {}) => reply({ subject: { title: 'Spanish from zero' }, steps: ['Greetings', 'Numbers', 'Food', 'Travel'], ...over });
async function learning(options: Parameters<typeof start>[0] = {}) {
  const t = await start(options);
  t.s.knobs.lesson = () => lesson({ asks_question: false });
  await t.send('spanish');
  return t;
}

Deno.test('a wrong sum is found when a word follows it; algebra and percent are left alone', () => {
  const right = (text: string) => wrongSums(text).map((sum) => sum.right);
  equal([right('0.25 × 480 = 130 bo‘ladi'), right('60 * 3 = 170 км'), right('12 × 7 = 85.')], [['120'], ['180'], ['84']]);
  for (const fine of ['60 * 3 = 180 км', '2 + 3 = 5x', '10 - 4 = 2 x', '3 / 4 = 75%', '3 / 4 = 75 %', '2x + 3 = 11', '22 / 7 = 3.14']) equal(right(fine), [], fine);
});

Deno.test('quiz: Telegram checks it, the answer is counted without AI, and a right one can close the step', async () => {
  const t = await learning();
  t.s.knobs.lesson = () => reply({ reply: 'Hola means hello.', asks_question: false, quiz: { question: 'What does «hola» mean?', options: ['hello', 'goodbye', 'please'], answer: 'hello', why: 'It is a greeting.' } });
  const out = await t.send('next'), poll = out.find((call) => call.method === 'sendPoll')!;
  const options = (poll.body.options as { text: string }[]).map((option) => option.text), right = poll.body.correct_option_id as number;
  equal([poll.body.type, options[right], poll.body.explanation], ['quiz', 'hello', 'It is a greeting.'], 'a Telegram quiz with the right key');
  const before = [await t.credits(), t.s.f.upstream.length];
  await t.s.user.poll('any', CHAT, 'poll-1', right);
  ok(all(t.s.fresh()).includes('Right!'), 'says so');
  equal([await t.credits(), t.s.f.upstream.length], before, 'no AI, no charge');
  equal((await t.state()).subjects[0].checks, { asked: 1, right: 1 }, 'counted once');
  await t.s.user.poll('any', CHAT, 'poll-1', right);
  equal([(await t.state()).subjects[0].checks.asked, t.s.fresh().filter((call) => call.method === 'sendMessage').length], [1, 0], 'not twice');
  const asks: LessonAsk[] = [];
  t.s.knobs.lesson = (input) => { asks.push(input); return reply({ step_finished: true }); };
  await t.tap('c');
  equal([asks[0].data.current_subject.quiz_result, (await t.state()).subjects[0].step, (await t.state()).subjects[0].checks.asked], ['right', 1, 1], 'the model is told, the step closes, nothing is counted again');
  ok(asks[0].messages.some((message) => String(message.content).includes('[Quiz answer]') && String(message.content).includes('(right)')), 'and it is in the transcript');
});

Deno.test('quiz: a wrong answer, a typed answer, and a quiz with no key', async () => {
  const t = await learning();
  const quiz = { question: 'gracias = ?', options: ['thanks', 'sorry'], answer: 'thanks' };
  t.s.knobs.lesson = () => reply({ asks_question: false, quiz });
  let poll = (await t.send('quiz me')).find((call) => call.method === 'sendPoll')!;
  await t.s.user.poll('any', CHAT, 'poll-1', 1 - (poll.body.correct_option_id as number));
  ok(all(t.s.fresh()).includes('The right answer is: thanks'), 'names the right answer');
  // The model says wrong; the key says right.
  poll = (await t.send('another')).find((call) => call.method === 'sendPoll')!;
  t.s.knobs.lesson = (input) => { equal(input.data.current_subject.calculator_check.is_right, true, 'checked by the key'); return reply({ answer_was: 'wrong', step_finished: true }); };
  await t.send(String((poll.body.correct_option_id as number) + 1));
  equal((await t.state()).subjects[0].step, 1, 'the key wins');
  t.s.knobs.lesson = () => reply({ asks_question: false, quiz: { ...quiz, answer: 'thank you' } });
  const out = await t.send('more');
  ok(!out.some((call) => call.method === 'sendPoll') && all(out).includes('1) thanks'), 'without a key it is a plain question');
});

Deno.test('cards: saved once, due tomorrow, reviewed on the shared scheduler without AI, deleted with the subject', async () => {
  const t = await learning();
  t.s.knobs.lesson = () => reply({ cards: [{ front: 'hola', back: 'hello' }, { front: 'Hola ', back: 'hi' }, { front: 'gracias', back: 'thank you' }] });
  ok(all(await t.send('ok')).includes('New cards to review: 2'), 'the same word is one card');
  ok(!all(await t.send('again')).includes('New cards'), 'and is not added again');
  ok(all(await t.send('/review')).includes('Nothing left to review today'), 'not on the same day');
  t.s.advance(86_400_000);
  const calls = t.s.f.upstream.length, first = await t.send('/review');
  ok(all(first).includes('left: 2') && !all(first).includes('hello'), 'the front only');
  const shown = await t.tap(t.s.data(first, /^rs:/)!);
  ok(all(shown).includes('hello') || all(shown).includes('thank you'), 'then the back');
  const good = t.s.data(shown, /:3:/)!;
  await t.tap(good);
  equal((await t.tap(good)).some((call) => call.method === 'answerCallbackQuery' && call.body.text === anyPlain('en', 'old_button')), true, 'a second tap changes nothing');
  equal(await t.s.coach.store.countDue(ID.beta, 'any', t.s.now().toISOString()), 1, 'one left');
  equal(t.s.f.upstream.length, calls, 'no AI');
  const id = (await t.state()).active!;
  await t.tap(`dy:${id}`);
  equal((await t.s.coach.store.cards(ID.beta, 'any')).length, 0, 'gone with the subject');
});

Deno.test('look-up: the article is read, credited only when used, in one charge; without it the first answer stands', async () => {
  const t = await learning();
  t.s.wiki.set('Paella', 'Paella is a rice dish from Valencia. '.repeat(20));
  const before = await t.credits(), asks: LessonAsk[] = [];
  t.s.knobs.lesson = (input) => { asks.push(input); return asks.length === 1 ? reply({ reply: 'A rice dish, I think.', look_up: 'Paella' }) : reply({ reply: 'Paella comes from Valencia.', source_used: true, steps: ['x', 'y', 'z', 'w'] }); };
  const out = all(await t.send('what is paella?'));
  ok(out.includes('Paella comes from Valencia.') && out.includes('<a href="https://en.wikipedia.org/wiki/Paella">Wikipedia, Paella</a> (CC BY-SA)'), 'the answer with its source');
  equal([asks.length, before - await t.credits(), (await t.state()).subjects[0].proposal], [2, 1, null], 'two calls, one credit, the plan untouched');
  ok(t.s.wikiCalls.every((url) => new URL(url).hostname === 'en.wikipedia.org'), 'only Wikipedia');
  let n = 0;
  t.s.knobs.lesson = () => (++n === 1 ? reply({ reply: 'First.', look_up: 'Paella' }) : reply({ reply: 'Second.' }));
  ok(!all(await t.send('and?')).includes('Wikipedia'), 'no credit to an article that was not used');
  t.s.knobs.lesson = () => reply({ reply: 'I am not sure; check a map.', look_up: 'Nowhere at all' });
  ok(all(await t.send('where?')).includes('I am not sure; check a map.'), 'nothing found: the first answer, no source');
});

Deno.test('material: a long text, a file and a Wikipedia link are kept free of charge, then taught from', async () => {
  const t = await start();
  const text = `Photosynthesis for class 7\n${'Plants make sugar from light, water and carbon dioxide. '.repeat(40)}`;
  const before = await t.credits(), out = await t.send(text);
  ok(all(out).includes('I have your text “Photosynthesis for class 7”'), 'asks what to do');
  equal([await t.credits(), t.s.f.upstream.length], [before, 0], 'free');
  ok(all(await t.send(`Part two. ${'Chlorophyll is green. '.repeat(80)}`)).includes('I added this part'), 'a long paste is joined');
  const asks: LessonAsk[] = [];
  t.s.knobs.lesson = (input) => { asks.push(input); return lesson({ subject: { title: 'Photosynthesis' } }); };
  await t.tap(t.s.data(out, /^m:explain/)!);
  ok(asks[0].data.material.text.includes('Plants make sugar') && asks[0].data.material.outline.length > 2, 'the model gets the text and its outline');
  ok(String(asks[0].data.the_learner_pressed).startsWith('explain the material'), 'and what was asked');
  const subject = (await t.state()).subjects[0];
  equal([!!subject.material, (await t.state()).material], [true, null], 'the text belongs to the new subject');

  t.s.wiki.set('Chlorophyll', 'Chlorophyll is any of several green pigments. '.repeat(20));
  ok(all(await t.send('https://en.wikipedia.org/wiki/Chlorophyll')).includes('“Chlorophyll”'), 'a Wikipedia link is read');
  equal([...t.s.coach.inspect.turns.values()].filter((turn) => turn.kind === 'material').length, 1, 'one text at a time; the old one is deleted');
  const calls = t.s.wikiCalls.length;
  for (const link of ['https://example.com/a', 'http://169.254.169.254/latest', 'https://en.wikipedia.org.evil.example/wiki/X']) ok(all(await t.send(link)).includes('cannot open this link'), link);
  equal(t.s.wikiCalls.length, calls, 'nothing else is fetched');
  t.s.knobs.lesson = (input) => { ok(!!input.data.links, 'the model knows the link was not opened'); return reply(); };
  await t.send('what do you think about https://example.com/a and photosynthesis in general?');

  await t.s.user.document('any', CHAT, 'notes.txt', 'text/plain', 'My notes about leaves and roots.');
  ok(all(t.s.fresh()).includes('“notes”'), 'a text file is read');
  await t.s.user.document('any', CHAT, 'book.pdf', 'application/pdf', '%PDF');
  {
    const out = t.s.fresh();
    ok(all(out).includes('cannot open this file in the chat') && t.s.buttons(out).some((button) => button.web_app?.url.endsWith('/coach/any/add')), 'a PDF is not, and it says where to add it');
  }
  await t.tap(`dy:${subject.id}`);
  equal(t.s.coach.inspect.sessions.size, 0, 'removed with the subject');
});

Deno.test('material is not kept for someone who may not learn yet', async () => {
  const t = await start({ consent: false });
  ok(all(await t.send('A long text. '.repeat(200))).includes('enter your age'), 'consent first');
  equal(t.s.coach.inspect.turns.size, 0, 'nothing stored');
});

Deno.test('checking the learner\'s own text: feedback quotes only what they wrote', async () => {
  const t = await learning();
  const out = await t.send(`Mi casa es muy grande y yo gusta mucho.\n${'Vivo en Tashkent con mi familia. '.repeat(60)}`);
  t.s.knobs.lesson = () => reply({ reply: 'Work on gustar first.', asks_question: false, feedback: { strong: [{ quote: 'Vivo en Tashkent', comment: 'Correct verb form.' }, { quote: 'Me encanta la playa', comment: 'invented' }], improve: [{ quote: 'yo gusta mucho', better: 'me gusta mucho', why: 'gustar takes me' }] } });
  const text = all(await t.tap(t.s.data(out, /^m:check/)!));
  ok(text.includes('«Vivo en Tashkent»') && text.includes('«yo gusta mucho» → «me gusta mucho»'), 'their own words');
  ok(!text.includes('playa'), 'an invented quote is dropped');
});

Deno.test('photo: read by a model that can see, for the same charge; said plainly when it cannot', async () => {
  const t = await learning();
  const asks: LessonAsk[] = [];
  t.s.knobs.lesson = (input) => { asks.push(input); return reply({ photo_text: 'Ejercicio 3: conjugar «hablar»' }); };
  await t.s.user.photo('any', CHAT, 'exercise 3');
  const parts = asks[0].messages.at(-1)!.content as { type: string }[];
  equal([parts.length, asks[0].said], [2, 'exercise 3'], 'the picture and the caption');
  ok([...t.s.coach.inspect.turns.values()].some((turn) => turn.content.startsWith('[Photo] Ejercicio 3') && turn.inputMode === 'photo'), 'what it said is remembered, not the picture');
  const blind = await learning({ blind: true }), before = await blind.credits();
  await blind.s.user.photo('any', CHAT);
  ok(all(blind.s.fresh()).includes('cannot read photos at the moment'), 'says so');
  equal(await blind.credits(), before, 'no charge');
});

Deno.test('voice: written down and answered when a speech provider is set up; otherwise a polite no without a charge', async () => {
  const t = await learning();
  t.s.knobs.lesson = (input) => { ok(input.said.startsWith('me llamo Dilnoza'), 'heard'); return reply(); };
  await t.s.user.voice('any', CHAT, 'me llamo Dilnoza y vivo en Tashkent con mi familia '.repeat(3));
  ok(all(t.s.fresh()).includes('I heard: me llamo Dilnoza'), 'shows what it heard');
  await t.s.user.voice('any', CHAT, 'x'.repeat(200), 400);
  ok(all(t.s.fresh()).includes('under 3 minutes'), 'not too long');
  const deaf = await learning({ speech: false }), before = await deaf.credits();
  await deaf.s.user.voice('any', CHAT, 'hola '.repeat(40));
  ok(all(deaf.s.fresh()).includes('cannot listen to voice messages yet'), 'says so');
  equal(await deaf.credits(), before, 'no charge');
});

Deno.test('practice: a role play goes on until it is finished, then feedback on the learner\'s own lines', async () => {
  const t = await learning();
  const menu = await t.send('/practice');
  const asks: LessonAsk[] = [];
  t.s.knobs.lesson = (input) => { asks.push(input); return reply({ reply: '¿Qué desea tomar?', activity: 'role_play', asks_question: false }); };
  const begun = await t.tap(t.s.data(menu, /^a:role_play/)!);
  ok(t.s.data(begun, /^a:end/), 'can be finished at any time');
  await t.send('Un café, por favor');
  ok(String(asks[1].data.current_subject.practice.rules).includes('Stay in the role'), 'the rules of the role play');
  for (let i = 0; i < 10; i++) await t.send(`linea ${i}`);
  equal(asks.at(-1)!.data.current_subject.practice.now, 'End it with this message and give feedback.', 'it does not go on for ever');
  t.s.knobs.lesson = () => reply({ reply: 'Good work.', asks_question: false, feedback: { strong: [{ quote: 'Un café, por favor', comment: 'Polite.' }], improve: [] } });
  const end = await t.tap('a:end');
  ok(all(end).includes('«Un café, por favor»'), 'feedback');
  equal([(await t.state()).subjects[0].activity, (await t.tap('a:end')).some((call) => call.method === 'sendMessage')], [null, false], 'over');
  const code = await t.send('/practice');
  t.s.knobs.lesson = (input) => { asks.push(input); return reply({ activity: 'code' }); };
  await t.tap(t.s.data(code, /^a:code/)!);
  await t.send('print(1)');
  ok(String(asks.at(-1)!.data.current_subject.practice.rules).includes('you cannot run it'), 'code is read, never run');
});

Deno.test('the pieces: addresses, parts of a text, what fits a question', () => {
  equal(wikiAddress('https://uz.m.wikipedia.org/wiki/Amir_Temur?x=1'), { lang: 'uz', title: 'Amir Temur' }, 'a mobile address');
  for (const bad of ['http://en.wikipedia.org/wiki/X', 'https://en.wikipedia.org/w/index.php', 'https://user@evil.example/wiki/X', 'https://wikipedia.org.evil/wiki/X', 'nonsense']) equal(wikiAddress(bad), null, bad);
  const text = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} about ${i === 20 ? 'volcanoes and lava' : 'gardens'} ${'word '.repeat(110)}`).join('\n');
  ok(partsOf(text).every((part) => part.length <= 700) && outline(text).length === partsOf(text).length, 'parts');
  const chosen = fitting(text, 'tell me about volcanoes');
  ok(chosen.includes('volcanoes') && chosen.length <= 4_400, 'the part that answers');
  ok(fitting(text, 'xyz').startsWith('Paragraph 0'), 'otherwise the beginning');
});
