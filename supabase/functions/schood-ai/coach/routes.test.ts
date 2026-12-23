import { equal, ID, ok, SECRET, USERS } from '../fixture.test.ts';
import { chess, start } from './one/testkit.ts';
import { coachStack } from './harness.ts';
import { OLD_COACHES, resultLabel } from './old-coaches.ts';
import type { Certificate } from './store.ts';

// The coach area's service routes, which only the worker may call, and the certificates of the
// retired subject coaches, which stay valid. The coach itself: one/*.test.ts.

const event = { type: 'text', text: 'hi', messageId: 1, date: 1 };

Deno.test('coach routes: worker-only routes, the update body and Mini App sign-in checks', async () => {
  const s = await coachStack();
  for (const path of ['coach/update', 'coach/poll-sent', 'coach/miniapp-session']) {
    equal((await s.f.json('POST', path, { token: 'tok-plus', body: { pack: 'any' } })).status, 403, `${path} is for the worker only`);
  }
  const call = (body: unknown) => s.f.worker('coach/update', 'POST', ID.plus, '700100', body);
  equal((await call({ pack: 'any', update_id: 1, event: { type: 'teleport' } })).status, 400, 'unknown event');
  equal((await call({ pack: 'any', update_id: 2, event: { type: 'voice', audio: 'not base64!', mime: 'audio/ogg', duration: 3, fileId: 'f', fileUniqueId: 'u', messageId: 1, date: 1 } })).status, 400, 'audio must be base64');
  equal((await s.f.worker('coach/update', 'POST', ID.plus, '700999', { pack: 'any', update_id: 3, event })).status, 403, 'the chat must be linked to that account');

  const init = await s.initData('any', '700100');
  const mint = (chat: string, data: string) => s.f.worker('coach/miniapp-session', 'POST', chat === '700100' ? ID.plus : ID.student, chat, { pack: 'any', init_data: data });
  equal((await mint('700100', init)).status, 200, 'a valid sign-in');
  equal((await (await mint('700200', init)).json()).reason, 'telegram_user', 'Telegram data for someone else is refused');
  equal((await mint('700100', init.replace('Dilnoza', 'Dilnozb'))).status, 401, 'tampered data is refused');
  s.advance(2 * 86_400_000);
  equal((await (await mint('700100', init)).json()).reason, 'telegram_expired', 'old launch data is refused');
});

Deno.test('coach routes: a Schood admin gets a pass for the coach pages only, never a session', async () => {
  const token = Object.entries(USERS).find(([, user]) => user.id === ID.admin)![0], CHAT = '700300';
  const s = await coachStack({ users: { ...USERS, [token]: { ...USERS[token as keyof typeof USERS], telegramChatId: CHAT } } as typeof USERS });
  const init = await s.initData('any', CHAT);
  const open = async () => (await (await s.f.worker('coach/miniapp-session', 'POST', ID.admin, CHAT, { pack: 'any', init_data: init })).json()) as { pass?: { token: string; user_id: string; expires_at: number }; session?: unknown };
  const { pass, session } = await open();
  equal([session, pass!.user_id, s.f.memory.audit.some((entry) => entry.event === 'core.coach_pass_issued'), s.f.memory.audit.some((entry) => entry.event === 'core.session_issued')], [undefined, ID.admin, true, false], 'a pass, on record, and no session');
  const use = (method: string, path: string, value = pass!.token, body?: unknown) => s.f.call(method, path, { token: null, headers: { authorization: `Bearer ${value}` }, ...(body === undefined ? {} : { body }) });
  equal((await use('GET', 'coach/one')).status, 200, 'their topics');
  equal((await use('PATCH', 'coach/one-settings', pass!.token, { locale: 'uz' })).status, 200, 'their settings');
  equal((await use('GET', 'coach/one-review')).status, 200, 'their cards');
  for (const path of ['core/me', 'core/credits', 'coach/certificates', 'learner/consent', 'admin/settings', 'admin/models']) equal((await use('GET', path)).status === 200, false, `${path} stays shut`);
  equal((await use('GET', 'core/me')).status, 401, 'the rest of Schood does not know the pass');
  equal((await use('POST', 'coach/update', pass!.token, { pack: 'any' })).status, 401, 'nor do the bot\'s own routes');
  const [head, body, signature] = pass!.token.split('.');
  const forged = btoa(JSON.stringify([ID.plus, '700100', pass!.expires_at])).replace(/=+$/, '');
  equal((await use('GET', 'coach/one', `${head}.${forged}.${signature}`)).status, 401, 'nobody can change whose pass it is');
  equal((await use('GET', 'coach/one', `${head}.${body}.`)).status, 401, 'an unsigned pass');
  s.advance(2 * 3_600_000 + 1000);
  equal((await use('GET', 'coach/one')).status, 401, 'it ends after two hours');
});

Deno.test('coach routes: the retired coaches answer to nothing', async () => {
  const s = await coachStack();
  for (const pack of Object.keys(OLD_COACHES)) {
    equal((await s.f.worker('coach/update', 'POST', ID.plus, '700100', { pack, update_id: 1, event })).status, 404, `${pack}: no lessons`);
    equal((await s.f.json('GET', 'coach/link', { token: 'tok-plus', query: { pack } })).status === 200, false, `${pack}: no link`);
    equal((await s.f.json('POST', 'coach/link', { token: 'tok-plus', body: { pack } })).status, 404, `${pack}: no link`);
  }
  for (const path of ['coach/home', 'coach/dashboard', 'coach/plan', 'coach/report', 'coach/samples', 'coach/costs', 'coach/scripts', 'coach/team', 'coach/session']) equal((await s.f.json('GET', path, { token: 'tok-plus' })).status, 404, path);
  equal(s.f.memory.calls.length, 0, 'no model call');
});

const CERTIFICATE: Certificate = {
  id: '00000000-0000-4000-8000-00000000c001', code: '7K3M9QX2P4TA', userId: ID.plus, pack: 'ielts', packVersion: '1.0.0', milestone: 'speaking-6', rubric: 'ielts.speaking',
  level: 6, levelLabel: '6.0', displayName: 'Dilnoza', evidence: [], issuedAt: '2026-10-30T00:00:00.000Z', revokedAt: null,
};

Deno.test('coach routes: a certificate of a retired coach can still be listed, checked and revoked', async () => {
  const s = await coachStack({ certificates: [{ ...CERTIFICATE }] });
  const mine = await s.f.json('GET', 'coach/certificates', { token: 'tok-plus' });
  equal([mine.body.certificates.length, mine.body.certificates[0].url], [1, 'https://ai.schood.online/coach/verify/7K3M9QX2P4TA'], 'listed with its share link');
  const valid = await s.verify('7K3M-9QX2-P4TA');
  equal([valid.status, valid.body.certificate.revoked, valid.body.certificate.display_name], [200, false, 'Dilnoza'], 'anyone can check it, with no sign-in');
  ok(JSON.stringify(valid.body).includes('IELTS Coach'), 'with the name it was issued under');
  ok(!JSON.stringify(valid.body).includes(ID.plus) && !JSON.stringify(valid.body).includes('dilnoza@'), 'and no account details');
  equal((await s.f.json('DELETE', 'coach/certificates', { token: 'tok-free', body: { id: CERTIFICATE.id } })).status, 404, 'nobody else can revoke it');
  equal((await s.f.json('DELETE', 'coach/certificates', { token: 'tok-plus', body: { id: CERTIFICATE.id } })).status, 200, 'its owner can');
  equal((await s.verify(CERTIFICATE.code)).body.certificate.revoked, true, 'and the check says so');
  equal((await s.verify('0000-0000-0000')).status, 404, 'an unknown code');
});

Deno.test('retired coaches: every name and result is there in three languages', () => {
  equal(Object.keys(OLD_COACHES).sort(), ['career', 'ielts', 'maths', 'sales', 'speaking', 'speech']);
  for (const [id, coach] of Object.entries(OLD_COACHES)) for (const locale of ['uz', 'ru', 'en'] as const) ok(coach.name[locale], `${id} ${locale}`);
  equal([resultLabel('band', 6), resultLabel('band', 6.5)], ['6.0', '6.5'], 'IELTS bands');
});

Deno.test('coach routes: the cron routes take the worker secret alone and respect notification settings', async () => {
  const t = await start(), s = t.s;
  // Only the secret: a person's session or a wrong secret is refused.
  const system = (path: string, body: unknown, secret = SECRET) => s.f.call('POST', path, { token: null, origin: null, headers: { 'x-schood-service-secret': secret }, body });
  equal((await system('coach/system-due', {}, 'wrong-secret-0123456789abcdef0123456789')).status, 401, 'a wrong secret');
  ok([401, 403].includes((await s.f.json('POST', 'coach/system-due', { token: 'tok-beta', body: {} })).status), 'a person cannot call the cron');
  // Someone sets a reminder, then turns Telegram delivery off in Settings → Notifications.
  s.knobs.lesson = () => chess();
  await t.send('chess');
  await t.tap('t:1800');
  s.advance(86_400_000 + 7.5 * 3_600_000); // the next day, 18:30 in Tashkent
  const prefs = await s.f.json('GET', 'core/notify-prefs', { token: 'tok-beta' });
  equal(prefs.body.kinds.filter((kind: { key: string }) => kind.key.startsWith('coach.')).map((kind: { key: string }) => kind.key), ['coach.any'], 'one kind of notification to mute');
  const set = (change: Record<string, unknown>) => s.f.json('PUT', 'core/notify-prefs', { token: 'tok-beta', body: { ...prefs.body.prefs, delivery: ['telegram', 'web'], muted: [], ...change } });
  const due = async () => (await (await system('coach/system-due', { limit: 10 })).json()).deliveries as { id: string; pack: string; chatId: string }[];
  await set({ delivery: ['web'] });
  equal((await due()).length, 0, 'no Telegram reminder when Telegram delivery is off');
  equal(s.coach.inspect.deliveries.at(-1)?.reason, 'delivery_off', 'logged as skipped');
  s.advance(86_400_000);
  await set({ muted: ['coach'] });
  equal((await due()).length, 0, 'muted');
  s.advance(86_400_000);
  await set({});
  const [delivery] = await due();
  equal([delivery?.pack, delivery?.chatId], ['any', '700300'], 'the reminder goes out again');
  equal((await (await system('coach/system-delivered', { results: [{ id: delivery.id, status: 'blocked', reason: 'bot_blocked' }] })).json()).updated, 1, 'the outcome is recorded');
  equal((await system('coach/system-due', { limit: 99 })).status, 400, 'the batch is bounded');
});

Deno.test('coach routes: a reminder left over from a retired coach is turned off, not sent', async () => {
  const s = await coachStack();
  const enrollment = await s.coach.store.ensureEnrollment({ userId: ID.plus, workspaceId: '00000000-0000-4000-8000-00000000d001', pack: 'ielts', packVersion: '1.0.0', locale: 'uz' });
  await s.coach.store.saveSchedule({ enrollmentId: enrollment.id, userId: ID.plus, pack: 'ielts', kind: 'daily', localTime: '09:00', weekday: null, timeZone: 'Asia/Tashkent', nextAt: s.now().toISOString(), lastSlot: null, enabled: true });
  s.advance(60_000);
  equal(await s.worker.cron(), { sent: 0, failed: 0, blocked: 0 }, 'nothing sent');
  equal((await s.coach.store.schedule(enrollment.id, 'daily'))!.enabled, false, 'and off for good');
});
