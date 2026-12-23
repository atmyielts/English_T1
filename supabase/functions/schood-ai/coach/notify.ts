import { ANY } from '../../../../packages/coach-packs/src/mod.ts';
import type { RequestContext } from '../types.ts';
import { runtimeOf } from './runtime.ts';

/**
 * The learner has just finished the age step on the site. If they came from the coach's chat,
 * the bot writes to them, after the site has its answer; a failure is logged and changes nothing.
 */
export function agreedOnSite(ctx: RequestContext): void {
  const chatId = ctx.user.telegramChatId, userId = ctx.user.id;
  if (!chatId) return;
  ctx.after(async () => {
    const rt = runtimeOf((handle) => ctx.store(handle));
    if ((await rt.store.enrollment(userId, ANY))?.status === 'active') await rt.wakeBot(userId, chatId);
  });
}
