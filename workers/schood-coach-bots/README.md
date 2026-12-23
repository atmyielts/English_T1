# schood-coach-bots

The Telegram side of Schood Coach, the one coach that teaches whatever the learner asks for
(`docs/product/44_SCHOOD_AI.md`). One Cloudflare Worker (free plan). It carries messages and
does no teaching itself: the lessons run in the `coach` area of the `schood-ai` function
(`supabase/functions/schood-ai/coach/one/`), and the texts are in `packages/coach-packs/`.

```
Telegram ──webhook──▶ /tg/any ──┬─ schood-ai/coach/system-link   service secret (who is this chat?)
                                 ├─ schood-ai/coach/update        service secret + user + chat
                                 └─ Bot API (replies, quiz polls)  bot token
Mini App ──initData──▶ /miniapp/session ── schood-ai/coach/miniapp-session ──▶ a Schood session
cron */5 ─────────────▶ schood-ai/coach/system-due ──▶ Bot API ──▶ schood-ai/coach/system-delivered
```

Until `COACH_BOT_TOKEN_ANY` is set the coach is off: `/tg/any` answers 404, `/health` says
`"coach": false`, the cron does nothing and nothing is sent.

## Connecting the bot

1. **Owner, in BotFather:** `/newbot`, a name and a username. Keep the token private. A picture
   (`/setuserpic`) is optional. The script below sets the names, descriptions, commands and
   menu button.
2. Deploy `schood-ai`, then this Worker. Its custom domain is `coach-bots.schood.online`.
3. Run the script. It asks for the token, hidden:
   `powershell -ExecutionPolicy Bypass -File workers/schood-coach-bots/scripts/connect-one-coach.ps1`
4. **Check:** `GET https://coach-bots.schood.online/health` answers `"coach": true`. In Telegram, `/start`
   shows the welcome. Linking from `ai.schood.online/coach/any/link` works, a lesson starts and
   the menu button opens the Mini App.

## Who may use it

The function setting `SCHOOD_AI_ONE_COACH_ACCESS`:

| Value | Who |
|---|---|
| `testers` (or unset, or not understood) | Only people on the Schood AI beta list. One credit a lesson message. |
| `plans` | Holders of a Schood AI plan. One credit a lesson message. |
| `everyone:<n>` | Every linked account, `n` free lesson messages a day (1 to 100). No credits. |

Every value keeps the under-18 consent, the daily AI caps and the owner's AI switches.

## Endpoints

| Path | Who calls it | Check |
|---|---|---|
| `POST /tg/any` | Telegram | `X-Telegram-Bot-Api-Secret-Token` equals `COACH_WEBHOOK_SECRET_ANY` (or `_PREVIOUS` while rotating). Anything else gets 401. |
| `POST /miniapp/session` | The Mini App at `APP_URL` | CORS for `APP_URL` only. `initData` must carry a valid signature from the bot's token (see below). |
| `GET /health` | You | Whether the coach has a token. No secrets. |
| cron `*/5 * * * *` | Cloudflare | Calls the coach area's system routes with the service secret alone. |

## What happens to an update

- **Linked person** (the Telegram id belongs to a Schood account): the update becomes an event
  (text, command, button, photo, text file, poll answer). Files are fetched from Telegram here
  (the bot token never leaves the Worker) and sent as base64. The event goes to
  `schood-ai/coach/update` with `X-Schood-Service-Secret`, `X-Schood-User-Id` and
  `X-Schood-Telegram-Chat-Id`, never with an `Authorization` header or an `Origin`. The function
  checks that the chat really is linked to that user and drops an update it has already seen.
  Then the Worker sends the messages it gets back, in order.
- **Not linked**: a welcome and "Link your Schood account". Nothing is stored and no model is called.
- **`/start <token>`** from the web's "Link Telegram" page links the account.
- Groups, channels and other bots are ignored.

## Mini App sign-in (where the check lives)

Telegram signs a Mini App's `initData` in two ways, and both are checked:

1. **Here, with the bot token**: the HMAC-SHA-256 of the data-check string, keyed by
   `HMAC("WebAppData", bot token)` (`supabase/functions/_shared/telegram-init-data.ts`), at most
   24 hours old.
2. **In the function, with Telegram's public key**: `schood-ai/coach/miniapp-session` checks the
   Ed25519 `signature` field against Telegram's published production key and the bot's numeric id
   from `SCHOOD_AI_ONE_COACH_BOT` (`supabase/functions/schood-ai/coach/telegram-auth.ts`), and
   that the Telegram user is the chat linked to that account. Then core makes the Schood session
   (`ctx.auth.sessionFor`, reason `coach.miniapp`), audited, at most 10 an hour and 30 a day per
   person, never for a Schood admin or an inactive account.

So a leaked service secret alone cannot sign anyone in: that also needs data Telegram signed.

## Reminders

`coach/system-due` claims due reminders (40 at most): one a day at the learner's own time, only
on a day without a lesson, never from 22:00 to 08:00, and none after seven quiet days. It follows
the person's Settings → Notifications (kind `coach.any`) and the budget every Schood bot shares.
No AI. `coach/system-delivered` records what Telegram did; a blocked bot stops the reminders.

## Free plan limits

- **50 subrequests per run.** A full cron run makes 42 calls (due + 40 sends + delivered); past
  the budget a delivery is reported as failed (`subrequest_budget`). A webhook makes about 4 to 10.
- **Cron triggers**: the free plan allows 5 per account. This Worker uses one.

## Secrets and settings

Worker (`wrangler secret put <NAME>`, never in `wrangler.toml`):

| Name | What |
|---|---|
| `SUPABASE_URL` | The production project's URL. |
| `SCHOOD_AI_SERVICE_SECRET` | The same value as the `schood-ai` function (32+ characters). |
| `COACH_BOT_TOKEN_ANY` | The bot's token from BotFather. |
| `COACH_WEBHOOK_SECRET_ANY` | 16 to 256 random characters from `A-Z a-z 0-9 _ -`, also given to `setWebhook`. |
| `COACH_WEBHOOK_SECRET_ANY_PREVIOUS` | Optional. Set only while rotating, then remove. |

`APP_URL` (`https://ai.schood.online`) is a plain var in `wrangler.toml`.

Function (Supabase secrets of `schood-ai`):

| Name | What |
|---|---|
| `SCHOOD_AI_ONE_COACH_BOT` | `<bot id>:<username>`. The bot id is the number before `:` in its token. Not secret. |
| `SCHOOD_AI_ONE_COACH_ACCESS` | Who may use it (above). |
| `SCHOOD_AI_COACH_APP_URL` | Optional. Defaults to `https://ai.schood.online`. |

The app build reads `VITE_COACH_BOTS_URL` (default `https://coach-bots.schood.online`).

**Rotating the webhook secret:** set `COACH_WEBHOOK_SECRET_ANY_PREVIOUS` to the current value and
`COACH_WEBHOOK_SECRET_ANY` to the new one, run `scripts/setup-webhooks.ts --apply`, check that
updates arrive, then remove `_PREVIOUS`.

## Local checks

```
deno test --no-lock workers/schood-coach-bots/test/
deno check --no-lock workers/schood-coach-bots/src/index.ts workers/schood-coach-bots/scripts/setup-webhooks.ts
```

**Evaluation.** `scripts/schood-coach-eval.ts` takes 24 topics (school subjects, languages, skills,
vague, unsafe and tricky requests) in three languages through the real worker and coach code and
checks every answer: language, plan, one question, sums, hints before answers, refusals, no
personal advice, no invented work. Offline it uses hand-written answers, which proves the code and
the checks, not the teaching. With `--live` a person can run it against a real model before the
coach opens to more people; the command and its settings are at the top of the file.

**Cost of a lesson.** One lesson message is one model call, sometimes two or three (an article, a wrong sum): about 3,100
tokens in and 100 to 400 out. The only model whose price is in the repo is the free Gemma
(0 US dollars). For a paid model run the evaluation with `--price <input>,<output>`.

`scripts/schood-coach-any-dev.ts` runs the function with memory stores and a fake model, for the
Mini App. Never run `wrangler deploy` for a `schood-*` project from a laptop.

## Pictures

`profile/photo.jpg` is the bot's photo and `profile/welcome.png` the picture in an empty chat;
`scripts/make-profile-pictures.py` draws both from `brand-materials`. `setup-webhooks.ts --apply`
sets the photo with everything else; `scripts/set-coach-photo.ps1` sets only the photo. Telegram
has no API for the welcome picture: BotFather, `/mybots`, Edit Bot, Edit Description Picture.
