import { quoteCredits, type Schema } from '../../../../../packages/ai-core/src/mod.ts';
import { failureError, switchesOf } from '../../ai.ts';
import type { GatewayRequest } from '../../gateway.ts';
import type { ChatMessage, RequestContext, WorkspaceAccess } from '../../types.ts';

export interface Recording { audio: Uint8Array; mime: string }

// Who may use the one coach, and who pays for a lesson message. One server setting
// decides (SCHOOD_AI_ONE_COACH_ACCESS):
//   testers       (default, and for anything unreadable) Schood admins and listed testers;
//   plans         people whose Schood AI plan includes the tutor;
//   everyone:<n>  everyone, <n> lesson messages a day without credits; after that a plan's
//                 credits, for those who have one.
// A message on credits is the tutor's own price, given back when the AI fails. A free one
// is counted before the call and given back when it fails. Neither touches the launch
// switch: "plans" lets nobody new in before the owner turns sales on.

export type AccessMode = { kind: 'testers' } | { kind: 'plans' } | { kind: 'everyone'; perDay: number };
export const MAX_PER_DAY = 100;

export function parseAccess(value: string | undefined): AccessMode {
  const setting = (value ?? '').trim().toLowerCase();
  if (setting === 'plans') return { kind: 'plans' };
  const everyone = /^everyone:(\d{1,3})$/.exec(setting), perDay = Number(everyone?.[1] ?? 0);
  if (everyone && perDay >= 1 && perDay <= MAX_PER_DAY) return { kind: 'everyone', perDay };
  if (setting && setting !== 'testers') console.error(JSON.stringify({ event: 'schood_one_coach_access_setting_invalid' }));
  return { kind: 'testers' };
}

/** The tutor's own price and routing: the coach adds no price of its own. */
export const LESSON_KEY = 'tutor.reply';
export type Way = { ok: true; pay: 'credits' | 'day' } | { ok: false; reason: 'private' | 'no_plan' | 'day_done' };

export async function wayToPay(ctx: RequestContext, mode: AccessMode, usedToday: number): Promise<Way> {
  const decision = await ctx.access(LESSON_KEY);
  if (mode.kind === 'testers') return (await ctx.plan()).beta && decision.allowed ? { ok: true, pay: 'credits' } : { ok: false, reason: 'private' };
  if (mode.kind === 'everyone' && usedToday < mode.perDay) return { ok: true, pay: 'day' };
  if (decision.allowed) return { ok: true, pay: 'credits' };
  return { ok: false, reason: mode.kind === 'everyone' ? 'day_done' : 'no_plan' };
}

/** Whether to show the coach at all (core/me): the same rule, before today's count. */
export const openTo = (mode: AccessMode, person: { beta: boolean; tutor: boolean }) => (mode.kind === 'everyone' ? true : mode.kind === 'plans' ? person.tutor : person.beta && person.tutor);

export interface LessonCall { messages: ChatMessage[]; maxTokens: number; temperature: number }
export interface LessonAI {
  json<T>(input: LessonCall & { schema: Schema<T> }): Promise<T>;
  /** Speech to text; fails with ai_unavailable while no speech provider is set up. */
  hear(recording: Recording): Promise<string>;
}

/** Runs `work` with the model paid for once, however many calls it makes; nothing is paid when it throws. */
export async function withAI<R>(ctx: RequestContext, access: WorkspaceAccess, pay: 'credits' | 'day', reference: string, options: { image: boolean }, work: (ai: LessonAI) => Promise<R>): Promise<R> {
  // Asked for here, because the model is chosen before the photo is attached.
  const requires = options.image ? { capabilities: ['vision' as const] } : undefined;
  if (pay === 'credits') return (await ctx.ai.charged({ key: LESSON_KEY, reference, mode: 'json', requires }, (session) => work({ json: (input) => session.json(input), hear: async (recording) => (await session.transcribe(recording)).text }))).result;
  const quote = quoteCredits(LESSON_KEY, []);
  const base: Omit<GatewayRequest, 'messages'> = {
    feature: quote.key, tier: quote.tier, requires: { capabilities: [...quote.requires, ...(requires?.capabilities ?? [])] }, userId: ctx.user.id, workspaceId: access.workspace.id, requestId: ctx.requestId, workspaceSwitches: switchesOf(access),
  };
  return await work({
    async json(input) {
      const { schema, ...request } = input;
      const result = await ctx.gateway.json({ ...base, ...request }, schema);
      if (result.status !== 'ok') throw failureError(result, ctx.now());
      return result.data;
    },
    async hear(recording) {
      const result = await ctx.gateway.transcribe({ ...base, ...recording });
      if (result.status !== 'ok') throw failureError(result, ctx.now());
      return result.data.text;
    },
  });
}
