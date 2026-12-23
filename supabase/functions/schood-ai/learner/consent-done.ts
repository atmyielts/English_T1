import type { RequestContext } from '../types.ts';

// Told once when a person's age step becomes complete (not when it is saved again).
// seams/one-coach.ts listens, so the learner area never imports the coach.

type Listener = (ctx: RequestContext) => void;
const listeners: Listener[] = [];
export const onConsentDone = (listener: Listener): void => { listeners.push(listener); };
export function consentDone(ctx: RequestContext): void { for (const listener of listeners) listener(ctx); }
