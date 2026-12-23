import { equal, ID, ok } from '../../fixture.test.ts';
import { all, CHAT, chess, PLAN, start } from './testkit.ts';

// The Mini App's calls: what a learner sees and changes there, only their own, without AI.

const TEXT = 'The knight moves in an L shape: two squares one way and one square to the side. It can jump over other pieces.';
async function withLesson(options: Parameters<typeof start>[0] = {}) {
  const t = await start(options);
  t.s.knobs.lesson = () => chess({ note: 'Plays with a friend', point: 'A pawn moves one square', cards: [{ front: 'pawn', back: 'moves one square' }, { front: 'rook', back: 'moves in straight lines' }], asks_question: false });
  await t.send('chess');
  t.s.fresh();
  const call = (method: string, path: string, body?: unknown, token = 'tok-beta') => t.s.f.json(method, `coach/${path}`, { token, ...(body === undefined ? {} : { body }) });
  return { ...t, call };
}

Deno.test('mini app: topics, path, notes and cards of this learner only, free of charge', async () => {
  const t = await withLesson(), before = [await t.credits(), t.s.f.upstream.length];
  const { status, body } = await t.call('GET', 'one');
  equal([status, body.access, body.cards, body.subjects.length, body.max_subjects], [200, 'open', { total: 2, due: 0 }, 1, 5], 'the overview');
  const [topic] = body.subjects;
  equal([topic.title, topic.steps.map((step: { title: string }) => step.title), topic.step, topic.notes, topic.points, topic.cards.total], ['Chess from zero', PLAN, 0, ['Plays with a friend'], [{ step: 0, text: 'A pawn moves one square' }], 2], 'the topic');
  ok(!JSON.stringify(body).includes('awaiting') && !JSON.stringify(body).includes('sessionId'), 'never the answer the coach is waiting for');
  equal((await t.call('GET', 'one', undefined, 'tok-free')).body.subjects, [], 'nobody else sees it');
  equal((await t.call('GET', 'one', undefined, 'tok-free')).body.access, 'private', 'and the app knows the coach is private');
  equal((await t.call('DELETE', 'one', { subject: topic.id }, 'tok-free')).status, 404, 'nor removes it');
  equal([await t.credits(), t.s.f.upstream.length], before, 'no AI, no charge');
});

Deno.test('mini app: today\'s cards are graded once, with the chat, and a bad card can be removed', async () => {
  const t = await withLesson();
  equal((await t.call('GET', 'one-review')).body, { left: 0, cards: [] }, 'nothing on the day they were made');
  t.s.advance(86_400_000);
  const { body } = await t.call('GET', 'one-review'), [card, other] = body.cards;
  equal([body.left, card.subject, typeof card.days[3]], [2, 'Chess from zero', 'number'], 'both cards, with the days each answer gives');
  equal((await t.call('POST', 'one-review', { card: card.id, grade: 3, stamp: card.stamp })).body, { saved: true }, 'graded');
  equal((await t.call('POST', 'one-review', { card: card.id, grade: 1, stamp: card.stamp })).body, { saved: false }, 'a second tap changes nothing');
  ok(all(await t.send('/review')).includes('left: 1'), 'the chat sees the same list');
  equal((await t.call('POST', 'one-review', { card: other.id, grade: 3, stamp: other.stamp }, 'tok-free')).body, { saved: false }, 'not for another person');
  equal((await t.call('DELETE', 'one-review', { card: other.id }, 'tok-free')).status, 404, 'nor removed by one');
  equal([(await t.call('DELETE', 'one-review', { card: other.id })).status, (await t.call('GET', 'one-review')).body.left], [200, 0], 'removed by its owner');
  equal((await t.call('POST', 'one-review', { card: card.id, grade: 5, stamp: card.stamp })).status, 400, 'only the four answers');
});

Deno.test('mini app: a text goes to its topic and is picked up in the chat', async () => {
  const t = await withLesson(), id = (await t.state()).subjects[0].id;
  equal((await t.call('POST', 'one-material', { subject: id, title: 'Knights', text: TEXT })).status, 200, 'for a topic');
  equal([(await t.state()).subjects[0].material?.title, (await t.state()).active], ['Knights', id], 'kept there');
  ok(all(await t.send('/start m')).includes('I have your text “Knights”'), 'the chat asks what to do with it');
  equal((await t.call('POST', 'one-material', { subject: null, title: 'New one', text: TEXT })).status, 200, 'for a new topic');
  equal([(await t.state()).material?.title, (await t.state()).active], ['New one', null], 'waits for one');
  ok(all(await t.send(`/start u_${id}`)).includes('Chess from zero'), 'the app\'s Continue link opens the topic');
  equal((await t.call('POST', 'one-material', { subject: 'nothere1', title: 'x', text: TEXT })).status, 404, 'an unknown topic');
  equal((await t.call('POST', 'one-material', { subject: null, title: 'x', text: 'too short' })).status, 400, 'nothing to read');
  equal((await t.call('POST', 'one-material', { subject: null, title: 'x', text: TEXT }, 'tok-free')).body.code, 'coach_private', 'only for people who may learn');
});

Deno.test('mini app: consent comes first', async () => {
  const t = await start({ consent: false });
  equal((await t.s.f.json('POST', 'coach/one-material', { token: 'tok-beta', body: { subject: null, title: 'x', text: TEXT } })).body.code, 'consent_required', 'the same step as in the chat');
});

Deno.test('mini app: language, removing a topic, deleting everything', async () => {
  const t = await withLesson(), id = (await t.state()).subjects[0].id;
  equal((await t.call('PATCH', 'one-settings', { locale: 'uz' })).body.locale, 'uz', 'the language');
  equal((await t.state()).chosen, true, 'stays what the learner chose');
  equal((await t.call('PATCH', 'one-settings', { locale: 'de' })).status, 400, 'only the three');
  equal((await t.call('DELETE', 'one', { subject: id })).status, 200, 'removed');
  equal([(await t.state()).subjects.length, (await t.s.coach.store.cards(ID.beta, 'any')).length], [0, 0], 'with its cards');
  t.s.knobs.lesson = () => chess();
  await t.send('chess again');
  equal((await t.call('DELETE', 'one', { everything: true })).status, 200, 'everything');
  equal([(await t.state()).subjects.length, [...t.s.coach.inspect.sessions.values()].filter((row) => row.userId === ID.beta).length], [0, 0], 'nothing is left');
});

Deno.test('mini app: a lesson saved at the same moment is not lost', async () => {
  const t = await withLesson(), store = t.s.coach.store, update = store.updateEnrollment.bind(store);
  let raced = false;
  store.updateEnrollment = async (id, revision, patch) => {
    if (!raced) { raced = true; const row = (await store.enrollment(ID.beta, 'any'))!; await update(row.id, row.revision, { state: { ...row.state, subjects: (row.state.subjects as { notes: string[] }[]).map((subject) => ({ ...subject, notes: [...subject.notes, 'Saved by the lesson'] })) } }); }
    return await update(id, revision, patch);
  };
  equal((await t.call('PATCH', 'one-settings', { locale: 'ru' })).body.locale, 'ru', 'the change is made');
  ok((await t.state()).subjects[0].notes.includes('Saved by the lesson'), 'on top of the lesson');
});

Deno.test('mini app: the menu button\'s sign-in works for this bot, checked by both of Telegram\'s signatures', async () => {
  const t = await start(), init = await t.s.initData('any', CHAT);
  const post = (pack: string, data: string) => t.s.worker.fetch(new Request('https://coach-bots.schood.online/miniapp/session', { method: 'POST', headers: { origin: 'https://ai.schood.online', 'content-type': 'application/json' }, body: JSON.stringify({ pack, init_data: data }) }));
  const response = await post('any', init), body = await response.json();
  equal([response.status, body.linked, body.session?.access_token], [200, true, `access-${ID.beta}`], 'this learner\'s own session');
  equal((await post('any', init.replace('700300', '700100'))).status, 401, 'changed data is refused');
  const stranger = await (await post('any', await t.s.initData('any', '799999'))).json();
  equal([stranger.linked, stranger.link_url], [false, 'https://ai.schood.online/coach/any/link'], 'an unlinked person is shown how to link');
});
