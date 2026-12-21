# Putting the whole backend in order

Written 2026-12-21. The owner asked for it while Noeos was being finished: *"make sure in the future we order them correctly, like the whole backend."* This is the plan to follow, in this order. Nothing in it has been done yet unless it says so.

## Why it is not in order today

Production has **100 edge functions, and 100 is the most Supabase's free plan allows.** So the newest things moved in where there was a place, not where they belong:

| What | Where it lives now | Where it belongs |
|---|---|---|
| Noeos's AI | inside `feedback-engine`, at `/feedback-engine/noeos` | a function called `noeos` |
| `user-streak` | in the repository, called by `apps/ielts-practice`, **not live** (the call fails quietly) | live, or folded into `ielts-practice` |
| Schood AI, Coach, parts of Company | one function, `schood-ai`, 6 MB, which can only be uploaded through Docker | smaller functions by subject |

The database is at about 308 MB of 500 MB (measured 2026-12-17). It went down for 3.5 hours on 2026-10-31 after a release that did too much at once. That is why every step below is small and stands alone.

## The rules from now on

1. **One service, one function, one name.** The function is called what the service is called. Its own routes live inside it.
2. **Nobody moves into somebody else's function** except when there is no place, and then this table says so.
3. **No `-v2`.** A new version is a route or a flag inside the function. The old one is removed in the release after the last caller is gone.
4. **What two functions share is in `supabase/functions/_shared/` or `packages/`**, with tests that need no database.
5. **Limits are counted in one place** (`ai_rate_take`), AI is asked through one client, and money moves only through Schood's checkout.
6. **Every function has an owner line at its top**: which service, who calls it, what breaks without it.
7. **A migration never waits in a branch.** It is applied within a day of its merge, or it is taken out again.

## The order of work

### 1. Supabase Pro (the owner, before marketing starts)
Same day, by hand:
- [ ] Check that backups run and that one can be restored.
- [ ] `update public.noeos_settings set room_bytes = …`: Noeos's ceiling of 100 MB is there only because of the free plan. One full Plus account is 200 MB, so **raise it before selling Plus in earnest**.
- [ ] `NOEOS_AI_DAILY`: decide what share of the free AI Noeos may use (400 a day now).

### 2. Noeos gets its own function (about an hour)
- [ ] New `supabase/functions/noeos/index.ts` that serves `createNoeosAi` from `_shared/noeos-ai.ts`. The code is already separate; only the address changes.
- [ ] Deploy it, change the address in `apps/noeos/src/ai/index.ts`, release the app.
- [ ] One release later take the `/noeos` route out of `feedback-engine`.

### 3. Take out what nobody calls
Found on 2026-12-21 by searching every app, package, worker and scheduled job. **Look at the last 30 days of calls in the dashboard before removing any of them; ask the owner first.**

| Function | What is known |
|---|---|
| `feedback-engine` | Only a test speaks of it, and now Noeos's AI lives in it. Goes after step 2 |
| `learning-profile-v3`, `learning-attempts`, `recommendations`, `score-prediction`, `content-registry` | No caller in the code. They look like parts of a shared learner record that was stopped after its first phase |
| `admin-exam-playbook`, `admin-function-errors`, `admin-language-config` | No admin screen calls them |
| `tspay` | A payment provider that is not used. Look at the provider's side first: it may be called from outside |
| `send-telegram`, `send-academy-telegram` | Called by the database or by other functions, not by an app. **Probably needed**; check before touching |

### 4. One version of each thing
Both versions are live and both are still called. The simulators choose between them.

| Pair | What to do |
|---|---|
| `score-session`, `score-session-v2` | Compare results on real finished tests, move every simulator to one, remove the other |
| `grade-writing`, `grade-writing-v2` | The same |
| `learning-profile`, `-v2`, `-v3` | One read function for all apps |
| `domain-events`, `domain-events-v2` | Scheduled jobs call them. Switch the job first, wait a week, then remove |

### 5. The migrations that never went live
Fourteen are in the repository and deliberately not applied. A plain `supabase db push` would apply them all, so **pushes come from a copy without them** until this is settled.
- [ ] Nine of the payments rework (#220, `20261010162000` to `20261010174000`): decide whether it is still wanted. If yes, it is a release of its own with a real test payment. If no, take the files out.
- [ ] Five from December (`20261218090000`, `20261219100000`, `20261219200000`, `20261219300000`, `20261219400000`): the same question, one by one.
- [ ] Afterwards `supabase migration list --linked` must show no difference between the repository and production. From then on that is checked before every merge.

### 6. Group what belongs together
Only after 1 to 5, and only where two functions change together anyway:

| Service | Functions today |
|---|---|
| Admin | 20 functions starting with `admin-` → one `admin` with routes, one check of who is an admin |
| English | `english-mastery`, `english-intensive`, `grammar-remediation`, `vocab-drill`, `vocabulary-notebook`, `reading-articles`, `listening-content`, `speaking-*`, `writing-*`, `immersion-missions`, `review-session`, `peer-review` → by skill |
| Teachers | `teacher-office`, `teacher-studio`, `teacher-marketplace`, `student-center`, `parent-report` |
| Telegram | `telegram-app`, `telegram-link`, `telegram-public`, `send-telegram`, `send-academy-telegram`, `academy-telegram` |
| Money | `billing`, `click`, `voucher-redeem`, `trial-claim`, `admin-billing`, `admin-payments`, `admin-coupons`. **Last of all**, with a test payment before and after |

### 7. Deploy functions by CI
Today they are deployed by hand, so production can differ from `main` without anybody seeing it.
- [ ] A workflow that deploys only the functions a merge changed, and says which.
- [ ] A weekly check that what is live is what is in `main`.

## How each step is released
One step at a time, at a quiet hour. The API answers 200 before and after, about 30 minutes between two steps, and the way back is written down first. Nothing live is removed without the owner's yes.
