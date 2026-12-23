import { SchoodAIError } from './types.ts';

// A Schood admin never gets a full session through Telegram: whoever held that Telegram
// account would hold Schood. In the coach's window they get this pass instead. It opens only
// the routes marked `coachPass` (their own topics, cards, texts and settings), which is no more
// than writing to the bot already does, and each use checks the Telegram link again.

const PREFIX = 'schood-coach-1';
const LIFE_SECONDS = 2 * 3600;
const encoder = new TextEncoder();

export interface CoachPass { token: string; user_id: string; expires_at: number }

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const decode = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
/** Its own key, so nothing else signed or checked with the service secret can pass for this. */
const keyFor = (secret: string) => crypto.subtle.importKey('raw', encoder.encode(`${PREFIX}:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export const isCoachPass = (token: string) => token.startsWith(`${PREFIX}.`);

export async function signCoachPass(secret: string, userId: string, chatId: string, now: Date): Promise<CoachPass> {
  if (!/^\d{1,20}$/.test(chatId)) throw new SchoodAIError('user_not_linked', 'This Telegram chat is not linked.', 403);
  const expiresAt = Math.floor(now.getTime() / 1000) + LIFE_SECONDS;
  const body = `${PREFIX}.${encode(encoder.encode(JSON.stringify([userId, chatId, expiresAt])))}`;
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await keyFor(secret), encoder.encode(body)));
  return { token: `${body}.${encode(signature)}`, user_id: userId, expires_at: expiresAt };
}

/** Whose pass it is, or null when it is not ours, was changed or has ended. */
export async function readCoachPass(secret: string, token: string, now: Date): Promise<{ userId: string; chatId: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== PREFIX || token.length > 400) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await keyFor(secret), decode(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`)))) return null;
    const [userId, chatId, expiresAt] = JSON.parse(new TextDecoder().decode(decode(parts[1]))) as [string, string, number];
    return typeof userId === 'string' && typeof chatId === 'string' && expiresAt * 1000 > now.getTime() ? { userId, chatId } : null;
  } catch {
    return null;
  }
}
