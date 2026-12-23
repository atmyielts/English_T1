import { equal, ID, ok } from '../../fixture.test.ts';
import { all, CHAT, chess, reply, start } from './testkit.ts';

// Reminders go through the shared cron: once a day at the chosen time, never after a
// lesson that day, never in quiet hours, and they stop by themselves after a quiet week.

const HOUR = 3_600_000, DAY = 24 * HOUR;
async function reminded(time = 't:0930') {
  const t = await start();
  t.s.knobs.lesson = () => chess({ cards: [{ front: 'pawn', back: 'moves one square' }] });
  await t.send('chess');
  ok(t.s.data(await t.send('/reminder'), /^t:0930$/), 'times to choose from');
  await t.tap(time);
  t.s.fresh();
  const cron = async () => { const { sent } = await t.s.worker.cron(); await t.s.f.settle(); return { sent, out: t.s.fresh() }; };
  /** Moves the clock to an hour of the next local day (Tashkent, UTC+5). */
  const tomorrow = (hour: number) => { const now = t.s.now().getTime(), local = now + 5 * HOUR; t.s.advance(Math.floor(local / DAY) * DAY + DAY + hour * HOUR - 5 * HOUR - now); };
  return { ...t, cron, tomorrow };
}

Deno.test('reminders: at the chosen time, once, with the next step and the cards', async () => {
  const t = await reminded();
  t.tomorrow(9);
  equal((await t.cron()).sent, 0, 'not before the time');
  t.s.advance(HOUR);
  const { sent, out } = await t.cron();
  equal([sent, out.find((call) => call.method === 'sendMessage')?.body.chat_id], [1, CHAT], 'to this learner');
  ok(all(out).includes('Chess from zero') && all(out).includes('The board and the pieces') && all(out).includes('Cards to review today: 1'), all(out));
  ok(t.s.data(out, /^u:/) && t.s.data(out, /^r$/), 'with buttons that go on');
  equal((await t.cron()).sent, 0, 'once');
  const before = t.s.f.upstream.length;
  ok(all(await t.tap(t.s.data(out, /^u:/)!)).includes('You are on step 1 of 4'), 'the button resumes the topic');
  equal(t.s.f.upstream.length, before, 'without AI');
});

Deno.test('reminders: not on a day with a lesson, and off means off', async () => {
  const t = await reminded('t:1800');
  t.tomorrow(12);
  t.s.knobs.lesson = () => reply();
  await t.send('hello again');
  t.s.advance(7 * HOUR);
  equal((await t.cron()).sent, 0, 'already studied today');
  ok(all(await t.tap('t:off')).includes('Reminders are off'), 'turned off');
  t.tomorrow(19);
  equal((await t.cron()).sent, 0, 'nothing more');
  equal(all(await t.tap('t:2330')), '', 'quiet hours cannot be chosen');
});

Deno.test('reminders: after a quiet week the last one says so and they stop', async () => {
  const t = await reminded();
  const texts: string[] = [];
  for (let day = 0; day < 10; day++) { t.tomorrow(10); texts.push(all((await t.cron()).out)); }
  equal(texts.filter(Boolean).length, 7, 'seven days');
  ok(texts[6].includes('I will stop reminding you') && !texts[5].includes('I will stop'), 'the last one explains');
  equal((await t.s.coach.store.enrollment(ID.beta, 'any'))!.settings.reminder, null, 'and the setting says off');
});

Deno.test('reminders: set in the app, with the phone\'s time zone, and gone with everything else', async () => {
  const t = await reminded();
  const patch = (body: unknown) => t.s.f.json('PATCH', 'coach/one-settings', { token: 'tok-beta', body });
  equal((await patch({ reminder: '20:30', time_zone: 'Europe/Moscow' })).body.reminder, '20:30', 'saved');
  const view = (await t.s.f.json('GET', 'coach/one', { token: 'tok-beta' })).body;
  equal([view.reminder, view.time_zone], ['20:30', 'Europe/Moscow'], 'shown');
  equal([(await patch({ reminder: '23:00' })).status, (await patch({ reminder: '09:00', time_zone: 'Nowhere/City' })).status], [400, 400], 'checked');
  await t.send('/forget');
  await t.tap('f:yes');
  t.tomorrow(22);
  equal((await t.cron()).sent, 0, 'deleting everything stops the reminders');
});
