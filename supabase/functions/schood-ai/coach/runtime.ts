import { defineStore, type StoreHandle } from '../stores.ts';
import { parseAccess, type AccessMode } from './one/access.ts';
import { createMemoryCoachStore } from './store-memory.ts';
import { createPostgresCoachStore, type CoachDatabase } from './store-postgres.ts';
import type { CoachStore } from './store.ts';

// What the coach area runs on, through core's area stores (stores.ts):
//   - `coachStore`: the coach_* tables (Postgres when deployed, the memory twin in
//     tests and dev stacks);
//   - `coachServices`: the coach settings (SCHOOD_AI_COACH_APP_URL, SCHOOD_AI_ONE_COACH_*).

export interface CoachBot { id: string | null; username: string | null }
export interface CoachConfig {
  /** The Schood AI app (Mini App screens, certificate pages). */
  appUrl: string;
  /** The bot's numeric id (for Mini App signatures) and username (for t.me links). Not secret. */
  bot: CoachBot;
  /** Telegram's Ed25519 public key for Mini App data (hex). */
  telegramPublicKey: string;
  /** Who may use the one coach (one/access.ts). */
  oneAccess: AccessMode;
}
export interface CoachServices {
  config: CoachConfig;
  /** For Wikipedia (one/wiki.ts), the only site the one coach reads. */
  fetch: typeof fetch;
  /** Asks the bot's worker to write to a learner who has just agreed on the site (coach/ready says what). */
  wakeBot(userId: string, chatId: string): Promise<void>;
}
export interface CoachRuntime extends CoachServices {
  store: CoachStore;
}

/** Telegram's production key for validating Mini App data without the bot token (core.telegram.org/bots/webapps). */
export const TELEGRAM_PRODUCTION_KEY = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';

/** `123456789:SchoodCoachBot` (SCHOOD_AI_ONE_COACH_BOT): the bot's id and username. */
export function parseBot(value: string | undefined): CoachBot {
  const [id, username] = (value ?? '').split(':').map((part) => part.trim());
  return { id: /^\d{5,20}$/.test(id) ? id : null, username: /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(username ?? '') ? username : null };
}

export function configFromEnv(read: (name: string) => string | undefined): CoachConfig {
  const appUrl = (read('SCHOOD_AI_COACH_APP_URL') ?? 'https://ai.schood.online').replace(/\/+$/, '');
  return {
    appUrl: /^https:\/\/[a-z0-9.-]+$/i.test(appUrl) || /^http:\/\/localhost(:\d+)?$/.test(appUrl) ? appUrl : 'https://ai.schood.online',
    bot: parseBot(read('SCHOOD_AI_ONE_COACH_BOT')),
    telegramPublicKey: TELEGRAM_PRODUCTION_KEY,
    oneAccess: parseAccess(read('SCHOOD_AI_ONE_COACH_ACCESS')),
  };
}

const WORKER = 'https://coach-bots.schood.online';
async function wakeBot(secret: string | undefined, userId: string, chatId: string): Promise<void> {
  if (!secret) return;
  const response = await fetch(`${WORKER}/ready`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-schood-service-secret': secret },
    body: JSON.stringify({ user_id: userId, chat_id: chatId }), signal: AbortSignal.timeout(5_000),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error(`coach worker answered ${response.status}`);
}

export const coachStore = defineStore<CoachStore>('coach', {
  postgres: (db) => createPostgresCoachStore(db as unknown as CoachDatabase),
  memory: ({ now }) => createMemoryCoachStore({ now }).store,
});

export const coachServices = defineStore<CoachServices>('coach.services', {
  postgres: (_db, env) => ({ config: configFromEnv((name) => env.env(name)), fetch: (input, init) => fetch(input, init), wakeBot: (userId, chatId) => wakeBot(env.env('SCHOOD_AI_SERVICE_SECRET'), userId, chatId) }),
  // Tests and dev stacks reach no outside site unless they say so.
  memory: (env) => ({ config: configFromEnv((name) => env.env(name)), fetch: () => Promise.reject(new Error('no network')), wakeBot: () => Promise.resolve() }),
});

/** The coach runtime of a request, a plan source or a context provider. */
export function runtimeOf(store: <T>(handle: StoreHandle<T>) => T): CoachRuntime {
  return { ...store(coachServices), store: store(coachStore) };
}
