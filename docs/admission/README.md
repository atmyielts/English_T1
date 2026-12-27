# Schood Telos (national admission test prep, Maths first)

Telos means “goal”. The name was chosen on 2026-12-27: Abituriyent was hard to say, and the owner does not want Uzbek or ethnic-sounding names for services. Its address is `telos.schood.online`; `admission.schood.online` keeps working. Code, tables, the function and the Pages project still say `admission`.

A separate Schood service, built like Assessment Cloud, Exam and Proctor: its own app, Pages project, subdomain and server function. It shares the Schood account, design (`packages/service-design`) and uz/ru/en localization (`packages/service-i18n`). It does not live inside Academy or the main platform.

Product thesis and feature list: `docs/product/11_NATIONAL_ADMISSION.md` (strategy pack, V-ADM).

## Architecture

| Part | Where | Status |
|---|---|---|
| Engine: exam formats, topic graph, mastery, daily plan, prediction | `packages/subject-core` | Phase 1, built |
| Formula rendering, `\( … \)` inline and `\[ … \]` display | `packages/assessment-web/src/MathText.tsx` (KaTeX 0.19.0, loaded only when a question has a formula) | Phase 1, built; used in Exam and Assessment Cloud previews |
| Question bank, review and item statistics | Assessment Cloud, in a Schood content workspace; each question's `classification` holds its topic codes and estimated difficulty, and the private key holds the worked solution (new editor field) | Phase 2, built; the workspace and questions are still to be created |
| Learner state (goal, mastery, answers, daily plans) | `learner_subject_*` tables (migration `20261024200000`), separate from the English `learner_language_*` tables; server-only, with replay-safe and lost-update-safe answer recording | Phase 2, built |
| Server API | `supabase/functions/admission`: `GET state`, `PUT goal`, `GET question`, `POST answer`; off until `ADMISSION_ENABLED` and `ADMISSION_CONTENT_TENANT_ID` are set | Phase 2, built |
| Learner app | `apps/admission` (Today, diagnostic, practice with worked solutions, Progress heat-map, goal), Pages project `schood-admission`, addresses `telos.schood.online` and `admission.schood.online`; shown as Telos in all three languages | Phase 2, built |
| Centre view and full mocks for groups | Assessment Cloud sittings delivered in Exam; a centre dashboard in this service | Next |
| AI step-by-step hints | OpenRouter, never revealing the answer | Next |
| Parent report | Telegram, through the existing bots | Phase 3 |
| Season pass and centre seats | `products` and `entitlements` through Click | Phase 3; blocked on the Click static IP and the pending payment release |

## The engine

- **Formats (PE-02)** are data records with their sources. `publishBlockers` refuses to publish a format without an official source URL, a checker, an effective date, duration, the wrong-answer rule and no open checks. Mocks pin the version they were built for.
- **Topics (PE-03)** form a prerequisite graph. Every topic says which blocks it appears in (compulsory, specialised) and its relative weight.
- **Mastery** is a Rasch-style ability per topic, updated with a Laplace step after each answer: big moves early, small moves once evidence builds up. Evidence fades with a 30-day half-life, so stale topics come back. Correct answers reached with hints count as partial. Five boxes schedule reviews at 1, 2, 4, 8, 16 and 32 days.
- **Daily plan**: priority = points at stake × (1 − mastery), halved while a prerequisite is weak, with weak prerequisites inheriting half the urgency of the topics they unlock. In the last 14 days, partly known topics are preferred over brand-new ones. Due reviews come back. The plan fits the learner's minutes (1.5 minutes a question in the compulsory block, 3 in specialised).
- **Prediction** gives expected points in the learner's maths section with an 80% range. Exam-day luck is independent per question; uncertainty in ability is treated as shared across topics, so the range stays wide until there is real evidence. It is not calibrated against real results yet, so it is always shown as an estimate.

## What we know about the format (checked 2026-12-27)

**From official sources:**

- **Time:** 1 hour for every 30 questions, filling the answer sheet included, so 180 minutes for 90 questions ([regulation 261](https://lex.uz/docs/-3646570), clause 11).
- **Questions:** four options, one answer. An empty, double or badly filled mark gets no points (clauses 49 and 50). The regulation mentions no deduction for a wrong answer.
- **Not allowed:** a calculator, phone, dictionary or book. Bringing one means removal from the test (clause 52).
- **When:** July and August, two shifts a day, at 08:00 and 15:00 (clause 6). Question counts and points are published at least 6 months before (clause 9).
- **Certificates:** a national certificate in a compulsory subject gives full points for that subject; as a specialised subject, B+ to C counts in proportion ([regulation 578](https://lex.uz/docs/-7726569), clause 45).
- **Maths national certificate:** 45 tasks in 150 minutes: 32 closed, 3 matching, 10 open with two parts ([specification](https://api-portal.gov.uz/uploads/165/2025/04/28/09b16d41-dca4-4d1d-2ba1-9c053525b9cf_media_.pdf)). The agency also publishes [sample tests](https://gov.uz/oz/uzbmb/sections/view/49500).

**Still from press and prep sites (checked 2026-10-22):**

- **Admission test 2026/2027:** 5 subjects, 90 questions, 189 points.
  - Compulsory block: native language, Mathematics and History of Uzbekistan, 10 questions each at 1.1 points (11 points per subject).
  - First specialised subject: 30 questions at 3.1 points (93).
  - Second specialised subject: 30 questions at 2.1 points (63).
  - Source: [Spot.uz, 17 March 2026](https://www.spot.uz/oz/2026/03/17/admission2026), reporting the ministry's press service.
- **Maths national certificate** (from prep sites):
  - Format: 45 tasks in 150 minutes, Rasch-scaled to 75 points, no calculator.
  - Grades: A+ 70, A 65, B+ 60, B 55, C+ 50, C 46.
  - Valid 3 years.
  - Converts to admission points: 11 in the compulsory block for any grade. For the first specialised subject, A or A+ gives 93 and C gives 65.8; for the second, A or A+ gives 63 and C gives 44.6.
  - Sources: [testmakon.uz](https://testmakon.uz/milliy-sertifikat/matematika/), [5ball.uz](https://5ball.uz/matematika-sertifikat/).
- **Still to verify (uzbmb.uz did not open on 2026-12-27):**
  - the ministry order with question counts and points, for 2026/2027 and then 2027/2028;
  - that wrong answers lose nothing;
  - the certificate's score scale, grade limits and the B+ conversion (85.8 or 85.9);
  - weights in the topic list. Its topics were compared with the certificate specification, which also names complex numbers, lines and planes in space, limits, the binomial theorem and modelling.

Both formats are `draft` until then. The topic list (`packages/subject-core/src/data/uz-math-topics.ts`, 33 topics) follows the school programme with equal weights and is marked `verified: false`.

## Phases

1. **Foundations (this release):** engine, formats, topics, formula rendering.
2. **MVP, Maths only, uz and ru:**
   - content workspace and worked solutions in the answer key;
   - `learner_subject_*` tables and the `admission` function;
   - the app with diagnostic, daily practice, heat-map, mocks and prediction;
   - a free beta with 1–2 centres.
3. **Paid season:** season pass and centre seats through Click, parent report, centre dashboard, the nationwide Sunday mock.

## Content rules

Original items only, each in Uzbek (Latin) and Russian with a worked solution, approved by someone other than the author (Assessment Cloud enforces this). AI may draft; a human approves before anything is published.

## How the learner loop works

1. **Goal:** the learner picks where they sit Maths (compulsory block, first or second specialised subject), the language of the questions (uz or ru), minutes a day, and optionally the exam date and a target.
2. **Diagnostic:** one medium question for each topic in their block that has approved questions. Topics without questions are skipped, so the diagnostic never gets stuck while content is being written.
3. **Today:** once the diagnostic is done, the day's plan is built from the results and stored, so it stays stable until midnight in Tashkent. Only practice and review answers count towards it.
4. **Practice:** questions come near the learner's level, avoiding the last 60 seen. After each answer the learner sees right or wrong, whether it looks like a slip or a gap, the correct answer, the worked solution and how the topic's mastery moved.
5. **Progress:** every topic with its mastery, grouped by strand. Topics without questions say so instead of offering practice.

## Trying it locally

```bash
npm --workspace apps/admission exec -- vite build --outDir /tmp/admission-dist
deno run --no-lock --allow-net=127.0.0.1 --allow-read scripts/admission-dev-stack.ts /tmp/admission-dist 4793
```

Build with `VITE_SUPABASE_URL=http://127.0.0.1:4793` and `VITE_SUPABASE_ANON_KEY=fixture-anon`. The stack runs the real handler over an in-memory store with eleven sample questions; sign in with any email and the password `synthetic`.

## Launch checklist (in order)

1. Create the Schood content workspace (a tenant) in Assessment Cloud and invite the writers and reviewers.
2. Write and approve questions: topic codes and estimated difficulty in the classification, a worked solution in the key, Uzbek and Russian versions as separate questions.
3. Set `ADMISSION_CONTENT_TENANT_ID`, then `ADMISSION_ENABLED=true`.
4. Free beta with one or two centres; watch item statistics and retire weak questions.

## Starter question bank

`scripts/admission-starter-bank.ts` writes `output/admission/math-starter-uz.json` and `math-starter-ru.json`: 132 questions per language, 4 per topic across difficulty bands, each with a worked solution. Every answer is computed in code, and `scripts/admission-starter-bank.test.ts` checks that both files import cleanly into Assessment Cloud, that every key scores, and that formulas are balanced. The wording is a machine draft: import into the content workspace, then a reviewer who did not write the questions corrects and approves each one. Tags `admission-math` and `starter-draft` mark them for later replacement by original items.

```bash
deno run --no-lock --allow-write=output scripts/admission-starter-bank.ts 4
```

## Written topics

`content/admission/` holds the questions written for learners, topic by topic. The first is `math-percent.ts`: 45 questions on percentages and proportions, each in Uzbek and Russian with a worked solution, and the mistake behind each wrong option. `scripts/admission-topic-bank.test.ts` works out every answer a second time and compares the numbers in the two languages.

```bash
deno run --no-lock --allow-write=output scripts/admission-topic-bank.ts   # import files
node scripts/admission-review-sheet.mjs                                    # printable sheet for the reviewer
```

They are drafts until a Maths teacher approves each one in Assessment Cloud.

## Who it is for and why learners stay

Schood Telos is a Schood service sold directly to test takers (and their parents). It is a subscription, not a one-exam purchase, because the real path has several exams:

- **Maths national certificate:** held several times a year, can be retaken to raise the grade, valid three years. An A gives full Maths points at admission (93 as the first specialised subject, 63 as the second, 11 in the compulsory block).
- **National admission test:** once a year, in summer.
- **In between:** daily practice, reviews and mocks so nothing fades.

What keeps a learner busy every week:

| Feature | What the learner sees | Where |
|---|---|---|
| Exam path | Every exam they aim for, with dates and targets; a countdown to the next one; after each exam they enter the result and get the next step (retake to raise the grade, the admission test, keep reviewing). Results are stored with the prediction shown at the time, to calibrate predictions later. | `Journey.tsx`, `learner_subject_milestones`, `subject-core/journey.ts` |
| Weekly mock | One timed mock per week in the official question count and topic weights (2 minutes a question, as in the real test), autosaved, with points, rank against other Schood learners that week, a topic breakdown and worked solutions. Mock answers move mastery like practice. | `Mock.tsx`, `learner_subject_mocks`, `subject-core/mock.ts` |
| Daily habit | Streak (kept until the end of today), minutes against the daily target, the day's plan. | `Today.tsx`, answers history |
| My mistakes | Every question whose latest answer was wrong comes back (not within ten minutes) until answered correctly; mock misses included, diagnostic misses not. | `question?mode=mistakes` |
| Score trend | The predicted range is saved daily and drawn as a line with its range. | `learner_subject_prediction_snapshots`, `Trend.tsx` |

### Subscription structure

- **Open beta (now):** `ADMISSION_PRODUCT_ID` unset, everyone has full access.
- **Free plan:** goal, diagnostic, exam path, progress and `ADMISSION_FREE_DAILY_QUESTIONS` practice or review questions a day (default 10).
- **Full plan:** unlimited practice and mistakes, and the weekly mock. Granted by the existing Click → `entitlements` path and read through `access-effective`, like SAT Practice. If the access check is down, learners keep access rather than being locked out.
- Prices are not set in code; create the product and set `ADMISSION_PRODUCT_ID` when they are decided.
