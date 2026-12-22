// Asking AI for one of the jobs in packages/noeos-ai. It is off until somebody turns it on, and everything else in Noeos
// works without it. Two ways to an answer: Schood's own small free share (signed in), or the person's own account at
// OpenRouter, connected with one press; then the device asks it directly and Schood sees nothing of it.
import { useSyncExternalStore } from 'react';
import type { JobName, Output } from '../../../../packages/noeos-ai/src/jobs';
import { cloud, getAccount, start } from '../account';
import { speaking, t } from '../say';

type Kept = { /** The person read what happens with the text and agreed. */ yes?: boolean; /** Nothing about AI is shown at all. */ off?: boolean; /** Their own key at OpenRouter. It stays on this device. */ key?: string };
const KEY = 'noeos.ai';
const look = (): Kept => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Kept; } catch { return {}; } };
let kept: Kept = typeof localStorage === 'undefined' ? {} : look(), left: number | undefined;
const heard = new Set<() => void>(), tell = () => heard.forEach((f) => f());
export const setAi = (k: Partial<Kept>) => { kept = { ...kept, ...k }; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* it holds until the page closes */ } tell(); };
export const useAi = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => kept, () => kept);
/** How many answers from Schood's share are left today, once it is known. */
export const leftToday = () => left;

export type Trouble = 'agree' | 'sign_in' | 'slow' | 'day' | 'plan' | 'busy' | 'off' | 'key' | 'offline' | 'bad_input' | 'failed';
export class NoAnswer extends Error { code: Trouble; constructor(code: Trouble) { super(code); this.code = code; } }
export const troubleSays = (c: Trouble): string => ({
  agree: '', sign_in: t('AI needs to know who is asking. Sign in with Schood, or connect an account of your own.'), slow: t('That was a lot of questions in one minute. Wait a moment.'), day: t('You have used today’s share of AI. It fills up again tomorrow. With an account of your own there is no such limit from us.'),
  plan: t('AI from Schood comes with a plan. You can also connect an account of your own.'),
  busy: t('AI is full right now. Try again later. Everything else works without it.'), off: t('AI is resting at the moment. Everything else works without it.'), key: t('Your AI account didn’t accept the connection. Connect it again in your settings.'), offline: t('There is no connection. AI needs one. Everything else works without it.'), bad_input: t('There is too little here to work with.'), failed: t('The answer that came back was not good enough to show you. Try once more.'),
}[c]);

const wait = (s?: AbortSignal) => (s ? AbortSignal.any([s, AbortSignal.timeout(65_000)]) : AbortSignal.timeout(65_000));
async function own<J extends JobName>(key: string, job: J, input: unknown, signal?: AbortSignal): Promise<Output<J>> {
  const { answerOf, FREE_MODELS, requestFor, Refused } = await import('../../../../packages/noeos-ai/src/jobs');
  let ready: ReturnType<typeof requestFor>; try { ready = requestFor(job, input, speaking(), FREE_MODELS); } catch { throw new NoAnswer('bad_input'); }
  for (let go = 0; go < 2; go++) {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Noeos' }, body: JSON.stringify(ready.body), signal: wait(signal) });
    if (r.status === 401 || r.status === 403) throw new NoAnswer('key'); if (r.status === 429 || r.status === 402) throw new NoAnswer('busy'); if (!r.ok) continue;
    try { return answerOf(job, ready.x, await r.json()); } catch (e) { if (!(e instanceof Refused)) throw e; }
  }
  throw new NoAnswer('failed');
}
async function schood<J extends JobName>(job: J, input: unknown, signal?: AbortSignal): Promise<Output<J>> {
  await start(); const session = (await cloud()?.auth.getSession())?.data.session; if (!session || getAccount().user === '') throw new NoAnswer('sign_in');
  const env = import.meta.env, r = await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/feedback-engine/noeos`, { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, apikey: env.VITE_SUPABASE_ANON_KEY as string, 'Content-Type': 'application/json' }, body: JSON.stringify({ job, lang: speaking(), input }), signal: wait(signal) });
  const said = await r.json().catch(() => ({})) as { result?: Output<J>; left?: number; code?: string };
  if (typeof said.left === 'number') { left = said.left; tell(); }
  if (r.ok && said.result) return said.result;
  throw new NoAnswer((['sign_in', 'slow', 'day', 'plan', 'busy', 'off', 'bad_input'] as const).find((c) => c === said.code) ?? 'failed');
}
export async function ask<J extends JobName>(job: J, input: unknown, signal?: AbortSignal): Promise<Output<J>> {
  if (!kept.yes) throw new NoAnswer('agree'); if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new NoAnswer('offline');
  try { return kept.key ? await own(kept.key, job, input, signal) : await schood(job, input, signal); }
  catch (e) { if (e instanceof NoAnswer || (signal?.aborted)) throw e; throw new NoAnswer(e instanceof TypeError ? 'offline' : 'failed'); }
}

// Connecting an account of one's own: OpenRouter asks the person, sends them back with a code, and only this device can
// turn that code into a key (OAuth with PKCE).
const web = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function connect() {
  const secret = web(crypto.getRandomValues(new Uint8Array(48))), challenge = web(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
  sessionStorage.setItem('noeos.connect', JSON.stringify({ secret, back: location.pathname + location.search }));
  location.assign(`https://openrouter.ai/auth?${new URLSearchParams({ callback_url: `${location.origin}/connect`, code_challenge: challenge, code_challenge_method: 'S256' })}`);
}
/** The way back. Gives the address the person came from, or null when it didn't work. */
export async function connected(): Promise<{ back: string; ok: boolean }> {
  let was: { secret?: string; back?: string } = {}; try { was = JSON.parse(sessionStorage.getItem('noeos.connect') ?? '{}'); } catch { /* nothing was started here */ }
  const code = new URLSearchParams(location.search).get('code'), back = was.back?.startsWith('/') && !was.back.startsWith('//') ? was.back : '/desk';
  if (!code || !was.secret) return { back, ok: false };
  try {
    const r = await fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: was.secret, code_challenge_method: 'S256' }), signal: AbortSignal.timeout(20_000) }), { key } = await r.json() as { key?: string };
    if (!key) return { back, ok: false }; sessionStorage.removeItem('noeos.connect'); setAi({ key }); return { back, ok: true };
  } catch { return { back, ok: false }; }
}
