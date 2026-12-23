// One-time Telegram setup of Schood Coach, after the owner creates the bot in BotFather and
// the worker is deployed. It prints, and with --apply makes, these Bot API calls:
//   setWebhook          https://coach-bots.schood.online/tg/any, the secret token, and only
//                       the updates the coach uses (message, callback_query, poll_answer);
//   setMyCommands       the commands, in English (default), Uzbek and Russian;
//   setMyName / setMyDescription / setMyShortDescription   from packages/coach-packs/src/any.ts;
//   setChatMenuButton   a short "Open" Mini App button opening https://ai.schood.online/coach/any;
//   setMyProfilePhoto   profile/photo.jpg (scripts/make-profile-pictures.py draws it).
//
// Dry run (default, no network):
//   deno run --no-lock --allow-read --allow-env workers/schood-coach-bots/scripts/setup-webhooks.ts
// Apply (changes the live bot; scripts/connect-one-coach.ps1 runs it, never CI):
//   COACH_BOT_TOKEN_ANY=… COACH_WEBHOOK_SECRET_ANY=… deno run --no-lock --allow-read --allow-env --allow-net \
//     workers/schood-coach-bots/scripts/setup-webhooks.ts --apply
// Only the profile photo: --photo with COACH_BOT_TOKEN_ANY (scripts/set-coach-photo.ps1).
// The token and the secret are read from the environment and never printed.
import { ANY, ANY_PROFILE, pick, type Locale } from '../../../packages/coach-packs/src/mod.ts';
import { MENU_BUTTON_TEXT } from '../src/worker.ts';

const WORKER = 'https://coach-bots.schood.online';
const APP = 'https://ai.schood.online';
const LANGUAGES: (Locale | null)[] = [null, 'uz', 'ru'];

export interface BotCall { method: string; body: Record<string, unknown> }

/** The Bot API calls that set the bot up. Pure: no token, no network. */
export function setupCalls(webhookSecret: string, options: { worker?: string; app?: string } = {}): BotCall[] {
  const worker = options.worker ?? WORKER, app = options.app ?? APP, profile = ANY_PROFILE;
  const calls: BotCall[] = [{
    method: 'setWebhook',
    body: { url: `${worker}/tg/${ANY}`, secret_token: webhookSecret, allowed_updates: ['message', 'callback_query', 'poll_answer'], drop_pending_updates: false, max_connections: 20 },
  }];
  for (const language of LANGUAGES) {
    const locale: Locale = language ?? 'en';
    const scope = language ? { language_code: language } : {};
    calls.push({ method: 'setMyCommands', body: { commands: profile.commands.map((command) => ({ command: command.command, description: pick(command.description, locale).slice(0, 256) })), ...scope } });
    calls.push({ method: 'setMyName', body: { name: pick(profile.name, locale).slice(0, 64), ...scope } });
    calls.push({ method: 'setMyDescription', body: { description: pick(profile.description, locale).slice(0, 512), ...scope } });
    calls.push({ method: 'setMyShortDescription', body: { short_description: pick(profile.tagline, locale).slice(0, 120), ...scope } });
  }
  calls.push({ method: 'setChatMenuButton', body: { menu_button: { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: `${app}/coach/${ANY}` } } } });
  return calls;
}

/** Telegram takes the bot's photo only as a new JPG upload, so this one is not JSON. */
export function photoForm(jpg: Uint8Array<ArrayBuffer>): FormData {
  const form = new FormData();
  form.set('photo', JSON.stringify({ type: 'static', photo: 'attach://file' }));
  form.set('file', new Blob([jpg], { type: 'image/jpeg' }), 'photo.jpg');
  return form;
}

async function setPhoto(token: string): Promise<void> {
  const jpg = await Deno.readFile(new URL('../profile/photo.jpg', import.meta.url));
  const response = await fetch(`https://api.telegram.org/bot${token}/setMyProfilePhoto`, { method: 'POST', body: photoForm(jpg) });
  const result = await response.json().catch(() => ({})) as { ok?: boolean; description?: string };
  console.log(`${result.ok ? 'ok  ' : 'FAIL'} setMyProfilePhoto${result.ok ? '' : ` (${result.description ?? response.status})`}`);
  if (!result.ok) Deno.exit(1);
}

if (import.meta.main) {
  const apply = Deno.args.includes('--apply');
  const token = Deno.env.get('COACH_BOT_TOKEN_ANY') ?? '', secret = Deno.env.get('COACH_WEBHOOK_SECRET_ANY') ?? '';
  if (Deno.args.includes('--photo')) {
    if (!/^\d+:[A-Za-z0-9_-]{30,}$/.test(token)) { console.error('Set COACH_BOT_TOKEN_ANY first.'); Deno.exit(2); }
    await setPhoto(token);
    Deno.exit(0);
  }
  if (apply && (!/^\d+:[A-Za-z0-9_-]{30,}$/.test(token) || !/^[A-Za-z0-9_-]{16,256}$/.test(secret))) {
    console.error('Set COACH_BOT_TOKEN_ANY (from BotFather) and COACH_WEBHOOK_SECRET_ANY (16+ of A-Z a-z 0-9 _ -) first.');
    Deno.exit(2);
  }
  for (const call of setupCalls(apply ? secret : '<COACH_WEBHOOK_SECRET>')) {
    const shown = JSON.stringify({ ...call.body, ...('secret_token' in call.body ? { secret_token: '<hidden>' } : {}) });
    if (!apply) { console.log(`[dry run] ${call.method} ${shown}`); continue; }
    const response = await fetch(`https://api.telegram.org/bot${token}/${call.method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(call.body) });
    const result = await response.json().catch(() => ({})) as { ok?: boolean; description?: string };
    console.log(`${result.ok ? 'ok  ' : 'FAIL'} ${call.method}${result.ok ? '' : ` (${result.description ?? response.status})`}`);
    if (!result.ok) Deno.exit(1);
  }
  if (apply) await setPhoto(token);
  else console.log('[dry run] setMyProfilePhoto profile/photo.jpg');
  if (!apply) console.log('Dry run only. Add --apply to make these calls (this changes the live bot).');
}
