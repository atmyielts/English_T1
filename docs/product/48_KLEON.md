# 48. Kleon: the full plan

**Address:** kleon.schood.online
**Status:** plan written 2026-12-19, first version built 2026-12-20, courses added 2026-12-21 (section 9a). Live since 2026-12-21. Prices and search pages added the same day (sections 10 and 10a).
**Owner decisions so far:** a full service of its own, for any industry, named Kleon and part of Schood: same account, its own pages. Company English stops being a separate service and becomes part of it. Companies set their own curriculum, timetable and durations. English is a ready module. It is a service, not a pilot: no offers, limits or prices appear anywhere unless the owner sets them. On 2026-12-21 the owner asked for Kleon to be sold like every other Schood service and left the prices to us.

Tags: `[ASSUMPTION]` is our judgement, not a fact. `[LAWYER]` needs a written answer from an Uzbek lawyer. Law and competitor pages were read on 2026-12-19 and must be rechecked before launch. An independent review checked this plan against the code and the law texts, and its 20 findings are included.

---

## 1. The plan on one page

**What it is.** A company picks a job, shares one link, and Kleon takes each person from applicant to proven employee: learn, test, decide, hire, onboard, observe, improve.

**Promise to the buyer:** *"From applicant to safe, working employee in the first 90 days, in Uzbek and Russian, with the paperwork ready."*

**Why it works for any industry.** The engine knows nothing about logistics or banking. Everything specific to a job sits in a **job pack**: skills, lessons, questions, interview guide, observation checklist and onboarding plan. A new industry needs a new pack, not new code.

**The seven parts**

| Part | What the company gets |
|---|---|
| Learn | Short lessons for applicants and new hires, from a pack or from the company's own documents |
| Test | Job knowledge, realistic tasks and situations, scored by skill |
| Decide | Ranked shortlist, structured interview, a named person's decision with reasons |
| Onboard | One click from "hired" to a day-by-day plan with documents to accept and tasks to sign off |
| Observe | Supervisors rate real work on a phone in 2 to 3 minutes |
| Analyse | Dashboards from advert to day 90, for HR, managers and directors |
| Suggest | Clear next steps, each with its reason, approved by a person |

**What makes it different.** Local rivals cover pieces (section 3). On the pages we read, none showed the whole chain with a decision record, the required safety briefing and first-90-days proof. `[ASSUMPTION]` until we have seen their demos.

**First version:** one complete loop for one job, **warehouse picker**, plus the English test and training we already have. Then the company's own content, then more packs.

**The four things that can stop it**
1. **Name.** One web search on 2026-12-20 found no HR product called Kleon, only "Kleos HR". No trademark register has been checked. Do that before spending on adverts.
2. **Hosting.** The database has no automatic backups and limited space. Supabase Pro (from $25 a month) comes before the first real applicant.
3. **Content.** The code is the easier half. Packs need review by people who do the job.
4. **Demand.** Company English has no customers today. One real employer should be trying Kleon before we start Phase 3.

---

## 2. What happens to Company English

Checked in production on 2026-12-19: **0 workspaces, 0 members, 0 test attempts, 0 candidates.** There is no customer data to move.

| Today | In Kleon |
|---|---|
| company.schood.online | Redirects to kleon.schood.online, keeping the rest of the address |
| English hiring and placement tests | The **English pack**, which can be added to any job |
| 25 workplace English tracks, role-plays, writing checks, daily coach | Optional English training for employees |
| Workspaces, people, departments, hiring pipeline, reports, billing, API, privacy tools | Become Kleon's base |
| "Company English" name, menus, consent and message texts | Rewritten in all three languages |

**Nothing is deleted until Kleon does the same job and is live.** The old address then redirects.

**Order of the move**
1. Allow the new address in the backend settings and in sign-in return addresses. Otherwise every request from it is refused.
2. Add the new site to the deploy list, domain setup and automatic checks.
3. Publish Kleon and check it.
4. Change the address used in test, invite and report links.
5. Last, turn company.schood.online into a redirect. It must stay online as a redirect, or old links die.

Sign-in carries over, because all schood.online sites share it.

An older unused feature also goes: the `corporate-assessment` function and its page on schood.online. It has 0 rows. Removing it frees one of the 100 function slots. Its empty tables stay for now, because account deletion refers to them.

---

## 3. Market

| Rival | What they do | Public price seen |
|---|---|---|
| **Jobster.hr** (Uzbek) | Chatbot screening for mass hiring; 70+ clients including KFC and Korzinka | About $65 per recruiter a month; about $400 a month per client on average (press) |
| **Verifix** (Uzbek) | HR suite with recruiting, learning, testing, shifts | Learning: 6,500 UZS on top of a 26,000 UZS plan, per employee a month. Recruiting: 650,000 UZS per recruiter a month. AI recruiter: 260,000 UZS a month extra, for up to 1,000 candidates |
| **Exode** (Uzbek) | AI onboarding and training from company documents, role-play, answers with sources, branch analytics | On request |
| **Rivojy.ai** (local market) | AI onboarding courses with voice and text answers | 2,900,000 UZS a month for 20 users |
| **TheyTest** (foreign) | Candidate tests, also in Uzbek | 300 tests for $300 a year |
| **TestGorilla** (foreign) | Large test library | From $215 a month, billed yearly |

**What this means**
- Do not claim "first" or "only". Tests and training in Uzbek already exist.
- Do not compete on the price of learning seats or bulk screening. Verifix's AI recruiter is very cheap per candidate, and Exode is already strong at AI training.
- Sell the **whole chain, ready-made job packs, and proof**.
- Work alongside hh.uz, OLX and Jobster: a Kleon link goes inside the advert or chat.

**Before Phase 3:** see demos of Jobster, Verifix and Exode, and talk to about 10 HR managers in logistics, retail, food service and banking.

---

## 4. How it works, step by step

### The company: plug and play
1. **Create a workspace.** Company name, industry, languages, logo and colour.
2. **Pick a job** from ready packs, or "my own job".
3. **Check the recipe.** Skills, lessons, test, interview guide and onboarding plan are already filled in. Switch parts on or off and set pass marks.
4. **Preview as an applicant**, on a phone-sized screen.
5. **Share:** link, QR poster, Telegram post, hh.uz or OLX advert text, or a button for the company's website.

**Target:** from sign-up to a live link in 15 minutes, without our help.

### The applicant: no account, any phone
1. Opens the link and sees an honest job preview: duties, shifts, conditions, and pay if the company gives it.
2. Gives a name and **phone number** (email is optional), chooses a language, reads how the data and scores are used, and agrees. They get a personal link to come back with.
3. **Learns:** one 10 to 15 minute unit about the job.
4. **Is tested:** 10 to 15 minutes on that unit and on realistic tasks. Progress saves by itself, and the personal link continues it on another phone.
5. Sees the next step, and can ask for an explanation, object, correct their data or withdraw.

**Nobody is shut out:** extra time, read-aloud text, and an in-person or paper route for people with a disability, weak reading or no phone.

### HR and the hiring manager
1. See applicants in order, each with a **skill profile**. The order follows a written rule that HR sets and applicants can read: must-have skills first, then the weighted skill score.
2. Invite the best to a 10 minute **supervised re-check**, then a structured interview with a scoring guide.
3. Decide. A named person chooses, and records a reason linked to the job.
4. Press **Make offer**. From there, four dated steps protect the company: offer accepted → safety briefing done → contract signed → day 1. Practical tasks stay locked until the contract date, because letting someone start work counts as a contract.

On day 1 the applicant becomes an employee record and their results carry over.

### The new hire
0. Gets a personal invitation and signs in, with Telegram or email.
1. **Before signing:** safety briefing and documents to read.
2. **Day 1 to 90:** a daily list of short lessons, documents to accept, practical tasks and people to meet.
3. Short repeat quizzes on days 2, 7, 21 and 60, so we know what stuck.
4. The supervisor signs off practical tasks. The person is marked **ready for work** only when every required item is done.

### Who can do what

| Role | Sees and does |
|---|---|
| Owner, HR | Everything in the workspace |
| Hiring manager | Applicants for their own vacancies: interview, recommend, decide if HR allows |
| Supervisor | Their own new hires: checklists and sign-offs |
| Director | Dashboards and reports only |
| New hire | Their own plan, results and feedback |

### The manager and the director
- The manager sees who is stuck and what to do today, and rates real work from a phone.
- The director sees time to hire, time to ready, 90-day retention and results by branch.

---

## 5. The parts in detail

### 5.1 Learn
- **Lesson blocks:** text, steps, picture, short video, document, checklist, "spot the mistake", and check questions. Units take 3 to 6 minutes.
- **From your own documents:** upload PDF, Word or text. AI drafts lessons and questions, **each with the source sentence beside it**. A person approves before anyone sees it.
- **Document acceptance:** who read which version, when, in what language, and their quiz result. The record cannot be edited.
- **Role-play** in Uzbek, Russian or English, scored on the task (calm the customer, refuse a data request), not on grammar.
- **Ask the handbook:** answers come only from company documents, with the page shown. If it isn't there, it says so.
- **Versions:** a changed lesson becomes a new version, and old results keep the old one.
- **Certificates** with an expiry date and reminders 60, 30 and 7 days before.
- **Weak connection:** light pages, and lessons, checklists and sign-offs that work offline and send later. Warehouses often have no signal.

### 5.2 Test
**Question types**

| At launch | Later |
|---|---|
| One answer, several answers, true or false, number, put in order, match, short answer | Find it in a picture, voice answer, small spreadsheet, simulations |
| **Situations** with better and worse choices | Adaptive difficulty |
| **Case:** one document or story with several questions | |
| **Written task** marked against a rubric: AI suggests, a person confirms | |

**How scoring works**
- Every question belongs to a skill, and each skill has a weight and a pass mark.
- Near the pass mark, the result is **"review"**, never "fail".
- Remote results are labelled **unverified** until the supervised re-check. Current AI can answer most online tests, so remote scores alone should not decide anything.
- Pass marks: a guided exercise with 6 to 10 supervisors. With fewer, the mark is labelled provisional.
- Tests are drawn at random from a bank, so two applicants rarely get the same one.
- Questions are frozen when the test starts, so later edits don't change a running test.

**The re-check is its own test**, shown beside the remote result. It never overwrites it.

**Company question bank:** editor, CSV and Excel import, AI drafts, optional second approval, and "this question isn't working" warnings.

### 5.3 Observe
"Observing" covers two separate things.

**A. On-the-job observation, the more valuable one**
- A supervisor opens the person on a phone and completes a 2 to 3 minute checklist.
- Safety and procedures use yes or no. Service and teamwork use 1 to 5, with a written example of each level.
- Aim for 8 to 12 observations over 90 days from at least two people. One person's opinion is never the verdict.
- Supervisors first rate three sample cases, so they all score the same way.
- The employee sees the feedback and can comment.

**B. Test integrity**
- Leaving the page, pasting, unusual speed and shared network show as notes for a person. They never reject anyone.
- The supervised re-check is the main protection.
- Optional webcam stills come later, only after legal advice.

### 5.4 Analyse
| Screen | Main questions it answers |
|---|---|
| **Today** | Who needs something from me now? |
| **Vacancy** | Where do applicants drop out? Which skills are weak? How long does hiring take? |
| **Person** | What can they do, how do we know, and what is next? |
| **Onboarding** | Who is on track, overdue or ready? What expires soon? |
| **Team and branch** | Which skills are missing, and where? |
| **Content quality** | Which questions or lessons don't work? |
| **Fairness** | Are some groups passing far less often? |
| **Director** | Time to hire, time to ready, 90-day retention, cost per ready hire |

**Honest numbers**
- No comparison statistics for groups under 10 people.
- No verdict on a question below 30 answers, "early signal" at 30 to 99, and normal statistics from 100.
- Fairness shows head counts first, and says "not enough data" when that is true. Only optional, separately stored answers are used for it.
- Record each client's **starting numbers** before launch (errors, 90-day retention, time to independent work). Results are called a comparison, not proof.

Reports export to Excel and PDF, and a monthly summary is sent to directors.

### 5.5 Suggest
Suggestions are rules first, so each can explain itself. AI only words them.

| It sees | It suggests |
|---|---|
| An applicant is strong except in one skill | Assign that lesson and retest, rather than lose them |
| An applicant is near the pass mark | Supervised re-check, with the questions to ask |
| Six of ten new starters missed step 3 | Rewrite or reassign lesson 4 |
| Good test scores, but poor observations | Check the test: it may be measuring the wrong thing |
| A question nearly everyone gets right or wrong | Review or replace it |
| A new hire is falling behind in week one | Manager check-in today, with three talking points |
| Many applicants leave at one step | Shorten or move that step |
| A certificate expires soon | Book the refresher |
| Probation decision is approaching | Remind about two weeks before it really ends (absences move the date), with the evidence collected |
| A rejected applicant suits another open vacancy | Invite them, if they agreed to that |

Each suggestion has **Do it**, **Not now** and **Why?** The system remembers what helped.

### 5.6 Paperwork and fairness
This part could be the strongest selling point, because Uzbek law puts the burden on the employer.

- **Job reason** stored for each requirement, especially language, age or location.
- **Decision record:** who decided, when, on what evidence.
- **Refusal letter** drafted from that record when the applicant asks. A 3-day timer starts then, and someone with hiring authority signs.
- **Objections** with a 10-day timer.
- **Consent** with version, time and purpose; withdrawal; corrections within 3 days; a deletion date set from the start.
- **Safety briefing** stage before the contract: groups of 12 at most, given by the company's safety staff, with an export that both people can sign.

---

## 6. Job packs

**A pack contains:** job description and honest preview; 5 to 8 skills with a job reason for each; lessons; 60 or more questions and tasks; interview guide; observation checklist; 90-day plan; documents checklist; and the numbers worth measuring.

**Pack status is always visible.** Schood packs go *Draft* → *Reviewed by practitioners* → *In use with data*. A company's own content goes *Draft* → *Approved by the company*, with the approver's name. Regulated topics also show which expert signed them. A draft is never used with real applicants.

**Order**

| # | Pack | First jobs | Typical tasks | Needs an expert for |
|---|---|---|---|---|
| 1 | **Warehouse and logistics** | Picker, packer, receiver | Match items to a pick list, find the wrong label, explain a stock difference | Forklifts, lifting, racking, fire |
| 2 | **Retail** | Cashier, sales assistant | Learn three products and advise, find price errors, handle a return | Food hygiene, receipts, consumer rights |
| 3 | **Contact centre and support** | Operator, support agent | Solve five tickets, calm a caller, spot phishing | Personal and card data |
| 4 | **Hospitality** | Front desk, waiter, room attendant | Overbooking, allergy order, room check | Food safety, chemicals |
| 5 | **Banking** | Teller, adviser, back office | Balance a till with one error, spot a document mismatch, know when to escalate | Anti-money-laundering, bank secrecy |
| 6 | **Drivers and delivery** | Courier, van driver | Re-plan stops, check a vehicle, failed delivery | Road safety, hours, cargo |
| 7 | **Manufacturing** | Assembler, quality checker | Order of assembly, read a gauge, when to stop the line | Machines, electricity, hazardous work |
| + | **Shared blocks** | Any job | Basic arithmetic, following instructions, phone and computer basics, data safety, customer care, English | |

**Why warehouse first** (I earlier suggested hotel front desk): the tasks are visual, need little reading and are easy to measure, safety training is required by law, and it proves Kleon isn't only for English.

**Why banking is fifth:** banks have the clearest legal need (a yearly anti-money-laundering training programme that includes knowledge checks), but they will also demand security reviews, backups and possibly hosting in Uzbekistan.

An online result never certifies someone to drive a forklift, run a machine or handle hazardous work. The employer's qualified person signs that off.

---

## 7. Rules the product never breaks

1. **No automatic rejection.** The system ranks and explains. A named person decides.
2. **No face, voice, emotion, "confidence" or stress scoring.** No lie or honesty scores. Language tests may score *what* was said, from the written transcript. Pronunciation is not scored in hiring.
3. **No personality pass or fail, no IQ gate, no "culture fit" score.**
4. **No AI-text detector used as proof of cheating.**
5. **No questions** about pregnancy, children, religion, health or criminal record in standard forms. No applicants under 18 at first.
6. **No unpaid real work.** Pre-hire learning is short, simulated and useless to the company as labour.
7. **No claim that a test "predicts success"** until a client's own data supports it.
8. **AI work is a draft** until a person approves it. This covers lessons, questions and marks used in hiring. Today's English test finalises AI marks by itself, so that must change.
9. **Everything AI does has a manual route**, so hiring continues if AI is off.
10. **Applicants are never charged.**

**Why, in short.** Research supports structured interviews, job knowledge and realistic work tasks most; years of experience and unstructured interviews are weak. Learn-then-test suits beginners, but we may only say it shows who can learn the job's material.

### Law, as read on 2026-12-19 `[LAWYER]`

| Point | Source | What we do |
|---|---|---|
| A person may refuse decisions made only by automated processing, and object | Personal data law, Art. 24 | Human decision, explanation, 10-day objection timer. Exceptions exist (written consent, contract, law), but we don't rely on them |
| AI alone may not support legally significant decisions | Informatization law, Art. 7-1 | Same |
| A refused applicant can demand signed written reasons within 3 days; the employer must prove the refusal was lawful | Labour Code, Arts. 119 and 120 | Decision record and refusal letter |
| No discrimination, including by language or place of residence, unless the job requires it | Labour Code, Art. 4 | Job reason per requirement; tests in Uzbek and Russian |
| New staff need an introductory safety briefing before the contract; electronic logs use OneID | Cabinet Resolution 819 (2025) | Pre-contract stage and export. We do not claim to be the official log |
| Only biometric, genetic and telecom-subscriber data must stay in Uzbekistan; Singapore is an approved country | Personal data law, Art. 27-1; Resolution 415 (2026) | No biometrics; confirm our hosting |
| US companies are approved only if they are in the EU-US Data Privacy Framework | Resolution 415 (2026) | No applicant answers go to an AI provider until that provider is confirmed. At first a person marks written tasks |
| A leak during transfer abroad must be reported within 24 hours, with details within 72 | Resolution 415 (2026) | A written incident procedure |
| People must be told when they enter a database, and within 3 days if data goes to a third party | Personal data law, Art. 23 | Notice in the consent screen, and a data agreement with each client |
| Probation is at most 3 months for ordinary staff; some groups are exempt | Labour Code, Arts. 129 to 132 | Reminder before the real end date, and an eligibility check |

---

## 8. How it is built

### 8.1 Main choices

| Choice | Reason |
|---|---|
| Turn `apps/company` into `apps/kleon`, not a second copy | There are no customers, so one app is simpler. It gets its own name, menus and address, and keeps the tested screens |
| Keep the existing `company` function as the backend, with new modules in `supabase/functions/company/kleon/` | Accounts, candidates, billing, deletion and API already live there, and "company" is a fine internal name for a customer. We are also at the free plan's limit of 100 functions. After moving to Pro (1,000), splitting it is possible but not necessary |
| English becomes one **engine** behind a switch | English levels are wired into tests, reports and the database. A second, general engine beside it is safer than rewriting |
| Question format and scoring from `packages/assessment-core` | Already has 15 question types, random test building, CSV import and statistics. Schood Admission reuses it the same way. Situations with better and worse answers, cases, skill pass marks and the review zone must be added |
| Do not send applicants through Assessment Cloud or Exam | Those require an account, and applicants would leave |
| Packs are data, never code | New industries without a release, and no growth of the function |
| Files in Cloudflare R2, not the database | Free downloads, and the database has little space. Turning R2 on needs your approval |

**First technical rule:** a general test must never produce an English level or an English certificate. Today's code gives both to every finished test, and updates the employee's level after placement and progress tests. So the guard and its test come first.

### 8.2 Reuse, change, build

| Reuse | Change | Build |
|---|---|---|
| Workspaces, roles, departments | Skills: any skill, not six English ones | Job packs and the setup wizard |
| Autosave, time limits, section locks | Vacancy becomes its own object with ordered steps | Learning for applicants without an account |
| Hiring stages, notes, share links | Applicant links: phone number instead of required email, a personal return link for everyone, and no block after five people on one Wi-Fi | Company question bank and editor |
| | Ranking by skill and pass mark | Situations, cases, pass marks, review zone |
| Live sessions and attendance | Lessons: general blocks, any language | One-click hire to employee |
| Invoices, API keys, webhooks, exports | Learning path: documents, tasks, sign-offs, "day 7" dates | Document acceptance |
| Audit log | Seat that doesn't unlock all of Schood English | On-the-job observation |
| | Export and deletion: add applicants and every new table | Branches, and the roles in section 4 |
| Spaced-review calculation | Certificates: expiry and renewal | Decision record, refusal letter, objections |
| Risk rules pattern | AI marking: rubric-based, in three languages | Skill dashboards, fairness, suggestions |
| Company logo and colour settings | Show them on applicant pages (they aren't shown today) | File library with limits |

### 8.3 Data

All new tables are private to the server and belong to one workspace. The database itself refuses links between two companies' records, rather than trusting each query.

| Area | New tables (`company_…`) |
|---|---|
| Packs and skills | `packs`, `pack_versions`, `positions`, `competencies` |
| Questions | `items`, `item_versions`, `item_keys` (answers kept apart and never sent to a browser) |
| Lessons and files | `units`, `unit_versions`, `files`, `documents`, `document_acceptances` |
| Structure | `branches`, `vacancy_managers` |
| Hiring | `vacancies`, `vacancy_steps`, `candidate_sessions`, `candidate_progress`, `consents`, `decisions`, `objections` |
| Onboarding | `plans`, `plan_items`, `signoffs` |
| Observation | `observation_forms`, `observations`, `observer_calibrations` |
| Insight | `outcomes`, `suggestions`, `ai_spend` |

**Existing tables also change**
- `company_candidates`: belongs to a **vacancy** instead of a single test, is unique per vacancy and phone, and can have many attempts. It gains a link to the employee record.
- `company_assessments`: gains `engine` (default `english`), `vacancy_id` and `config`.
- `company_attempts`: gains the candidate, the step, whether it was supervised, skill scores, and a frozen private copy of questions and keys.

The tables are empty in production, so these changes are low risk now. They still go out in backward-compatible steps.

**How long data is kept** (starting values, `[LAWYER]`)

| Data | Kept | Then |
|---|---|---|
| Rejected applicant | 6 months by default; the company can shorten it | Name and contacts erased, link to any employee record cut, anonymous scores kept |
| Applicant who withdraws | Erased on request | Minimal proof of the request |
| Decision, refusal and objection records | As long as a dispute is possible | Deleted |
| Employee learning and observations | While employed, plus a set period | Deleted or anonymous |
| Document acceptances and sign-offs | Kept as the employer's record, even if the person closes their Schood account | Deleted at the end of the period |
| Safety briefing | 5 or 10 years: the rules mention both, in different chapters | Separate store |

Deletion logic exists in two places today, and both must cover the new tables. Applicants also get their own data export, which doesn't exist now.

### 8.4 AI
- Used for: drafting lessons and questions, suggesting marks on written tasks, role-play, interview questions, and wording.
- Never used for: the decision, pass marks or rejecting.
- **Before the first employer:** a monthly money limit per company and a daily limit for everyone. If the counter fails, AI stops. Today the limit counts calls rather than money, and still allows AI when the counter fails.
- A timeout, and a fixed backup model with a known price. Today there is neither.
- Applicant names and contacts are removed before anything goes to an AI provider. **AI stays off for applicant answers** until a provider is confirmed under Resolution 415. Drafting lessons from company documents can start earlier, if the company agrees. `[LAWYER]`

### 8.5 Keeping production safe
- No new frequent scheduled jobs. Reminders join the existing company jobs or are worked out when a page opens.
- Heavy work (reading PDF and Word) happens in the browser.
- Lists load in pages, and dashboards use saved daily totals.
- Each company has limits for files, applicants and AI.
- Schood staff access to a client's workspace is time-limited, has a reason and is logged. Today staff can open any workspace, and reading isn't logged.
- Two-step sign-in for HR and owners before any bank talks.
- Database changes are additive, rehearsed on a copy, and released separately from screens.

### 8.6 Connections
- **Phase 1:** link, QR, website button, CSV and Excel, and ready-written messages HR can copy into Telegram or SMS.
- **Phase 3:** Telegram messages for applicants and new hires, once you switch them on. A proper email sender is also needed.
- **Phase 5:** API to create vacancies and candidates, hh.uz, 1C, Verifix and Bitrix24, company sign-in. Build each one when a client asks.

---

## 9. Build order

Each phase ends with something a company can use.

### Phase 0. Groundwork (runs alongside the others)
You: name check, lawyer, first employer, hosting. Me: demo script and interview questions.

### Phase 1. One complete loop
One job, warehouse picker, from link to ready for work. It is built in two parts, because it is the largest phase.

**1A. Filter**
- Kleon app and name, texts in three languages, landing page, setup wizard
- English guard; general skills and scoring; situations and cases; pass marks and review zone
- Vacancy with steps; phone-based applicant links; learning and test without an account
- Consent, withdrawal, corrections, deletion dates, applicant export
- Supervised re-check, structured interview with scoring guide
- Ordered list, skill profile, decision with reason, refusal letter, objections
- Hiring manager role, copy-ready messages
- Vacancy and Today screens

**1B. Onboard**
- Offer, safety briefing, contract date, day 1
- Invitation and sign-in for new hires; supervisor role; branches
- 90-day plan, document acceptance (text documents at first), practical sign-off
- Simple supervisor checklist
- Onboarding screen and the first five suggestions
- AI money limits that fail closed, timeout, fixed backup model
- English pack inside Kleon; company.schood.online redirects at the end

**Done when:** a person who has never seen it opens a vacancy in 15 minutes; 30 people apply over one Wi-Fi network with phone numbers only; one continues on a second phone; HR re-checks, interviews, decides and hires; the supervisor signs off; and the dashboard shows "ready".

### Phase 2. Your company, your content
- Lesson and question editors, Excel and CSV import, file library
- PDF or Word to draft lessons and questions, with sources
- Pass-mark exercise, second approval, certificates with expiry

**Done when:** a company builds its own job from its own handbook, without our help.

### Phase 3. Observe, analyse, suggest
- Full observation with calibration, several observers and employee comments
- Person, Team, Content quality, Fairness and Director screens
- All suggestions, outcome numbers, monthly report
- Repeat quizzes, role-play in three languages, Telegram reminders, offline lessons, checklists and sign-offs

**Start only when** at least one employer is using Phase 1 or 2 with real people.

### Phase 4. More industries
Packs 2 to 7, in order of real demand. Each is reviewed by 6 to 10 people who do or supervise the job, tried by one employer, and signed by an expert where regulated.

### Phase 5. Larger companies
Integrations, ask the handbook, optional webcam stills, several legal entities, company sign-in, security pack for banks.

**Timing.** Company English version 2 was live about two days after version 1, so for me the code in Phases 1 to 3 is likely days of work each, not months `[ASSUMPTION]`. The calendar depends on people: the lawyer, expert reviews, and a first employer who must use it for 90 days before we can speak about 90-day results.

---

## 9a. What is built (2026-12-22)

| Part | State |
|---|---|
| **Site** | Eleven pages in English, Russian and Uzbek, for companies and for applicants |
| **Learn** | Lessons in pages: text, steps, pictures, sound, files, cards, right and wrong, check questions, written tasks. Films play in the page from YouTube, Google Drive, Vimeo, Rutube, Loom or a direct address; YouTube and direct films can stop for a question and can be required viewing. Every lesson reports time, first answers and what people wrote |
| **Courses** | Lessons and quizzes in sections, as one way through. The learner gets a course page (what they will learn, contents, how far they are), a player with the whole course beside the lesson, private notes, transcripts and files, quizzes marked at once with an explanation for every question, and as many tries as they like. At the end: a certificate with a number anyone can check, a page that prints on one sheet, and an expiry date if the company wants one. A course can be a hiring step, a part of the first days, or given to someone with a date. The company builds it from its library, walks through it as a learner, and sees who is learning, who is late, whose certificate ran out and where people stop |
| **Test** | Ten question types, with pictures and films; tests drawn by skill; a room with a clock, a map, marks to come back to and a last look; written answers marked by a person; the company tries its own test; results by question; questions pasted from Excel; English as an adaptive step |
| **The applicant's room** | One private address with an overview, steps and lessons, interviews, the offer, first days, messages and own details. No account |
| **Application form** | Each company chooses what to ask and when: at the start, later in the room, or for the contract. Ready fields and its own questions. No photo, gender, marital status or passport number. Erased with the applicant |
| **Media** | Every film, picture and file in one list. Moving one to our own hosting later is one changed link, everywhere at once |
| **Interviews** | Templates with competencies, interviewer assignment, free times, invitations, reminders, rescheduling by the applicant, independent scorecards, calendar files and a private calendar address |
| **Messages** | One timeline per applicant, texts the company can change, a page for the applicant that says what happens next |
| **Offers** | Templates, approval in order, revisions, expiry, answer by the applicant. Accepted and signed are separate states |
| **Hiring operations** | Vacancy owner, recruiter and manager, targets, deadlines, time limits per stage, vacancy approval, budget, costs, cost per hire, sources |
| **First days** | Day-by-day plan with the company's own days and hours, documents, quizzes, confirmed practice, observations the employee can answer |
| **Team** | Everyone who works there, hired through Kleon or added one by one or from Excel. A job says which skills it needs, how well, and which course teaches each. The skills map puts people against their job: ready, close, gap or not looked at, with the source of every number. From a gap it is one tap to a course, a short check or a rating at work |
| **My skills** | The employee's page shows what the job needs, every result, and every rating with the name and words of the person who gave it |
| **Short checks** | Up to three skills that most need a look, or the ones chosen, with questions the person has not seen while others are left. Marked at once |
| **Leaving** | Marked by HR: checks and plans stop, certificates stay on the page until the data is erased after the workspace's period, or at once if HR says so |
| **Analytics and suggestions** | Funnel, time per stage, sources, workload, reasons; suggestions with their cause |
| **Packs** | Warehouse picker, bank teller, shop assistant, each with a course: drafts until an expert approves them |

**Waiting for something outside the code**

| Not working yet | Needs |
|---|---|
| Sending by itself | Kleon's own Telegram bot, an email provider, an SMS provider. Until then a person sends each message with one tap |
| Two-way calendar | Google or Microsoft credentials. Until then: calendar files, links and a private address to subscribe to |
| Signing contracts online | A provider valid in Uzbekistan. Until then Kleon records a contract signed on paper or elsewhere |
| Uploading files | Paid storage. Until then: links |

**In the wider plan, not built yet**

Reminders before a certificate runs out; repeat checks that come by themselves weeks after a course; results after 30, 60 and 90 days beside the hiring scores; adding many applicants from a spreadsheet; a QR poster; offering a refused applicant another vacancy; lessons and questions drafted from PDF or Word (pasted text works); role-play; questions to the handbook; work without a connection; practice ratings for supervisors; the fairness screen; results after 90 days; two-step sign-in; links to hh.uz, 1C and similar systems.

---

## 9b. After the hire: the next rounds

1. **The whole team** (built, see above).
2. **Proof that it lasts** (built).
   - A course can come back: 30, 60, 90 or 180 days after it is finished, the person gets a check about up to three of the skills its quizzes ask about. It is off until the company turns it on for a course. Somebody who still has another check open is asked a week later.
   - HR sees on the start page how many certificates run out within 30 days. The old certificate counts until the new one is earned.
   - After 30, 60 and 90 days the lead says how the work goes: one of four plain answers and two sentences. The two lower answers need a next step. The person reads every word. A review missed for a month is not asked for any more.
   - Numbers show the quiz after a course beside the later check for the same people (from three people), and hiring test results beside the reviews. Both are counts. Kleon says next to them that a few people prove nothing.
   - Code: `kleon/reviews.ts`, `recheckDue` and `reviewsWaiting` in `kleon/staff.ts`, migration `20261225090000_company_kleon_proof.sql`.
3. **Deeper hiring** (built).
   - Two to four applicants side by side: tests, interview ratings, advice and what they told. The order is the order they were chosen in. No sum, no ranking, nothing marked as best; the decision and its reasons stay on each person's own page.
   - A list pasted from Excel: up to 200 people at once, as "applied somewhere else" or "we are inviting them". Everyone gets a private page and agrees there first. A number that already applied is left out.
   - A poster for an open vacancy: one A4 page in any language of the vacancy, with the address of the job set large. No QR code yet: the project keeps QR libraries out of the apps (`scripts/verify-assessment-boundaries.mjs`), and only the owner can decide to change that.
   - An applicant may ask the company to keep their details for its next jobs, for a year. It is their choice on their own page and is taken back there too; then the company's usual day counts again. Only people who asked can be invited, and they agree anew for each job.
   - Code: `kleon/pool.ts`, `Compare.tsx`, `Poster.tsx`, `AddList` in `People.tsx`, migration `20261226090000_company_kleon_hiring.sql`.
4. **The company's own knowledge** (built).
   - A PDF, Word (.docx) or text file is read in the browser; the file itself is never sent. Its text becomes handbook pages or a lesson in the company's own words, every heading a page. With AI it becomes a short lesson or a practice conversation instead. All of it is a draft until a named person approves it.
   - The handbook stands on the page of everyone who works there, and of nobody else. They ask in their own words, in any of the three languages, and get the company's own passage with the page it stands on. No AI: Kleon looks for the words. When it is not sure, it says so. When it finds nothing, the question goes to a person with one press, and the answer can go into the handbook with one tick.
   - Questions typed into the handbook are not kept, and the company cannot see who asked what.
   - A practice conversation: somebody speaks, the learner picks a reply and hears the answer, also to a weak one. It counts as done when the best reply was found every time. Four of them are ready to add: a late order, a return without a receipt, someone shouting, a colleague who comes late.
   - AI sees only the text the company pastes for a draft: never applicants, employees or the handbook's questions.
   - Code: `kleon/handbook.ts`, `draftLesson` in `kleon/library.ts`, `work/gather.ts`, `work/Bring.tsx`, `person/Handbook.tsx`, `Talk` in `learn.tsx`, `packs/talks.ts`, migration `20261227090000_company_kleon_handbook.sql`.

Rules of the skills map: a level is the newest result and never an average nobody can explain; a rating needs a name, and the lowest one needs a reason; the employee sees all of it; nothing is decided from it automatically.

---

### Templates

A company starts from something finished and changes it, not from an empty page.

- **Eight whole jobs:** warehouse, bank branch, shop, café, hotel, courier, call centre, factory. Each has a vacancy, lessons, questions, tests, a course, an interview guide, an offer letter, the hiring steps and the first days, in three languages. They are written in `apps/kleon/src/packs/`; `plain.ts` refuses a line with a language missing.
- **Eight handbook pages** with places for the company's own answers (hours, names, phones, days). The answers are asked once and go into all three languages. A page with an empty place, `[? …]`, cannot be approved, by one person or in bulk.
- **Four conversations** to practise.

Everything arrives as a draft. A template is a start and not a company's safety rules: the page says so, and a person approves each part before anyone sees it.

## 10. Selling it

Kleon is a product in Schood's own catalogue: schood.online/pricing, /plans, /kleon and the front page show it, the same checkout sells it, and paying leads back to the workspace.

| Plan | Vacancies open at once | 30 days, UZS | A year, UZS |
|---|---|---|---|
| **Start** | 2 | 490,000 | 4,900,000 |
| **Team** | 10 | 990,000 | 9,900,000 |
| **Network** | Any number | 2,500,000 | 25,000,000 |

The amounts repeat the steps Schood already charges education centres. A year costs ten months. Every plan has every feature.

**The rule.** Setting up a workspace, lessons, tests and packs needs no plan. Opening a vacancy does.
- When a plan ends, nobody new can apply. People already in the process, and new employees in their first days, go on. Nothing is deleted.
- A plan belongs to the owner or HR admin who bought it and counts across every workspace they run.
- The checkout only moves one end date, so Kleon reads the payments: each plan counts for the days it was bought for, the largest first. A month of Network on top of a year of Start gives one month of Network.
- A workspace Schood activates by contract needs no plan.
- After moving to a smaller plan, only the vacancies opened first take new people, up to the plan's number.
- Adding a person by hand follows the same rule as applying.
- A refund ends the plan. Mark the payment as refunded, or remove access in the admin panel.
- A free trial, a seat or a voucher does not open vacancies, so Kleon is left out of the seat and voucher lists.
- Access given by hand in the admin panel has no limit on vacancies.
- A paused workspace, or one whose contract has ended, is told to write to Schood. It is not offered a plan.
- Making all six plans inactive in the admin panel takes Kleon off sale and lifts the rule. Prices can be changed there too; the site and the workspace follow. The search texts and the pages' first paint come from `packages/company-core/src/kleon-plans.ts`, so change that file as well.

Code: `supabase/functions/company/kleon/plan.ts`, migration `20261221110000_company_kleon_plans.sql`.

Prices others publish, for reference: about $1 per test (TheyTest), about $400 per client a month (Jobster), 2.9 million UZS for 20 users (Rivojy).

Staff can set how many applicants one workspace may receive. It is off unless someone sets it.

---

## 10a. Being found

- Every public page is written as plain HTML when the site is built, in three languages with an address each: `/how`, `/ru/how`, `/uz/how`. Old `?lang=` links still work.
- Each page has its own title, description, share picture, canonical address, language links and facts for search engines. All of it is in `apps/kleon/src/site/head.ts`.
- Open vacancies carry job-search facts (JobPosting) when their place and opening day are known.
- Workspaces, applicants' pages, invitations and certificates stay out of search.
- Unknown addresses answer 404.

---

## 11. What I need from you

| # | Decision | My recommendation | Needed before |
|---|---|---|---|
| 1 | **Name** | Order a trademark search for "Kleon" (classes 9, 35, 41, 42; Latin and Cyrillic) | Adverts |
| 2 | **Hosting** | Supabase Pro, from $25 a month, for backups and space | First real applicant |
| 3 | **File storage** | Turn on Cloudflare R2 with a limit | Phase 2 |
| 4 | **First employer** | One warehouse, shop chain or delivery company | Phase 3 |
| 5 | **Lawyer** | Answer the questions below | First real applicant |
| 6 | **Pack reviewer** | Two or three warehouse supervisors | Using pack 1 for real |
| 7 | **Messages** | Switch on Telegram; choose an email provider | Phase 3 |

**Questions for the lawyer**
1. May we host ordinary applicant data in Singapore without extra notice?
2. Does the database need registration if we hold no biometrics?
3. Who is owner and who is operator: the employer or Schood?
4. How do online tests fit the hiring methods in Labour Code Art. 123?
5. Is refusing an applicant a "legally significant decision" under the AI rule?
6. Is a tick box valid consent?
7. Do photos, video or voice count as biometric?
8. How long may we keep a rejected applicant's data?
9. Can the safety briefing be given online before the contract, what makes the log valid, and is it kept 5 or 10 years?
10. Is in-app document acceptance a valid signature?
11. Which AI providers may receive applicants' answers?
12. Which extra rules apply when the client is a bank?
13. What must our agreement with each client say about data, and who reports a leak?

---

## 12. Risks

| Risk | What we do |
|---|---|
| Built, but nobody buys | First employer before Phase 3; sell the first pack before making seven |
| Name dispute | Trademark check early; the name stays in one settings file so it can change cheaply |
| Wrong safety or banking content | Expert signature, visible status, source shown, versions |
| Unfair or useless test | Pass-mark exercise, review zone, fairness screen, question checks |
| Cheating with AI | Supervised re-check; remote scores shown as unverified |
| A client's data is seen by the wrong person | Database-level separation, logged staff access, two-step sign-in |
| Data loss or outage | Pro backups first, limits per company, no heavy jobs |
| AI bill grows | Money limits that stop AI when reached |
| Observation feels like spying | Employee sees every rating; several observers; speed is never shown without quality |
| Too much to build at once | Phases that each stand alone, and a stop point before Phase 3 |

---

## 13. How we know it is ready

**Tests before every release**
- Scoring gives the same result on server and in tests; answers never reach a browser.
- One company can never see another's people, questions or files.
- The whole loop runs automatically in Uzbek, Russian and English on a phone-sized screen.
- Export and deletion cover every new table, including after someone closes their account.
- A general test gives no English level and no English certificate.
- Keyboard and screen-reader checks; a slow-connection check.
- AI off: the whole loop still works.

**Numbers to watch with the first employer**

| Number | First target `[ASSUMPTION]` |
|---|---|
| Time from sign-up to live link | 15 minutes or less |
| Applicants who start and finish | Measure first, then improve |
| Decisions with a written reason | 100% |
| New hires ready on the planned day | Measure first |
| 90-day retention against the company's own past | Compare, don't promise |
| Suggestions accepted | Measure first |

---

## 14. Sources

**Our code:** [45 Company English](45_COMPANY_ENGLISH.md), [46 Version 2](46_COMPANY_ENGLISH_V2_PLAN.md), [30 Assessment Cloud](30_ASSESSMENT_CLOUD_COMMERCIAL.md), `supabase/functions/company`, `packages/assessment-core`.

**Law:** Personal data law [lex.uz/docs/4396428](https://lex.uz/docs/4396428) · Labour Code [lex.uz/ru/docs/6257291](https://lex.uz/ru/docs/6257291) · Informatization law [lex.uz/ru/docs/82956](https://lex.uz/ru/docs/82956) · Safety briefing, Resolution 819 [lex.uz/ru/docs/7942768](https://lex.uz/ru/docs/7942768) · Approved countries, Resolution 415 [lex.uz/ru/docs/8369688](https://lex.uz/ru/docs/8369688) · Bank anti-money-laundering rules [lex.uz/ru/docs/3212192](https://lex.uz/ru/docs/3212192)

**Market:** [jobster.hr](https://jobster.hr) · [Jobster in the press](https://digitalbusiness.kz/en/2026-10-30/uzbekistanets-pridumal-kak-uskorit-podbor-personala-i-poluchil-560-tisyach/) · [verifix.uz/pricing](https://verifix.uz/pricing) · [corp.exode.biz](https://corp.exode.biz/en) · [rivojy.ai](https://rivojy.ai) · [theytest.com/pricing](https://theytest.com/pricing) · [testgorilla.com/pricing](https://www.testgorilla.com/pricing/) · [kleon.uz](https://kleon.uz)

**Research:** [what predicts job performance, Sackett et al.](https://www.cambridge.org/core/product/A20984B138319E3D432E643978BF026D/core-reader) · [AI and unsupervised tests](https://news.vt.edu/articles/2025/05/science-unproctored-testing-hickman.html) · [safety training methods](https://pmc.ncbi.nlm.nih.gov/articles/PMC1470479) · [learning techniques](https://www.aft.org/ae/fall2013/dunlosky) · [fairness guidance, US](https://www.eeoc.gov/laws/guidance/questions-and-answers-clarify-and-provide-common-interpretation-uniform-guidelines)
