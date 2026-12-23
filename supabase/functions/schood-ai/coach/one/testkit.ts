import { ID, USERS } from '../../fixture.test.ts';
import { coachStack } from '../harness.ts';
import type { AccessMode } from './access.ts';
import { readState } from './state.ts';

// Shared by the one coach's tests: a stack with one tester, and the shapes a lesson answer takes.

export const CHAT = '700300';
export const PLAN = ['The board and the pieces', 'How each piece moves', 'Check and checkmate', 'Good first moves'];
export const reply = (over: Record<string, unknown> = {}) => ({ reply: 'A pawn moves one square forward. Where can a pawn on e2 go?', lang: 'en', steps: [], answer_was: 'no_answer', step_finished: false, asks_question: true, ...over });
export const chess = (over: Record<string, unknown> = {}) => reply({ subject: { title: 'Chess from zero', why: 'for fun', level: 'beginner' }, steps: PLAN, ...over });

export async function start(options: { access?: AccessMode; consent?: boolean; speech?: boolean; blind?: boolean } = {}) {
  const s = await coachStack({ speech: options.speech, blind: options.blind, access: options.access, users: { ...USERS, 'tok-beta': { ...USERS['tok-beta'], telegramChatId: CHAT }, 'tok-free': { ...USERS['tok-free'], telegramChatId: '700400' } } });
  if (options.consent !== false) for (const token of ['tok-beta', 'tok-free', 'tok-plus']) await s.f.json('POST', 'learner/consent', { token, body: { age_band: 'adult', accept: true } });
  const send = async (text: string, chat = CHAT, language = 'en') => { await s.user.text('any', chat, text, language); return s.fresh(); };
  const tap = async (data: string, chat = CHAT) => { await s.user.tap('any', chat, data); return s.fresh(); };
  const state = async (user = ID.beta) => readState((await s.coach.store.enrollment(user, 'any'))!.state);
  const credits = async (token = 'tok-beta') => (await s.f.json('GET', 'core/credits', { token })).body.balance.total as number;
  s.fresh();
  return { s, send, tap, state, credits };
}
export const all = (calls: { method: string; body: Record<string, unknown> }[]) => calls.filter((call) => call.method === 'sendMessage' || call.method === 'sendPhoto').map((call) => String(call.body.text ?? call.body.caption)).join('\n---\n');
