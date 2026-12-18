# 47 — Shared learner core (PE-07)

| Field | Value |
|---|---|
| ID | PE-07 |
| Status | design, not approved, nothing built |
| Written | 2026-12-17, against `origin/main` at `52a25b4b` |
| Depends on | A stable production database (see "Release gate") |
| Unlocks | Family view, Skill Passport, one inbox, study abroad, Schood AI relaunch |

Tags follow [README](README.md): `[PROPOSED]` needs the owner's yes, `[ASSUMPTION]` is our guess, `[VERIFY]` must be checked.

## Read this first: almost nobody is using it yet

Checked on production on 2026-12-17, read-only, counts only:

| | |
|---|---|
| Accounts with an email or Google sign-in | 129 |
| Of those, signed in during the last 90 days | 5 |
| Newest such account | 24 October 2026 |
| Other accounts, with no password or sign-in method | 322, probably our own release tests: the recent ones appear on release days and none came back |
| Learners with a daily plan in the last 30 days, any service | 0 |
| Learners using two or more services | 0 |
| Completed English activities on record | 0 |
| Homework hand-ins in the last 30 days | 0 (41 in total, last on 21 October) |
| Last payment marked paid | 25 February 2026 |

The shared core solves a problem for people who use several services. Today there are none. So this design is split: **build Phases 0 and 1, then stop** until real learners show the rest is needed. Phases 2 to 5 are written down so they can be built quickly, not because they should be built now.

## What the learner gets

One page, **Today**, at `schood.online/today`:

> **Today · 30 minutes**
> 1. Homework: Present Perfect, due tomorrow · 10 min
> 2. Review 12 things you missed · 5 min
> 3. SAT: Algebra drill · 15 min
>
> SAT in 23 days · IELTS in 4 months

It covers every service the learner uses. They set a goal once, and each service follows it. Nothing they missed is forgotten because they switched apps.

## Decisions

1. **Connect, don't merge.** Every service keeps its own content, grading and tables. The core reads them and owns only the facts that belong to no single service.
2. **One owner per fact.** The table below says who owns what. Nothing is stored twice without a named owner.
3. **Read when the learner opens the page.** No new scheduled jobs, no queue, no background copying. The October outage followed a release that added scheduled jobs to this same small database.
4. **No new Edge Function.** Extend `student-center`. Production already has about 100 functions, which looks like the plan's limit.
5. **Never invent a goal.** A default value is not a goal. The core shows only what the learner confirmed.
6. **One broken service never blanks the page.** It is listed as unavailable and the rest still shows.

## What exists today

### Goals: eight places, three traps

| Where | Holds | Trap |
|---|---|---|
| `learner_language_goals` | Target CEFR, minutes per day, goal date in `metadata` | |
| `learner_subject_goals` | Maths target points, exam date, minutes per day | |
| `ielts_practice_user_goals` | Target band, minutes per day | `target_date` is start date + programme length, **not the exam date** |
| `sat_practice_user_goals` | Target score, test date, hours per **week** | A row with 1400 is created automatically; `goalsSet()` tells real from default |
| `ielts_`, `sat_`, `toefl_playbook_user_profiles` | Target and deadline again | Targets default to 6.5, 1200 and 90 |
| `ai_engage_goals` | Schood AI journeys | Not live; leave alone |

The adaptive guide (`_shared/guide-goals.ts`) already maps one answer to most of these tables. The core reuses that mapping.

### Daily plans: every main service already saves one

| Track | Table | Done marker | Minutes |
|---|---|---|---|
| English | `learner_language_daily_plans` | `tasks[].done` | `tasks[].estimated_minutes` |
| IELTS | `ielts_practice_plan_items` | `status = 'completed'` | From the linked blueprint's `estimated_minutes`; 15 if missing `[ASSUMPTION]` |
| SAT | `sat_practice_plan_items` | `status = 'completed'` | `estimated_minutes` |
| Admission Maths | `learner_subject_daily_plans` | Worked out from the day's answers | 1.5 per question in the compulsory block, 3 in the specialised one (the planner's own numbers) |

This is why the core can be small: Today reads saved plans and never builds a plan itself.

### Review: five real queues

| Queue | Due column | Repeats after (days) |
|---|---|---|
| `learner_review_items` (English, plus consented homework mistakes) | `next_due_at`, `box < 4` | 1, 3, 7 |
| `user_vocabulary_notebook_entries` (words) | `next_review_at`, not archived | FSRS |
| `ielts_practice_item_reviews` | `next_review_at`, not archived | 1, 2, 4, 8, 16 |
| `sat_practice_srs_queue` | `next_review_at` | Leitner, 5 boxes |
| `learner_subject_mastery` (Maths topics) | `next_review_at` | 1 to 32 |

**Do not count** `ielts_srs_question_reviews`, `ielts_practice_mistake_notebook` or `sat_practice_mistake_notebook`. They summarise the same mistakes, so counting them would show one mistake twice.

### Existing defects to fix first

Found while reading `student-center/index.ts`:

1. **Finished English tasks stay on the list.** English saves `done: true`; the page looks for `completed` or `status`. The task only disappears when the whole day's plan is finished.
2. **Old plans appear as today's.** The page takes the newest unfinished plan without checking its date, so a plan from last week can show under "Today".
3. **Every English task opens the English home page**, although each saved task has its own link.
4. **"Today" starts at different times.** SAT uses the UTC date, IELTS defaults to UTC, and Maths and English XP use Tashkent. From midnight to 05:00 in Tashkent, SAT is still on yesterday.

## The model

### Who owns what

| Fact | Owner |
|---|---|
| Which exams or goals the learner has, target, exam date, order, paused | **Core**: `learner_tracks` |
| Total minutes per day, rest days, time zone | **Core**: `learner_core_settings` |
| Real exam results for IELTS, SAT, TOEFL | **Core**: `learner_exam_results` |
| Real Maths results | Admission: `learner_subject_milestones` |
| Section bands, exam section, question language, programme length | The service |
| Plans, attempts, mastery, review schedules, answer keys | The service |
| Homework and deadlines | Academy |

### New tables

```sql
create table public.learner_core_settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  daily_minutes smallint not null check (daily_minutes between 10 and 240),
  rest_days smallint[] not null default '{}',          -- ISO weekday, 1 = Monday
  timezone text not null default 'Asia/Tashkent',
  updated_at timestamptz not null default now()
);

create table public.learner_tracks (
  user_id uuid not null references public.users(id) on delete cascade,
  track text not null check (track in ('english','ielts','sat','toefl','admission_math')),
  target text check (target is null or length(target) <= 20),  -- 'B2', '7.0', '1400'
  exam_date date,
  status text not null default 'active' check (status in ('active','paused','done')),
  position smallint not null default 0,
  confirmed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, track)
);

create table public.learner_exam_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  track text not null check (track in ('ielts','sat','toefl')),
  taken_on date not null,
  overall numeric(6,1) not null,
  sections jsonb not null default '{}'::jsonb,
  predicted jsonb,                                     -- what Schood predicted at the time
  source text not null default 'self' check (source in ('self','document')),
  publish_consent_at timestamptz,                      -- null = never used in marketing
  created_at timestamptz not null default now(),
  unique (user_id, track, taken_on)
);
```

All three: RLS on, service role only, added to `account_personal_erasure_tables()` with the `account_closed_personal_guard` trigger, as `20261201140000_english_guided_course.sql` does. `target` is checked per track in code.

### Saving a goal

`save_learner_track(user, track, patch)` is one database function. It writes `learner_tracks` and the service's own goal table **in the same transaction**, so they cannot disagree.

- IELTS: the exam date becomes programme length, as the guide does now. It is limited to 365 days there; the core keeps the true date.
- SAT: minutes per day become hours per week.
- English: `learner_language_goals.metadata` also holds placement, league, reminders and level history. The function changes only `target_cefr`, `daily_time_minutes` and `metadata.goal_plan`, with `jsonb_set`. It must never replace the whole column.
- A service's own goal screen calls the same function. English writes goals in more than one place (onboarding, goal screen, tutor), so all of them must switch.
- A track is switched on only after that service's screen **and** the guide save through this function. Until then the core does not show an editable goal for it.

**First visit:** suggest goals from existing rows that are clearly the learner's own (`goalsSet()` for SAT; a saved row for IELTS), and ask for one confirmation. Nothing is copied silently.

### Reading the page

`learner_core_snapshot(user, day)` returns everything in one database call: settings, tracks, the day's saved plans, due counts, the newest mock per track and upcoming results. Rules:

- Each source is read in its own protected block. A failure adds its name to `unavailable`.
- Each due count stops at 100 and is shown as "99+".
- The function has a 2-second limit. PostgREST applies a function's own `statement_timeout` to the call; confirm the production version does this `[VERIFY]`.
- It replaces the goals and plans queries in `student-center`, so the page makes fewer database calls than now.
- Homework comes from the Academy answer that `student-center` already fetches.
- The browser keeps the last answer and refreshes on open. No polling.

### Choosing today's cards

A pure, tested function in `_shared/learner-today.ts`. All numbers are starting points `[ASSUMPTION]`.

1. **Homework** overdue or due within 48 hours comes first, up to half the day's minutes. Overdue homework always shows, even past that limit.
2. **Review** comes next: up to 30% of the minutes, at least 5 when anything is due.
3. **The rest** is shared between active tracks by exam date:

   | Days to exam | Weight |
   |---|---|
   | No date, or over 90 | 1 |
   | 31–90 | 1.5 |
   | 8–30 | 2.5 |
   | 0–7 | 4 |

4. No block is shorter than 10 minutes. If there isn't room for every track, the one practised longest ago goes first. With 30 minutes, nobody is told to study three exams in one evening.
5. Each block is filled from that service's saved plan. If today's plan doesn't exist yet, the card says **Start today's SAT session** and opens the app, which builds it.
6. Rest days show review and urgent homework only.
7. An exam date that has passed shows **How did it go?**, not more practice.

Each card has one shape:

```ts
type TodayCard = {
  id: string; track: Track | 'homework' | 'review';
  kind: 'homework' | 'review' | 'activity' | 'start' | 'result' | 'replan';
  title: string; reason: string;      // reason is a translation key: 'due_tomorrow'
  minutes: number; href: string; done: boolean;
};
```

### Review

- **First version:** one card, "Review 12 things", that opens into rows: 6 words, 4 SAT, 2 grammar. Each row opens its service.
- **Second version:** one mixed session on one screen. Every answer goes to the service that owns the question, so answer keys never leave it and each keeps its own schedule.
- We do not move everything to one schedule. There is no evidence yet that it would help, and it would disturb every learner's queue.

### After a mock

When a mock result is newer than the current plan, Today shows **Your plan is older than your last test. Update it?** The learner taps, and the service rebuilds its plan. SAT already has `/plans/regenerate`. The plan never changes without the learner.

### Homework that links to practice

Correction to my earlier advice: Academy assignments **can** already link to a Schood activity (`experience_url`, `experience_id`), and a submission can hold a `session_id`. I found no code that brings the result back automatically, so a teacher has to enter the score.

The missing half:

1. The teacher picks an activity from a list instead of pasting a link.
2. The link carries the assignment id, and the attempt records it.
3. When the attempt is scored, the service asks Academy to save the submission, through Academy's existing grading command.
4. The teacher sees **only attempts started from that homework**, never the student's private practice.

## Privacy

| Viewer | Sees |
|---|---|
| The learner | Everything |
| Centre or teacher | Results of homework they set; nothing else from the core |
| Employer (Company English) | What employee consent already allows; nothing from the core |
| Parent | Later, through Academy's verified guardian link; needs its own consent design |
| Schood AI | The same snapshot, for that learner only |
| Marketing | A result only with `publish_consent_at`, withdrawable |

## Build order

| Phase | Delivers | Database change | Done when |
|---|---|---|---|
| 0. Fixes | The four defects above; one shared "learner day" helper | None | Finished tasks disappear, old plans don't show, SAT changes day at Tashkent midnight |
| 1. Today | `/today`, all four plans, homework and review counts, Telegram home uses the same cards | One read function | A learner with English, SAT and homework sees all three; switching one source off leaves the rest |
| 2. Goals | Tracks, total minutes, one goal screen | Two tables, one save function | Changing the SAT date on Today changes it in SAT Practice, and the reverse |
| 3. Review | Mixed session | None | 12 items from three services answered on one screen, each schedule updated by its owner |
| 4. Results | "How did it go?", update plan after a mock | One table | A real score is saved beside the prediction |
| 5. Homework | Activity picker and automatic result | Academy change | Homework finished in SAT Practice appears in the gradebook without typing |

**Stop after Phase 1.** Start the next phase only when its evidence exists `[PROPOSED]`:

| Phase | Build it when |
|---|---|
| 2. Goals | 20 learners open Today in a week, and at least 5 use two or more services |
| 3. Review | Learners open the review card but don't finish it across services |
| 4. Results | 10 learners have an exam date within 60 days |
| 5. Homework | 3 centres set homework weekly and ask for it |

Each phase is its own PR behind a switch that starts off. Phase 1 works without goals: tracks are inferred from services with recent plans, with equal weight.

## Release gate

- **Phase 0** can be built now. Release it after the database has gone three full days without an outage (from 2026-12-17), or after the move to Supabase Pro.
- Every phase: check the API before and after, one database step at a time, at a quiet hour.
- Run `explain analyze` on the snapshot against a copy with realistic data. Target: under 100 ms. If it is over 250 ms, don't release `[ASSUMPTION]`.
- Turn off if database time rises noticeably or the page error rate passes 1%. Switching off returns the current Student Center page.

## Measuring it

Record from Phase 1: cards shown, opened and finished, by track.

- **Main measure:** share of active learners who finish at least one Today card on 3 or more days a week.
- **Connection measure:** share of learners with two or more tracks who practise both in the same week.

The baseline is zero (see the first section), so any real use is visible straight away. Leave out test accounts when counting.

## Not included

- Merging mastery scores or showing one overall "Schood score". The scales aren't comparable.
- New points, badges or leagues.
- Family view, Skill Passport and one inbox. Each gets its own design on top of this.
- TOEFL and iTEP daily plans: TOEFL has Playbook plans but no practice plan, so it shows as a goal and exam countdown only.
- Schood AI goals and coach cards, until that service is back.

## Owner decisions

| # | Question | Proposed default |
|---|---|---|
| 1 | Is Today the first page after sign-in? | Yes, for learners. Teachers and centres keep theirs |
| 2 | Does the old `/student-center` address stay? | It redirects to `/today` |
| 3 | Is Today free? | Yes. Paid activities stay locked and labelled |
| 4 | Does English keep its own Today page? | Yes, for the detail inside English |
| 5 | Who pays when a centre sets paid practice as homework? | The centre needs seats. Decide before Phase 5 |
