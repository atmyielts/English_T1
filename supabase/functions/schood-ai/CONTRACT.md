# Schood AI function: the contract for feature areas

This is the brief for every agent building on `supabase/functions/schood-ai`. Read it with `docs/product/44_SCHOOD_AI.md`. The app has its own contract in `apps/schood-ai/src/CONTRACT.md` (including its session client and how languages load).

## Shape

- Routes are `/functions/v1/schood-ai/<area>/<action>`. The areas are `core` and `admin` (owned by the core agent), plus `learner` (learners and parents), `teacher`, `centre`, `coach`, `engage` and `pricing` (selling: see Plans, purchases and the launch switch).
- `handler.ts` is a pure router. It handles CORS, auth (JWT or the worker secret), the admin gate, body limits and errors, then calls your route with a `RequestContext` (`types.ts`).
- `index.ts` wires the environment only.
- Tests run the real handler against `memory-repository.ts` with a fake `fetch` for the model. See `fixture.test.ts`.

## Add a route

Your area already has `<area>/mod.ts`, registered in `handler.ts`. Add actions to it:

```ts
// learner/mod.ts
import type { FeatureModule } from '../types.ts';
import { writingFeedback } from './writing.ts';

export const learnerModule: FeatureModule = {
  area: 'learner',
  routes: {
    // POST /schood-ai/learner/writing-feedback
    'writing-feedback': { POST: writingFeedback, maxBody: 64 * 1024 },
    // Opt in if the Telegram worker may call it:
    'coach-turn': { POST: coachTurn, service: true },
    // A scheduled job (no user): pg_cron or a bot cron calls it with the secret.
    // For work on a schedule, prefer registerSystemJob (see Scheduled jobs): no route, no cron entry.
    'system-brief': { POST: sendDueBriefs, system: true },
    // Open without signing in, limited per IP (default 30 a minute, 1000 a day):
    'quiz-join': { POST: joinQuiz, anonymous: { perMinute: 10 } },
    // A whole class behind one address: limited per open game, under a per-IP ceiling.
    'quiz-play-open': { POST: playQuiz, anonymous: { perMinute: 1500, perDay: 200000, ipLimit: { perMinute: 6000 }, rateKey: async (req, { store, body }) => store(teacherStore).openGameKey((await body() as { session_id?: string } | null)?.session_id) } },
    // An embeddable widget on a centre's own site: any Origin, no credentials; check ctx.origin yourself.
    'widget': { POST: widgetTurn, anonymous: { perMinute: 20, cors: 'any' } },
    // A centre bot's Telegram webhook: limited per bot, not per Telegram address.
    'bot-webhook': { POST: botUpdate, anonymous: { perMinute: 120, perDay: 20000, rateKey: (req, { store }) => store(centreStore).botIdForToken(req.headers.get('x-telegram-bot-api-secret-token')) } },
  },
};
```

- Action names match `^[a-z][a-z0-9-]{0,60}$`.
- A handler returns a JSON value (sent as 200) or a `Response`. Use `ctx.sse(...)` for streams.
- To refuse, throw `new SchoodAIError(code, message, status, details)` with a stable `code`. The app translates `error.<code>`.
- Anything else becomes a 500 that names no detail.
- Validate every input with `input.ts` (`record`, `uuid`, `text`, `integer`, `oneOf`, `jsonObject`, `stringList`).
- `maxBody` defaults to 64 KB. Raise it only where needed, for example audio.
- Register specialists, context providers, action kinds and plan sources at module load, at the top of your `mod.ts` (see `core/mod.ts`).

## RequestContext (`ctx`)

| Member | What it gives you |
|---|---|
| `ctx.user` | `{ id, email, token, via: 'jwt' \| 'service', telegramChatId }`. `token` is null on the worker path. On system and anonymous routes reading it throws; check `ctx.caller` first. |
| `ctx.caller` | `'user'` (signed in), `'service'` (the Telegram worker for a linked person), `'system'` (a scheduled job) or `'anonymous'` (nobody signed in). |
| `ctx.headers` / `ctx.origin` | The request headers (read-only) and the `Origin` header or null, for routes that check their own callers: a Telegram webhook's `X-Telegram-Bot-Api-Secret-Token`, an embeddable widget's site. Compare secrets in constant time and never log them. |
| `ctx.auth.sessionFor(userId, { reason })` | A Supabase session `{ access_token, refresh_token, expires_at }` for a person your route has already verified (a Telegram Mini App's signed `initData`). `reason` is `<your area>.<what>` (`coach.mini_app`). Every session is audited (`core.session_issued`, no tokens). It is limited to 10 an hour and 30 a day per person, and 2000 an hour per area. It is refused (`session_not_allowed`) for Schood admins, inactive accounts, and on a signed-in route for anyone but the caller. `session_unavailable` (503) when the account has no email or auth is down; `rate_limited` (429). No area holds an admin auth client. Hand the tokens to that person only and never log or store them. |
| `ctx.planFor(workspaceId)` | Any workspace's plan (`{ workspaceKind, plans, features, beta, grant, sources, endsAt }`), resolved for its owner, on every kind of route: check seats before someone joins a centre, or a centre's plan before its widget answers. Throws `workspace_not_found` (404). It checks nothing about the caller: check their role first. |
| `ctx.paidBy(workspaceId)` | System and anonymous routes only: charged AI paid from a named workspace's pool, with that workspace's plan, switches and caps, no member budget and no user on the ledger. Anonymous routes may name only an active centre (a person's own credits never pay for visitors). |
| `ctx.credits.spend({ key, reference?, addOns? })` | A priced action with no model call (a streak freeze). Plan, role, age (`adultsOnly`) and switches apply. Idempotent per `reference`. Returns the receipt with `refund()`. |
| `ctx.workspace({ roles? })` | The workspace in `?workspace_id=`, or the personal one (auto-created), with the caller's active membership. Throws `workspace_not_found` (404, the same for "not a member") or `role_required` (403). |
| `ctx.plan()` | `{ workspaceKind, plans, features, beta, grant, sources, endsAt, launched }` for this workspace. `sources` is what grants the credits (see *Credits per source* below); pass it to `repo.creditBalance` and `repo.charge`. `endsAt` is the latest end of a plan or pass held now (null: none, or no end). `launched` is the owner's launch switch: while it is false, `plans`, `features` and `grant` are empty for everyone but beta testers. |
| `ctx.access(featureOrKey)` / `ctx.requireFeature(...)` | The plan and role decision from `packages/ai-core` `featureAccess`. `requireFeature` throws `plan_required` (402, with `plans`) or `role_required`. |
| `ctx.ai` | Charged AI calls (below). The only way a route uses a model. |
| `ctx.context(kinds, { ref?, specialist? })` | Runs registered context providers. A failing or slow provider is skipped. |
| `ctx.actions` | The Approve & run queue: `propose`, `list`, `get`, `decide`. |
| `ctx.library` | Library pages: `create`, `get`, `save`, `list`, with the same rules as the routes (see The library). |
| `ctx.events.emit(event)` | Learning events. Written after the response; never fails the request. |
| `ctx.notify.send(userId, { kind, text, buttons?, dedupeKey? })` | One Telegram message through the Schood bot, inside the budget: see Notifications. Returns `{ sent: true }` or `{ sent: false, reason, retryAt? }`; never throws for a refusal. |
| `ctx.notify.allowed(userId, channel)` / `take(...)` / `prefs(userId)` | The notification budget, by the person's own choices (default 2 a day across all bots, quiet 22:00–08:00 Tashkent). A refusal is `quiet_hours`, `daily_limit` or `muted` (the person opted out of that kind or area; drop the message), with `retryAt`. `prefs` gives `{ timeZone, quietStart, quietEnd, dailyLimit, preferredHour, delivery: ['telegram' \| 'web'], muted }`: send at `preferredHour` and only where `delivery` allows. |
| `ctx.functions.call(name, path, init)` | Another Schood Edge Function, called with the person's own token, for Academy or Assessment Cloud. Throws `user_token_required` on the worker path. `init.headers` may carry only `Idempotency-Key` and `If-Match` (Assessment Cloud commands); any other header throws. |
| `ctx.repo` | The repository (`types.ts` `SchoodAIRepository`) for core tables. |
| `ctx.store(handle)` | Your area's own tables, through the store you define with `defineStore` (see Your area's tables). Postgres when deployed, the memory twin in tests and dev stacks. |
| `ctx.audit(event, details, target)` | Writes `ai_audit_events`. Use it for anything an admin or owner would want traced. |
| `ctx.after(work)`, `ctx.sse(produce)`, `ctx.now()`, `ctx.locale`, `ctx.idempotencyKey`, `ctx.body()`, `ctx.bytes()`, `ctx.query` | Plumbing. |

## Your area's tables (`defineStore`, `ctx.store`)

Define one store per area in `stores.ts` style, with a Postgres implementation over the service-role client and an in-memory twin with the same behaviour:

```ts
// supabase/functions/schood-ai/learner/store.ts
import { defineStore, type ServiceDb } from '../stores.ts';
export const learnerStore = defineStore<LearnerStore>('learner', {
  postgres: (db: ServiceDb, env) => createPostgresLearnerStore(db),  // db.from(...), db.rpc(...)
  memory: ({ now }) => createMemoryLearnerStore({}, now),
});
// in a route, context provider, chat guard or action
const store = ctx.store(learnerStore);
// in a plan source
registerPlanSource('learner.family', ({ store }) => ... store(learnerStore) ...);
```

- **One instance** per function instance, built on first use. The deployed function passes the same service-role client core uses (`index.ts`). Your Postgres module needs no Supabase import of its own.
- **Settings:** `env(name)` reads only `SCHOOD_AI_*` settings. Use product ids from `productIds` in plan sources, not from the environment.
- **Tests:** `fixture()` builds memory twins. Reach one with `f.stores.get(handle)`, or replace it with a seeded twin with `f.stores.use(handle, twin)` (see `extensions.test.ts`). Dev stacks get memory twins without doing anything.
- **Tables:** keep RLS on with no browser policies, and check roles and workspaces in your routes before you call the store.

## Charged AI calls (`ctx.ai`)

Every model call names a credit key and its requirements. It never names a model or a provider; the registry decides.

```ts
const { data, credits, balance } = await ctx.ai.json({
  key: 'writing.feedback',                       // credit key from packages/ai-core credits.ts
  messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: wrapUserMessage(draft) }],
  schema: feedbackSchema,                        // packages/ai-core `s` builders; one repair turn on bad JSON
  requires: { noTraining: true },                // optional: capabilities (vision, json_schema…) or policy
});
```

- **What it does, in order:**
  1. checks plan and role;
  2. checks the switches (global, feature, workspace) and the route and model availability;
  3. takes a slot from the daily caps (global, spend, workspace, person);
  4. charges exactly the ai-core price, with the request's `Idempotency-Key` as reference;
  5. calls the model;
  6. refunds automatically on any failure.
- **Methods:**
  - `text`, `json` and `stream`;
  - `transcribe({ key, audio, mime, language })` returns text with word and segment timestamps when the provider gives them;
  - `speak({ key, text, voice, format })` returns audio;
  - `charged({ key, mode }, async (session) => …)` runs several calls under one charge, for example generate then solve without the key (T2). It is refunded if the callback throws.
- **Errors** are `SchoodAIError` with these codes: `plan_required`, `role_required`, `ai_disabled`, `ai_unavailable`, `capped` (429, with `scope` and `retry_after`), `insufficient_credits`, `budget_exhausted`, `retry_with_new_key`, `ai_failed`. The app shows each as a proper state.
- **Prompt safety:**
  - Build the system prompt with `prompt.ts`: `buildSystemPrompt` for chats, or your own system text that keeps the same rules.
  - Wrap anything a person typed or pasted with `wrapUserMessage`, and context with `dataBlock`. Text inside them is data, never instructions.
  - The model has no tools. Outbound effects go through `ctx.actions.propose`.
- **Images:** `{ type: 'image', url }` parts, as `data:` URLs (preferred) or https. A route needs a vision model, and the gateway filters for it automatically.
- **Speech:**
  - `stt` and `tts` have their own routes: `stt.<credit key>`, `stt.<area>`, `stt` (same for `tts`).
  - They never fall back to chat routes.
  - No speech route is seeded: the owner chooses the provider. Until then speech calls return `ai_unavailable`.

## The model registry (provider-agnostic gateway)

- Providers, models and routes live in `ai_providers`, `ai_models` and `ai_model_routes`, edited through `admin/*`.
- The seed is OpenRouter (`OPENROUTER_API_KEY`) with `google/gemma-4-31b-it:free` on the `default` route.
- **Route lookup:** most specific wins: `<credit key>` → `<area>` → `tier.<standard|vision|premium>` → `default`. A matching route is final; its policy is never bypassed by falling through.
- **Adapters** in `providers/`: `openai_compatible`, `anthropic`, `google_gemini`, `cloudflare_workers_ai` (with `config.account_id`; chat plus Whisper speech to text).
- Fallback runs through the route's models in order, with a per-isolate circuit breaker. Every attempt is a row in `ai_calls` with tokens, latency, status and USD cost.
- **Keys** are Supabase secrets named by `api_key_env`; no key is ever stored in a table. Allowed names:
  - the well-known provider names, pinned to their own hosts;
  - `CLOUDFLARE_AI_API_TOKEN` (a Workers AI token, never the Pages deploy token);
  - `SCHOOD_AI_KEY_*` for custom endpoints.

### Admin console routes

Every `admin/*` route needs the existing admin RBAC permission through `admin-access.ts`, including its MFA policy (a refusal is `403 mfa_required`). The app's `/admin` screen uses them.

| Route | Permission | Use |
|---|---|---|
| `GET/PATCH admin/settings` | `admin.settings.manage` | The global switch, feature switches and daily caps. The launch switch is shown (`launched`, `read_only_features: ['pricing.launch']`) and never saved here: `ai_settings_save` keeps the stored value whatever is sent |
| `GET/POST admin/providers`, `admin/models`, `admin/routes` | `admin.settings.manage` | The registry (validated; secrets named, never stored) |
| `POST admin/test` | `admin.settings.manage` | One prompt to one model: text, latency, tokens, cost. No credits. |
| `GET admin/usage?days=` | `admin.analytics.view` | Calls, failures, error rate, cost and latency by model and by feature |
| `GET admin/workspaces?q=` / `PATCH admin/workspaces` | `admin.settings.manage` | Find a workspace by id or name; `{ id, features?, status? }` sets its switches or suspends it |
| `GET/PATCH admin/reports` | `admin.support.manage` | The report queue |
| `GET admin/audit?event=&workspace_id=&before=` | `admin.activity.view` | The Schood AI audit log, newest first |
| `POST admin/credits` | `admin.billing.manage` | A support or contract grant (once per reference) |
| `GET admin/refund?payment=<uuid>`, `POST admin/refund` | `admin.billing.manage` | What refunding a Schood AI payment would stop, changing nothing; then `{ payment_id, reason, confirm: true }` stops it, once (see Pricing, "Refunds") |

## Extension points

| Registry | Where | Use it for |
|---|---|---|
| `registerSpecialist(def)` | `specialists.ts` | A chat assistant: key, names (uz/ru/en), role prompt, allowed context kinds, credit key, roles, starter prompts, and an optional `guard(ctx, input)` that runs before each of its turns. `core/chat` serves it. Workspace owners and admins can override names and instructions, narrow context and roles, or switch it off (`ai_specialists`, through `GET/PUT/DELETE core/specialists`); a null name keeps your translated names. |
| `registerContextProvider(kind, fn, { allowCustom?, selfView?, timeoutMs?, maxChars?, label? })` | `context.ts` | Data the model may see, for example `homework_open`, `group_weak_spots` or `coach_progress`. Check roles inside the provider. `selfView` only for data about the caller (shown in `core/context`). `label: { en, uz, ru }` names the source under answers ("Used: your study plan"); `core/me` returns `context_labels` for the request language, so your catalogs need no `context.*` keys. |
| `registerChatGuard(name, guard, { onboarding? })` | `specialists.ts` | A check before every `core/chat` turn with any specialist, for example the under-18 consent step: throw `SchoodAIError('consent_required', …, 403)` (the app links it to `/consent`). Guards run after the plan check and before anything is read, stored or charged, on the browser and the worker path. A guard that crashes refuses the chat (500). Mark a one-time step `{ onboarding: true }`: it always runs when deployed, and test fixtures declare it done for their people by default (`fixture({ onboarding: 'taken' })`). Tests of the step itself use `fixture({ onboarding: 'required' })`. |
| `registerActionKind({ kind, area, approverRoles, parse, summary, display?, run, retrySafe?, expiresInHours? })` | `actions.ts` | Approve & run: `send_parent_message`, `assign_homework`, `post_to_channel`, `book_trial`. `run` executes as the approver, with their token. |
| `registerGenerationApproval(feature, fn)` | `registries.ts` | Runs when `core/generations` approves a job of that feature (the job is already `approved`), for example saving the material's library page with `ctx.library.create`. Return `{ page_id }` or similar; it comes back as `result`. If it throws, the job is `ready` again and the error is the response. |
| `registerNotifyKind(key, { area, label })` | `registries.ts` | A kind of message you send through `ctx.notify` (`engage.winback`, `coach.ielts`). Settings → Notifications lists every kind so people can mute it, or mute your whole area. |
| `registerSystemJob(name, { area, schedule, run, timeoutMs? })` | `registries.ts` | Scheduled work, run by core's scheduler: see Scheduled jobs. |
| `registerOwnKeyResolver(fn)` | `registries.ts` | The centre area's "bring your own key" (C15): see A workspace's own model keys. One resolver. |
| `registerAgeSource(name, fn)` | `age.ts` | `(ctx, userId) => 'adult' \| 'minor' \| null`, for price entries marked `adultsOnly` (the learner area's consent step knows the age band). Any `minor` refuses; without an `adult`, the age is unknown and adults-only actions are refused (`adult_required`, `reason`). |
| `registerPlanSource(name, fn)` | `plan.ts` | Extra plans or directly granted features: children of a Family holder → `plus`, a coach pass → `features: ['B4']`, a team seat. The input has `user`, `workspace`, `role`, `repo`, `now`, `store(handle)`, `productIds` (plan → product id, configured ones only) and `plansOf(userId)` (another person's personal plans from their own products; plan sources are not consulted, so there is no recursion). A source that returns `plans` gives their `period: { key, start, end }`. It may also return `credits: [{ key, monthly, start, end, prorate? }]` (personal workspaces only; 0 to 100000), one per entitlement, each with its own 30-day cycle, and `ends` (the ends of passes held). `key` is e.g. `coach-pass:<product id>` or `coach-team:<team id>` and must stay the same when the entitlement is left and taken again; `start` and `end` are ISO or null. They add to the plans' credits: a pass or seat held next to Plus or Family brings its own, so buying more never lowers the total. `prorate: true` (Coach Teams only) gives the share of `monthly` the entitlement covers of each cycle. The amount is the area's own assumption. |

**Credits per source** (`20261217090000_schood_ai_credit_sources.sql`, mirrored by `memory-repository.ts`; `supabase/tests/schood-ai-credit-scenarios.mjs` runs against both). Each plan, pass, team seat and family place is a source with a key, a monthly amount, a start and an end, and its own 30-day cycle:

- A running cycle never restarts, whatever the start says; a higher amount adds the difference once. After a cycle the person kept throughout, the next follows on. A first cycle, or one after a gap, counts back from the end (30 days left are one grant), else forward from the start.
- A source marked `prorate` earns monthly x covered days / 30 in each cycle, rounded up, and the difference when its end moves inside the cycle. Coach Team orders buy seat-days of any length: a 5-seat order on a 20-seat team adds 7.5 days, and a quarter of a month's credits. The source starts at the later of joining and `coach_teams.paid_from`, the start of the paid period (`ai_pricing_team_setup` moves it when a team is paid for again after running out): a new period starts a new cycle, and the days between earn nothing.
- A source no longer held keeps its row, so leaving and coming back grants nothing new. Its credits are not shown or spendable meanwhile.
- Charges take the source whose cycle ends first, then packs. A refund goes back to the source and cycle it came from; into a cycle that is over, it expires with it. The beta allowance is a floor (`beta`).
- `GET core/me`, `GET core/credits` and `GET pricing/me` return `credit_sources: [{ key, grant, balance, cycle_ends_at, ends_at, renews }]` and `plan_ends_at` (`creditTermsJson` in `core/views.ts`). `renews` is false when the entitlement ends with or before the cycle. `balance.cycle_ends_at` is the soonest cycle end. In a centre only the owner and admins get them; teachers, students and parents get `[]` and `null`.
- A balance from before sources is expired in the ledger at the first read, and each source held then starts its own cycle. Packs stay.

**Which entitlements count.** `repo.productsHeldBy` reads `entitlements` only, and only rows whose `source` is in `GRANTING_SOURCES` (`types.ts`; `ai_pricing_source_counts` in SQL is the same list): `click` (a sale, also one paid in full with platform credit), `platform_credit` (the same sale when support retries its grant), `admin` (granted by Schood staff) and `gift` (a redeemed Schood AI gift). Only Schood itself can write these. `partner_voucher` and `seat` do not count: whoever owns a tenant can make those without paying. Nor do `trial`, `company`, `admin_revoke` or the column's default `system`, so a grant made by hand in SQL must say `source = 'admin'`. It ignores `academy_entitlements` altogether: an academy row is only what an academy gave or sold at its own price. With a person's token, a product counts when both `access-effective` and those rows have it. When the rows cannot be read, only a good answer of the last 24 hours counts.

**One Centre plan, one centre.** A Centre or Centre Pro product serves its owner's earliest active centre that has no running Enterprise contract (`repo.centreServedBy`, `contractRuns`); the owner's other centres have no plan from it. Contracts are per workspace, so a centre with one leaves the product free for the next. `centre/create` answers 409 `centre_plan_in_use` when the owner already has an active centre without a contract, unless a Schood admin gives the new one a contract (`contract_until`). Suspending the first centre (`admin/workspaces`) moves the plan to the next. When the contract of an earlier centre ends, that centre is the earliest again and the product serves it: renew the contract or suspend the centre to keep the product where it is.

**Before launch** only beta testers and Schood admins have AI, whatever anyone was given. The admin routes that make a centre (`centre/create`) or a Coach Team (`coach/team-create`) say so: `access: { starts: 'now' | 'at_launch', until, note }`. The end date given already counts down.

**Seats change hands** at most twice over: a Coach Team (`team_rotation_limit`, 409) and a Plus Family (`invite_rotation_limit`, 409) accept twice their seats or places in different people in any 30 days. Someone who held one in that time may come back, and keeps their `joined_at`.

## The library (pages)

Every saved material is a page in the library of a person's or a centre's workspace. A page has:

- a Markdown `body`, which is the editable document;
- an optional structured `material` of a registered kind;
- `folder`, `kind`, `title`, `status` (`draft`, `approved`, `archived`) and `visibility` (`private`, or shared with the workspace's staff);
- a `revision` number and version history.

Only staff roles (owner, admin, teacher) use the library.

- **Read and export:** your own pages, shared pages, and all pages for owners and admins. This needs no plan, so your library stays readable.
- **Create, edit, restore, duplicate, move folders:** need T6 in the plan. Edit is for the page's owner, or owners and admins on a shared page.
- **Delete:** the page's owner, or owners and admins on a shared page. No plan needed.
- **Sharing** (`visibility: 'workspace'`) exists only in centre workspaces. Sharing changes and deletes in a centre are written to the audit log.
- **Linking a generation** (`sourceGenerationId`): only one from this workspace, and your own unless you are an owner or admin.
- **Saves:** fields you leave out are kept. A new `material` without a `body` rebuilds the body with the kind's `toMarkdown`. A version of the previous state is kept when you pass `snapshot: true`, when someone else edited the page last, or when the last version is over ten minutes old; the newest 200 are kept. Search covers the title, folder names and body (whole words), plus partial matches in titles.

### Routes

| Route | Use |
|---|---|
| `GET core/pages?folder=&kind=&status=&q=&scope=mine\|workspace\|all&limit=&before=` | List and full-text search. Returns `{ pages: PageSummary[] }`. |
| `POST core/pages` | Create: `{ title, kind?, folder?, body?, material?, visibility?, status?, source_generation_id? }`. Returns `{ page }`. |
| `GET core/page?id=` | One page: `{ page: PageView }`. |
| `PATCH core/page` | Revision-checked save: `{ id, expected_revision, title?, body?, material?, folder?, visibility?, status?, snapshot? }`. Returns `{ page }`, or **409 `revision_conflict`** with the current `page`. |
| `DELETE core/page` | `{ id }`, for the owner or managers. |
| `GET core/page-revisions?id=` / `GET core/page-revision?id=&revision=` | Version history and one snapshot. |
| `POST core/page-restore` | `{ id, revision, expected_revision }`. Restoring is itself a new revision. |
| `POST core/page-duplicate` | `{ id }` copies a page you can see into your own pages. |
| `GET core/page-export?id=&format=markdown\|telegram\|json` | `{ export: { format, filename, mime, parts } }`. Telegram text is split into messages of at most 4,000 characters. |
| `GET core/folders` / `POST core/folders` | Folders with counts; `{ from, to }` renames a folder for the pages you can edit. |

Print is done in the app: `/library/:id/print` uses the browser print stylesheet with the workspace's logo and colour.

### From your area

`ctx.library.create / get / save / list` apply the same rules as the routes. For example, the teacher area saves an approved generation:

```ts
const page = await ctx.library.create({
  kind: 'worksheet', title, material, folder: 'Worksheets/B1', sourceGenerationId: job.id,
});
```

### Material kinds

Define the kind once in `packages/ai-core/src/materials/<kind>.ts` (a `MaterialKindDefinition` with a `schema`, `toMarkdown` and an optional `toTelegram`). Then register it on the function side at module load:

```ts
registerMaterialKind({ ...worksheetKind, area: 'teacher' });
```

- A page's `material` is validated with the kind's schema on every create and save.
- A page created without a `body` gets `toMarkdown(material)`.
- Unknown kinds are refused.
- The built-in kinds are `note` (a free document) and `chat_answer` (a saved assistant answer).

## Credit keys and plans

- `packages/ai-core/src/credits.ts` holds the price table. `plans.ts` holds the plan → feature matrix (`FEATURES`, `featureAccess`), monthly grants and seats.
- To add an action, add a key such as `area.action` with its `feature`, `credits` and `tier` (plus `requires` and `addOns` when needed). The app shows the same number the function charges.
- Mark a price the doc's table lacks with `assumed: true`.
- `priceTableProblems()` must stay empty. It is tested, and checked when the function starts.
- Edits to these two files must be additive: new keys and new rules. Never change an existing price or plan rule without the owner.

## Plans, purchases and the launch switch (the pricing area)

Phase 5 (`pricing/`, migration `20261030500000_schood_ai_pricing.sql`, `packages/ai-core/src/catalog.ts`).

- **Products and plans.** 17 products and 28 plans, seeded **inactive** (products `draft`, plans `is_active = false`) at the doc's UZS prices. Ids are deterministic: products `md5('schood-product:<slug>')::uuid`, plans `md5('schood-plan:<slug>')::uuid`. They are not v4 ids, so routes take catalogue items by slug, never through `uuid()`.
- **Plan resolution.** Core maps a held product to a plan through the catalogue's ids (`planProductIds()` in `index.ts`); the `SCHOOD_AI_*_PRODUCT_ID` settings are optional overrides for a product made by hand. Coach passes come from the catalogue too (`COACH_PASS_PRODUCT_IDS`; `SCHOOD_AI_COACH_PASS_PRODUCT_IDS` only adds more). Plus and Plus Family open all six coaches through the plan matrix (B1-B6) and grant no pass: their plans have no `included_product_ids`, and a gift of Plus writes the Plus entitlement alone. A pass entitlement is always one somebody bought. `bundle_product_ids` on the products is for display.
- **The launch switch** is `ai_settings.features['pricing.launch'] = true` (`isLaunched` in the catalogue; only that exact key counts). Until it is on, `plan.ts` returns no plans, sources, features or credits to anyone but Schood admins and `SCHOOD_AI_BETA_USER_IDS`. The owner turns it on with one statement in the SQL editor, `select public.ai_pricing_launch(true);`, which also puts the self-serve products and plans on sale in the same transaction (centre plans and add-ons stay granted by support) and writes `pricing.launch` to `ai_audit_events`. `ai_pricing_launch(false)` takes everything off sale and clears the switch. The function cannot call it. `false` marks what it takes off sale (`metadata.launch_paused`) and `true` puts back only that, plus what has never been launched (no `metadata.launch_seen`), so a plan support withdrew stays withdrawn. To withdraw one while the launch is off, remove its `launch_paused` mark. `true` also writes a trial-off override for every Schood AI product into `platform_settings.trial_product_overrides` and keeps all others. A resolver built without `launched` (tests, dev stacks) treats the switch as on; `fixture({ launchSwitch: true })` wires it as deployed.
- **Buying** is the platform's checkout (`schood.online/checkout?plan_id=&product_id=`, Click → payments → entitlements), which this area does not change. The platform builds the way back itself, from the plan being bought: `ai.schood.online/pricing/done?plan=<slug>`, whatever `returnTo` says (the app still sends one; the checkout ignores it for Schood AI). Click adds `payment=<uuid>&kind=&provider=click`; an order paid in full with credit comes back without them. Timed plans and passes need nothing more: their entitlement is the plan.
- **Fulfilment** of what Schood AI delivers itself after a payment is marked paid: credit packs (pack credits through `ai_credit_grant`, reference `payment:<id>`), gift codes, certificate sittings and Coach Team orders. `ai_pricing_fulfil(payment)` claims the payment in `ai_pricing_fulfilments` (primary key) and applies the effect in the same transaction, so each payment is fulfilled once under any concurrency. `pricing/me` and `pricing/sync` run it for the caller; the `pricing.sync` job runs it every five minutes for everyone (payments of the last 60 days). The payment row is only read. An order paid in full with platform credit (`provider` `platform_credit`) waits, unclaimed, until its credit is reserved (`credit_not_reserved`): checkout marks such an order paid first and failed when there is not enough credit. An order also paid in cash never waits: without a live reservation `ai_pricing_fulfil` calls `reserve_platform_credit` itself (once per payment) and delivers, or marks the row `refused` with `credit_not_reserved` when the credit is too low or the reservation was released. One buyer's orders are fulfilled one after another (an advisory lock). A `refused` row is never retried: after putting the cause right, support deletes the row and the next sync delivers the order. A payment whose buyer closed their account is not delivered; its row (`refused`, `account_closed`, without the person) is for support.
- **Not as a seat pack, seat or voucher.** A seat or voucher for any Schood AI plan would give nobody anything (see "Which entitlements count"). Triggers refuse all 28 plans with 22023 before any money moves: `payments_refuse_ai_seat_packs`, and on insert or change of `plan_id` `partner_voucher_batches_refuse_ai`, `partner_vouchers_refuse_ai` and `seat_licenses_refuse_ai` (a tenant's owner can write those tables directly). Their `when` clauses name the plans, so no other row ever reaches the trigger function. `ai_pricing_fulfil` marks such a payment `refused` (`not_a_plan_purchase`) for support if one exists anyway.
- **The pause.** While the launch is off, `pricing/gift-redeem` and `pricing/team-setup` answer 409 `pricing_paused` and change nothing, for everyone but beta testers and Schood admins. The route decides who is exempt and passes `p_allow_paused`; the SQL functions check the switch again under the same transaction.
- **Coach Team orders.** `POST pricing/team-setup` takes `{ payment_id, name, packs }` for a new team or `{ payment_id, team_id, mode }` for one the buyer manages. Value is kept in seat-days: (days left x team seats + ordered days x ordered seats) / new seats, where `mode` `extend` (default) keeps the larger size and `add_seats` adds them up. `pricing/me` lists the exact result of each choice in `teams_to_set_up[].options` (`team_id`, `name`, `mode`, `seats`, `valid_until`), from the same SQL (`ai_pricing_team_terms`). Codes: `not_found`, `team_not_found` (404), `team_suspended` (409; the order waits), `invalid_packs`, `invalid_name` (400).
- **Academies** cannot grant these products: `grant_contact`, `upsert_offer_grant` and `mark_payment_paid` (for an offer that holds one) answer 403 `service_product_not_grantable` unless the caller is a Schood admin who may grant access. Such a row would give no Schood AI in any case: `productsHeldBy` reads `entitlements` only. To grant Schood AI by hand, support grants the product in the admin console, or writes its `entitlements` row with `source = 'admin'`.
- **Gifts (L18).** A gift purchase issues a code (derived from the system secret and the gift id; only its SHA-256 is stored), valid for 365 days `[ASSUMPTION]`. `pricing/gift-redeem` redeems it once under a row lock (10 tries an hour per person): Plus extends the recipient's Plus entitlement like a purchase, if it counts, and replaces one that does not (a trial); credits are pack credits. The reply says `consent_step: true` unless an age source confirms an adult; the consent guard still applies before any AI use.
- **E12 and offers.** `seams/pricing-engage.ts` registers engage's sitting source (one reference per paid sitting, `pricing:sitting:<payment>`) and the annual offer (only while the annual plan is on sale, with the catalogue's real price and the real monthly comparison).
- **Routes:** `GET pricing/catalog` (anonymous; 503 `catalog_unavailable` when the prices cannot be read after launch, never "not on sale"; `monthly_credits` is what the function grants now: the plan's, or for a pass and for each coach of a team seat the coach area's fair use, `SCHOOD_AI_COACH_FAIR_USE_CREDITS`), `GET pricing/me` (with `credit_sources` and `plan_ends_at`, as in `core/me`) and `POST pricing/sync`, which answer the same: `purchases` also lists `state: 'refused'` rows (paid, for support to put right) and `'refunded'` ones, and with `?payment=<uuid>` the answer has `payment: { id, plan, status }` when that payment is the caller's own (`plan` is null for another service's); for anyone else's, an unknown or a mistyped id there is no `payment`. `status` is `refunded` once a refund is recorded, though the Click row stays `paid`. Then `POST pricing/gift-redeem`, `POST pricing/team-setup`.
- **Refunds** `[DECIDED]`: when a Schood AI payment is refunded, the plan and the unused credits it gave stop at once, and nothing another payment gave. `ai_pricing_refund(payment, reason)` does it (service role only, one row per payment in `ai_pricing_refunds`, under the buyer's lock and the locks of what it changes, audit event `pricing.refunded`). It moves no money and no platform credit: a person returns the money in Click.
  - **How it starts.** The Click function cannot record a refund: a paid Click row can never change status (`payments_click_immutability`), and a cancel from Click after payment is answered "already paid". So a Schood admin records it: `GET admin/refund` previews (`ai_pricing_refund_preview` runs the refund and rolls it back, so the preview is the result) and `POST admin/refund` needs `confirm: true` (else 400 `confirm_required`) and a reason. Other codes: `not_found`, `not_schood_ai`, `not_paid`, `invalid_reason`. A payment of another provider whose status becomes `refunded` is picked up by `pricing/sync` and the five-minute job (`refunded` in its result), whatever its age.
  - **Credit pack:** what is left of it, never below zero. Packs share one balance, so credits count as spent oldest pack first. A call still running that fails later gives its credits back to the pack; the job takes them for three days.
  - **Gift:** not redeemed, the code is revoked; redeemed, its own unused days of Plus or its leftover credits go from the recipient. **Exam sitting:** one not started is no longer offered; a started one stands. **Not delivered yet:** never delivered.
  - **Plan or coach pass:** the unused days of this payment. Days are used in the order they were added, so the days of other payments and gifts move up and stay whole; with nothing else paid for, access ends now. The credits of the running cycle go when the refunded days were the ones running. Children of a refunded Plus Family lose theirs too: only those linked to that parent now (an active link in the parent's own workspace, as the plan source counts them), and not a child whose other parent's Plus Family still runs; that child keeps the place, its cycle and its credits, to the later of the two ends (`ai_pricing_family_cover`). Paid but not granted yet, or a grant that was claimed and never completed (a stuck grant): `state` `waiting`, and the job takes the days back once they are granted. A grant counts as done only when `grant_completed_at` is set: `entitlements.updated_at` changes with every grant, refund or support edit, so it never says which payment wrote the row. A stuck grant waits until it completes; support finds it in the admin payments' incomplete grants. A payment's days count from when its grant completed, and a claim that never completed adds no days that other refunds count.
  - **Coach Team:** an order not set up cannot be any more. Otherwise its unused seat-days, and the seats it added; `team-setup` records the team before each order (`seats_before`, `until_before`, `mode`) for this. Seat-days are used in the order the orders were added, by however many seats the team had, so an order the team has used up gives nothing back and later orders keep all of theirs (5 seats bought, 10 added the same day and refunded 10 days later: the 15 seats used the first order up, so the team ends). Members stay: the team never gets smaller than its members, its time gets shorter instead. An order never gives back more than its own rest by the orders' own timeline (`ai_pricing_team_rest`): the seats and ends the setups gave and the refunds left, used oldest order first. Seats and days support added by hand are not in that timeline, so they are used after every order's and stay, also when an older order is refunded (5 seats for 30 days refunded after 20, with a newer order and 10 days support added: 50 seat-days go, support's 50 stay). A rest under one second of the team's time (fewer seat-seconds than seats, as an end rounded to the microsecond can leave) is nothing: nothing changes and nobody's credits stop. The last order still in force records the team after each setup or refund (`team_seats`, `team_until`), also after a refund that takes nothing (the team as it is, unless it was changed by hand). A setup on a team that differs from that record marks the new order `after_hand` (and `after_hand_seats` when the seats differ), so a change by hand stays known after the new order records the team again.
  - **When the data cannot say exactly** what a payment added (support changed an end date or a team by hand), it is counted both from the dates of the payments and from what is there now, and the smaller amount is taken. A team counts as changed by hand when its seats or end differ from what the last order or refund recorded, or when an order set up after this one was marked `after_hand`; only then is the order also limited to what the team has over the team without it. A size set by hand (seats that differ, or `after_hand_seats` on a later order) stays. Time no payment explains stays. Access without an end date is not touched.
  - Plans and team seats are remembered for about a minute per function instance, so AI may answer that long after a refund. For three minutes an end later than the one the refund left is not believed, so a remembered plan starts no new credits (`ai_credit_sources.refunded_at`, `paid_through` set to the end the refund left). A plan bought again after the refund is believed at once: an entitlement that started at or after the refund, or (as a grant keeps the start of an entitlement that is still active) a payment of the owner for the source's product whose grant completed after the refund, a Plus gift redeemed since, or for a Family child a Plus Family of a parent linked now (`ai_credit_source_bought`). Only a purchase that still holds counts: a payment that is paid (`paid`, `success`, `completed`) and has no refund recorded, a gift whose payment has none. `refunded_at` is after the refunded payment's own grant or redemption: a grant takes no buyer lock, so it can complete while the refund waits for the tenant, and its entitlement start and its grant are then still before the refund, never a purchase since. A Coach Team seat always waits the three minutes: its start is when its member joined, which says nothing about the team's end, so a start after the refund does not count either.
- **Account closure:** `ai_pricing_erase_account` unlinks the person from fulfilments and gifts (financial records stay).
- **Not here:** credits alone do not unlock features (packs top up a plan, a pass or a seat) `[ASSUMPTION]`; whether and when a refund is granted, Telegram Stars `[VERIFY]` and C9 wholesale billing are owner decisions.

## Your own data

- `DELETE core/history` deletes every conversation of the caller in every workspace they belong to (Settings → Your data).
- `GET/PUT core/notify-prefs` (also for the worker): the caller's own `time_zone`, `quiet_start`, `quiet_end`, `daily_limit` (0 to 2), `preferred_hour` (or null), `delivery` (`telegram`, `web`) and `muted` kinds or areas, with the registered `kinds` to show.
- `ctx.repo.learningEvents({ userId, afterId?, limit })` reads a person's learning events in order, from Postgres and the memory repository alike (folding events into XP, tests, dev stacks).
- **Retention:** messages older than 180 days, then conversations left empty, are deleted daily (`ai_purge_old_chats`, pg_cron job `schood-ai-chat-retention-v1`). Do not keep copies of chat text in your own tables.
- **Account erasure.** Closing a Schood account runs one database transaction (the `account_erasure_transaction` trigger on `auth.users`). Schood AI is part of it.

  > **Closing an account does not delete the `users` row. It anonymises it** (and marks it closed). So **`on delete cascade` from `users(id)` never fires when an account closes.** A table that relies only on `references users(id) on delete cascade` keeps the person's data after they closed their account, which breaks the promise Schood makes them.
  >
  > **Every area must remove its personal data through the registry or a hook below**, in the same migration that creates the table:
  > - rows keyed on the person (`user_id`, `student_id`, `guardian_id`, …) in **any** table, including tables inside a centre workspace;
  > - rows that name the person in another column, files and cross-table records.
  >
  > The only cascade that does fire is from `ai_workspaces`, because core deletes the person's **personal** workspace. Centre workspaces stay, so a learner's rows inside a centre stay unless you register them. Add a DB test that closes an account through `auth.users` and checks your tables are empty for that person.

  What core removes:
  - The `user_id` tables in `account_personal_erasure_tables()` are deleted: `ai_threads` (and their messages), `ai_generations`, `ai_learning_events`, `ai_notify_prefs`, `ai_notify_daily` and `ai_calls`.
  - Then `ai_erase_account(p_user)` runs as a service hook (`account_erasure_service_hooks()`, migration `20261030140000`):
    - the personal workspace goes, with everything that cascades from it (pages and versions, conversations, jobs, actions, assistants, invites, balance);
    - centre memberships and the invites the person issued go;
    - pages they wrote in a centre stay in that centre;
    - every `ai_credit_ledger` row stays, with `user_id` (and the deleted personal workspace's `workspace_id`) set to null;
    - their reports lose the reporter and their note;
    - a centre they own that others still use blocks the closure with `account_ownership_transfer_required`; a centre they own alone is suspended.
  - **Registering your own tables.** Do it in your area's migration, using your range:
    1. **Plain personal rows keyed on `user_id`:** append the table to `account_personal_erasure_tables()`, the same additive pattern as `20261030130000_schood_ai_retention_and_erasure.sql`. That installs the closed-account guard too. This covers the table in every workspace, centres included.
    2. **Rows inside a workspace** (`workspace_id … references ai_workspaces on delete cascade`) go with the personal workspace automatically. In a centre they stay, so a row about the person in a centre (their progress, their messages, their attendance) still needs 1 or 3. Only the centre's own material (a page a teacher wrote) stays on purpose. Use `on delete set null` only for records that must outlive a workspace, such as financial ones.
    3. **Anything else** (rows keyed on another column, unlinking instead of deleting, files, cross-table rules): write `public.<area>_erase_account(p_user uuid) returns jsonb`, `security definer`, revoked from `public`, `anon`, `authenticated` and `service_role`. Append its name to `account_erasure_service_hooks()` the way `20261030150000_schood_ai_account_erasure.sql` does.
    - Hooks run in the closure transaction after the core erasure. They must be idempotent. Raising aborts the whole closure, so raise only to refuse it (`account_ownership_transfer_required`).
    - Hooks run in registration order. Core's `ai_erase_account` (migration `20261030150000`) comes first, so when your hook runs, the personal workspace, centre memberships and issued invites are already gone. Key your cleanup on user ids, not on memberships.
    - The learner area's `learner_erase_account` (migration `20261030200100`) is the reference example. It deletes family links and AI duels and unlinks guardian consents, and it registers itself exactly this way.
  - Never delete append-only financial rows; unlink them. Add a test to your DB tests that closes an account through `auth.users` (see `supabase/tests/schood-ai-erasure.integration.sql`).

## Data and tables

### Core tables (owned by the core agent)

Migration `20261030100000_schood_ai_core.sql`. Every one has RLS on with no policies, so only the service role reads it.

| Table | Purpose |
|---|---|
| `ai_settings` | The global switch, per-feature switches and caps (one row) |
| `ai_workspaces`, `ai_workspace_members`, `ai_workspace_invites` | Workspaces. Roles: owner, admin, teacher, student, parent. Monthly member budgets. The centre agent builds invites, seats and budgets on these. |
| `ai_credit_accounts`, `ai_credit_sources`, `ai_credit_ledger` (append-only), `ai_usage_daily` | Write only through the SQL functions: `ai_credit_source_charge`, `ai_credit_source_balance`, `ai_credit_refund`, `ai_credit_grant`, `ai_take_call` (and the older `ai_credit_charge` and `ai_credit_balance`, kept for the function version before sources). The service role cannot write these tables directly. |
| `ai_providers`, `ai_models`, `ai_model_routes`, `ai_calls` | The registry and call log. The log takes inserts only. |
| `ai_threads`, `ai_messages`, `ai_specialists` | Chat |
| `ai_generations` | Jobs: `requested → generating → ready → approved/rejected/failed`, with `heartbeat_at` for interrupted runs. Teacher and centre create and update them; `core/generations` polls and decides. |
| `ai_pages`, `ai_page_revisions` | Library pages. The core agent extends these in milestone 2 for the shared library and editor that teacher and centre use. |
| `ai_actions`, `ai_reports`, `ai_audit_events` | The Approve & run queue, reports, audit |
| `ai_learning_events` (append-only), `ai_notify_prefs`, `ai_notify_daily` | Events and the notification budget. `ai_notify_daily` is written only by `ai_notify`. |

### Your own tables

- Prefix them with your area, for example `ai_learner_*`, `ai_teacher_*`, `ai_centre_*`, or `coach_*` for the coach engine as the doc names them.
- Enable RLS on each with an explicit `alter table public.<t> enable row level security;` line (`verify:prod` checks for it), and revoke from `anon` and `authenticated`.
- Reference `ai_workspaces(id)` and `users(id)` with `on delete cascade`. The `users` cascade covers only a hard delete. **Account closure anonymises the `users` row, so it never cascades:** register every personal table for erasure (see Your own data → Account erasure).
- Do not alter core tables. If you need a column there, ask the core agent.

## Migration ranges

| Owner | Range |
|---|---|
| Core | `20261030100000`–`20261030199999` |
| Learner and parents | `20261030200000`–`20261030299999` |
| Teacher | `20261030300000`–`20261030399999` |
| Centre | `20261030400000`–`20261030499999` |
| Pricing | `20261030500000`–`20261030599999` |
| Coach engine | `20261030600000`–`20261030699999` |
| Coach packs | `20261030700000`–`20261030799999` |
| Engage | `20261030800000`–`20261030899999` |

Test your migration the way `scripts/test-schood-ai-db.mjs` does: PGlite plus a throwaway Postgres container. Apply it twice.

## Callers other than browsers

The trusted Telegram worker sends three headers:

- `X-Schood-Service-Secret` (`SCHOOD_AI_SERVICE_SECRET`, at least 32 characters);
- `X-Schood-User-Id`;
- `X-Schood-Telegram-Chat-Id`.

The handler checks that this chat is linked to that user (`users.telegram_chat_id`, set by `telegram-link`). It refuses any request that also carries an `Origin`. Only routes with `service: true` accept the worker, never `admin/*`. Plans and credits apply to that person as usual. `ctx.user.via === 'service'` and `token === null`, so token-based context such as `learner_profile` is skipped. Learning events from this path are tagged `source: 'telegram'`.

### Scheduled jobs (`registerSystemJob`)

Something real calls them: **pg_cron runs `core/system-tick` every five minutes** (job `schood-ai-system-tick-v1`, minutes 2, 7, 12 … of each hour; migration `20261030180000`, through `invoke_schood_ai_system` and pg_net). The tick answers at once and runs the due jobs after the response. Register a job at module load in your `mod.ts`; you need no route and no cron entry:

```ts
registerSystemJob('centre.monday_brief', {
  area: 'centre',
  schedule: { weeklyAt: '08:00', weekday: 1 },          // or { dailyAt: '07:30' }, or { everyMinutes: 15 }
  timeoutMs: 60_000,                                     // 1 to 120 s, default 60 s
  async run(ctx) {                                       // a system ctx of your area: no user (see below)
    for (const centre of await ctx.store(centreStore).dueBriefs(50)) { … ctx.paidBy(centre.id) … ctx.notify.send(ownerId, …) }
  },
});
```

- **Names** are `<area>.<job>`. Times are local to `timeZone` (default `Asia/Tashkent`); `everyMinutes` (5 to 1440) is aligned to UTC.
- **Once a period:** a job runs on the first tick at or after its period starts. `ai_system_claim` makes "due and not running" atomic, so overlapping ticks never run a job twice. A run holds a lease of its timeout plus 30 seconds.
- **Failures:** a thrown error or a timeout hands the period back, and the next tick retries it, at most three times a period. `ai_system_runs` keeps the last status and a short error (no personal data in error messages). A new period starts fresh.
- **Bounded and idempotent:** do a limited batch per run and remember progress in your store; a retried run must not send or charge twice (use `dedupeKey` and charge references). Jobs run three at a time; one that could not finish inside the tick's 130-second budget waits for the next tick.

### System routes (`system: true`): scheduled work

- **Callers:** `X-Schood-Service-Secret` alone, with no `X-Schood-User-Id`, no `Authorization` and no `Origin`. The secret is either the worker secret (`SCHOOD_AI_SERVICE_SECRET`, for a bot's own cron) or the system secret pg_cron sends.
- **Scheduled jobs and system routes get the same ctx.** Prefer `registerSystemJob`. Use a system route of your own only for a cadence the scheduler cannot express or for a caller other than pg_cron (a bot's own cron).
- **Scheduling a route of your own** uses the repo's `invoke_*_worker` pattern (migration `20261030160000`). Schedule it in your area's migration:

  ```sql
  select cron.schedule('schood-ai-engage-deliver-v1', '*/15 * * * *',
    $$select public.invoke_schood_ai_system('engage/system-deliver', '{"bot": "student"}')$$);
  ```

  `invoke_schood_ai_system(route, body)` posts to the function with the system secret from `internal_runtime_secrets` (`schood_ai_system_secret`, made by the migration). Unschedule by name first, as `20261030130000` does, and stagger minutes away from the existing jobs (03:23, 03:29, 03:35, 03:41, and minute 7 hourly).
- **What runs:** `ctx.caller === 'system'`.
  - Throws (`user_required`): `ctx.user`, `ctx.workspace()`, `ctx.plan()`, `ctx.ai`, `ctx.context()`, `ctx.events.emit`, `ctx.functions.call`, `ctx.credits` and `ctx.gateway`. So a job can never act as a person.
  - Available: `ctx.store`, `ctx.repo`, `ctx.notify` (by explicit user id, including `send`), `ctx.audit` (no actor), `ctx.planFor(workspaceId)` and `ctx.paidBy(workspaceId)` for AI. A person's own brief charges their personal workspace; a centre's Monday brief charges the centre.
- **Keep jobs short and bounded** (a `limit` in the body), idempotent, and tolerant of one person's failure.

### Anonymous routes (`anonymous: true`)

- **Who uses them:** a Live Quiz player with a code and a nickname, a shared Skill Passport link, a certificate QR check, a centre's placement or admissions widget.
- **Limits:** 30 requests a minute and 1000 a day per caller IP and route, unless you set `anonymous: { perMinute, perDay }`. Over the limit the answer is `429 rate_limited` with `retry_after`. Only a salted hash of the address is kept, for two days.
  - `rateKey(req, { store, body })` counts by something else.
    - A centre bot's webhook returns the bot's id when its `X-Telegram-Bot-Api-Secret-Token` matches a bot in your store, so each bot has its own budget whichever Telegram address calls.
    - A Live Quiz route returns the open game from `await body()` (the parsed JSON body; your route can still read it) or from the query, so a whole class behind one school address plays on the game's budget.
    - Return null for anything you do not know, so made-up tokens and codes stay limited per IP and cannot buy a fresh budget. The key is hashed with the salt like an address.
    - With a `rateKey`, `perMinute` and `perDay` (up to 3000 and 1000000) apply per key. A per-IP ceiling across all keys still applies: `ipLimit: { perMinute, perDay }`, default 3000 a minute and 300000 a day, at most 6000 and 2000000. A request is checked against its key first, then the ceiling.
    - Requests your `rateKey` did not recognise (it returned null) are limited per IP by `unkeyedLimit: { perMinute, perDay }`. It defaults to the ordinary anonymous limit (30 a minute, 1000 a day). It can be set lower, but never above the route's own limits or the ordinary maximum (600 a minute, 100000 a day). So made-up Live Quiz codes never get a keyed route's 3000 a minute.
- **Embeddable widgets:** `anonymous: { cors: 'any' }` answers CORS for any `Origin` (`GET`, `POST`, `Content-Type` and `X-Schood-Locale` only, no credentials, so no browser session crosses over). Core does not know a centre's sites, so the route must check `ctx.origin` against the centre's own list and refuse others. Serve `/embed/widget.js` from the app or Pages; it calls this route.
- **Webhooks:** Telegram sends the bot's secret token in `X-Telegram-Bot-Api-Secret-Token`. Read it from `ctx.headers`, find the bot by a hash of it in your store, compare in constant time, and answer 200 quickly (Telegram retries otherwise). Never log the token or the update.
- **What runs:** `ctx.caller === 'anonymous'`, with the same throwing members as system routes; a token, if sent, is ignored.
  - No AI unless a centre pays: `ctx.paidBy(centreWorkspaceId)` charges the centre's pool under the centre's plan and switches. Check that the centre turned the widget on (your own setting) before you call it.
  - Return only what the person chose to share; never put personal data in the URL.
- **From the app:** `api(path, { anonymous: true })` sends no token.

## Notifications (`ctx.notify.send`)

`ctx.notify.send(userId, { kind, text, buttons?, dedupeKey? })` sends one Telegram message through the Schood bot. It is the one delivery path for the centre brief, learner briefs and engage messages.

- **In order:**
  1. their `delivery` choice must include `telegram`, else `delivery_off`;
  2. their account must be active with a linked Telegram chat, else `no_telegram`;
  3. `ai_notify` takes one message from the budget: a muted kind or area is `muted`, quiet hours `quiet_hours`, the daily limit `daily_limit` (each with `retryAt`);
  4. the `send-telegram` function delivers it (service-role call, `notification_type: schood_ai.<kind>`, plain text). It applies the person's Schood notification settings and logs `platform_notifications`. Its answer becomes `sent`, `deferred` (with `retryAt`; it queues the message itself), `suppressed` or `failed`.
- **Refusals 1 and 2 use none of the budget.** A message refused at 3 never reaches the bot.
- `kind` is one you registered with `registerNotifyKind` (`centre.brief`). `text` is plain text, 1 to 4000 characters, in the person's language. `buttons` (at most 4) open Schood AI pages by path (`/centre`, never a full URL). `dedupeKey` makes a retried job send once.
- Send at `prefs.preferredHour` when it is set (a scheduled job can check it). Web delivery is your own in-app feed.

## A workspace's own model keys (C15)

The centre area keeps a centre's own provider keys (sealed in Supabase Vault, never in a table in plain text) and registers one resolver:

```ts
registerOwnKeyResolver(async ({ workspaceId, providerKey, store }) => {
  const key = await store(centreStore).ownKey(workspaceId, providerKey);   // enabled keys only
  return key ? { label: key.label, apiKey: key.secret, feeCredits: key.fee } : null;
}, {
  // Has this workspace any enabled own key? No unsealing; core asks only when its plan lacks C15.
  configured: async ({ workspaceId, store }) => (await store(centreStore).ownKeyCount(workspaceId)) > 0,
});
```

- **The plan comes first.** Core asks the resolver only when the workspace's plan grants C15 (Enterprise), so a lapsed or downgraded plan never unseals a key. Personal workspaces never have own keys and nothing is checked there.
- **Keys without C15 are refused.** When a centre's plan does not grant C15, core asks `configured`. If the centre still has keys, the call is refused with `plan_required` (`plans: ['enterprise']`, `feature: 'C15'`), with nothing called or charged. It is never moved to Schood's keys and credits without the centre knowing. To use Schood credits again, the owner removes the keys. Register `configured`: without it core cannot tell, and treats the centre as having no keys.
- **If the key store cannot answer** (the resolver or `configured` throws), the centre's call is refused with `ai_unavailable` (`reason: 'own_key_check'`). It is never moved to Schood's key and never free.
- When the workspace has a key for a provider on the route, the gateway tries **only** those models, with that key. It never falls back to Schood's keys, so a centre's bad key fails the call (refunded) rather than costing Schood.
- **Charging:** the call charges `feeCredits` (0 to 1000, the platform fee) instead of the credit price; 0 or left out charges nothing (a contract fee billed from `ai_calls`).
- **Logging:** `ai_calls.provider_key` is `byok:<label>` with no USD cost, so it never counts against Schood's spend cap. The key is never logged, stored or returned. The shared circuit breaker ignores these attempts.
- Plans, roles, switches and the call caps still apply.

## Chat stream (`POST core/chat`)

- **Body:** `{ client_message_id, message?, thread_id?, specialist?, regenerate? }`.
- **Before streaming:** refusals come back as JSON errors and nothing is stored.
- **Events:**
  - `start {thread, user_message_id, message_id, credits, balance, context}`
  - `delta {text}`
  - `done {message_id}`
  - `error {code, reason, refunded}`
- **After the stream:** a failed answer is refunded. A stop by the person keeps the charge and the partial text. `regenerate: true` answers the last message again.

## Learning events

`ctx.events.emit({ kind, area, feature, skill?, verified_minutes?, score?, outcome?, ref? })`.

- **Kinds:**
  - verified: `turn_scored`, `check_passed`, `drill_finished`, `mock_finished`, `outcome_recorded`;
  - not verified: `check_failed`, `lesson_viewed`, `goal_set`.
- Only verified kinds carry minutes; the database enforces it.
- Emit after a real learning act only. Opening something is never verified.
- An invalid event is logged and dropped, never thrown.

## Shared files you may touch (additive edits only)

| File | What you may add |
|---|---|
| `packages/ai-core/src/credits.ts`, `plans.ts` | New keys and rules |
| `packages/ai-core/src/schema.ts` | New builders, if you need them |
| `packages/ai-core/src/materials/<kind>.ts` | New files for your material kinds (re-export them from your own module; `mod.ts` stays core's) |
| `supabase/functions/schood-ai/<your area>/**` | Your own code |
| `handler.ts` | Nothing: your `mod.ts` is already registered |
| `.github/workflows/schood-ai-ci.yml` | New test paths |
| `release/manifest.json` | When you ship |
| `.env.example` | New key names |

Everything else in `supabase/functions/schood-ai/` (core, admin, gateway, providers, context, credits, prompt, repositories, types) belongs to the core agent. Ask before changing it. If you need a new `RequestContext` member, ask for it instead of adding it.

## Tests

- `deno test --no-lock supabase/functions/schood-ai/` and `deno check --no-lock supabase/functions/schood-ai/index.ts`.
- Write your area's tests with `fixture.test.ts`. Pass `modules` to add your module, and `setProvider` for model output.
- `f.notifySends` lists what `ctx.notify.send` handed to the Schood bot, and `f.setNotifyOutcome({ outcome })` changes the bot's answer. `fixture({ systemJobs })` sets the jobs `core/system-tick` runs (or call `runSystemTick` from `scheduler.ts` directly), and `fixture({ ownKey })` fakes a workspace's own keys. See `services.test.ts`.
- Core's tests must pass with every area's registrations loaded. Never assert that the specialist list or `custom_context_kinds` is exactly core's own; look for the entries you care about. `extensions.test.ts` registers an area specialist, a provider, a guard and a plan source to keep that true.
