import { auth, observeAccount } from '../core/session.ts';

// The Telegram Mini App sign-in, loaded only inside Telegram (telegram.ts registers
// it). The coach pages read the signed launch data (initData, from the URL fragment
// Telegram opens them with) and exchange it for a Schood session at the coach's
// Worker:
//   1. the Worker checks Telegram's HMAC with the bot's own token (only it
//      holds it) and finds the linked Schood account through telegram-link;
//   2. the schood-ai function checks Telegram's Ed25519 signature again with the
//      bot's public id and signs the person in with a normal Supabase session.
// The session then lives in the same auth client as on the web. A Schood admin gets a pass
// for the coach's own pages instead; it is kept only in this window's memory. Nothing here needs
// Telegram's script: the two calls the app makes to the Telegram client are posted
// directly.

const WORKER = String(import.meta.env.VITE_COACH_BOTS_URL || 'https://coach-bots.schood.online').replace(/\/+$/, '');
import { launch } from './telegram.ts';

/** Talks to the Telegram client that hosts the Mini App (mobile, desktop or web). */
export function telegramEvent(type: string, data: Record<string, unknown> = {}) {
  const w = window as unknown as { TelegramWebviewProxy?: { postEvent(type: string, data: string): void } };
  try {
    if (w.TelegramWebviewProxy?.postEvent) w.TelegramWebviewProxy.postEvent(type, JSON.stringify(data));
    else if (window.parent !== window) window.parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), 'https://web.telegram.org');
  } catch { /* outside Telegram */ }
}
export const insideTelegram = () => !!launch;
/**
 * Opens a page outside the Mini App: a t.me link in Telegram, anything else (sign-in, linking the
 * account) in the person's own browser, where they are usually signed in already. Without
 * `try_browser` phones use Telegram's built-in browser, which knows none of their logins.
 */
export function openOutside(url: string) {
  if (!launch) window.open(url, '_blank', 'noopener');
  else if (url.startsWith('https://t.me/')) telegramEvent('web_app_open_tg_link', { path_full: url.slice('https://t.me'.length) });
  else telegramEvent('web_app_open_link', { url, try_browser: 'chrome' });
}

export type TelegramLink = { state: 'idle' | 'working' | 'linked' | 'unlinked' | 'failed'; linkUrl: string | null; code: string | null };
let link: TelegramLink = { state: 'idle', linkUrl: null, code: null };
const listeners = new Set<() => void>();
const publish = (next: TelegramLink) => { link = next; for (const listener of listeners) listener(); };
export const telegramLink = () => link;
export function onTelegramLink(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

interface Pass { token: string; user_id: string; expires_at: number }
let pass: Pass | null = null;
const passNow = () => (pass && pass.expires_at * 1000 > Date.now() + 60_000 ? pass : null);

let exchanging: Promise<void> | null = null;
function exchange(): Promise<void> {
  if (!launch || !auth || passNow()) return Promise.resolve();
  exchanging ??= (async () => {
    const { data } = await auth.getSession();
    if (data.session) { publish({ ...link, state: 'linked' }); return; }
    publish({ ...link, state: 'working' });
    try {
      const response = await fetch(`${WORKER}/miniapp/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack: 'any', init_data: launch.initData }), signal: AbortSignal.timeout(20_000) });
      const payload = await response.json().catch(() => ({})) as { linked?: boolean; link_url?: string; code?: string; session?: { access_token: string; refresh_token: string }; pass?: Pass };
      if (response.ok && payload.linked && payload.session) {
        const { error } = await auth.setSession({ access_token: payload.session.access_token, refresh_token: payload.session.refresh_token });
        publish({ state: error ? 'failed' : 'linked', linkUrl: null, code: error ? 'session_unavailable' : null });
      } else if (response.ok && payload.linked && payload.pass) {
        pass = payload.pass;
        publish({ state: 'linked', linkUrl: null, code: null });
      } else if (response.ok && payload.linked === false) {
        publish({ state: 'unlinked', linkUrl: payload.link_url ?? null, code: null });
      } else {
        publish({ state: 'failed', linkUrl: null, code: payload.code ?? 'telegram_invalid' });
      }
    } catch {
      publish({ state: 'failed', linkUrl: null, code: 'network' });
    } finally {
      exchanging = null;
    }
  })();
  return exchanging;
}

/** Tries the sign-in again after a failure (no connection, or Schood was busy). */
export const retrySignIn = () => { void exchange().then(() => reached?.()); };
let reached: (() => void) | null = null;

/** The session source's work (telegram.ts delegates here). */
export async function token(): Promise<string | null> {
  await exchange();
  const held = passNow();
  if (held) return held.token;
  const { data } = await auth!.getSession();
  return data.session?.access_token ?? null;
}
export function observe(changed: (userId: string) => void): () => void {
  let stop = () => {};
  let closed = false;
  const start = () => { if (closed) return; stop(); stop = () => {}; const held = passNow(); if (held) changed(held.user_id); else stop = observeAccount(changed); };
  reached = start;
  void exchange().then(start);
  return () => { closed = true; reached = null; stop(); };
}
export function signIn() { if (link.linkUrl) openOutside(link.linkUrl); }
export async function signOut() { pass = null; await auth?.signOut({ scope: 'local' }); }
