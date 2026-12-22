// What the `company` function's Kleon routes answer. Content shapes come from the server's
// own model, so both sides always agree on them.
import type { About, ApplicationForm, Check, Competency, CourseSection, FieldId, FormPhase, FormQuestion, HiringStep, Locale, OnboardingItem, Option, Profile, QuestionItem, QuestionType, Stage, Stop, TestSkill, Turn, Words } from '../../../supabase/functions/company/kleon/model.ts';
import type { Frozen, TestResult } from '../../../supabase/functions/company/kleon/score.ts';
import type { Block } from '../../../supabase/functions/company/kleon/model.ts';
import type { EvidenceKind, Level, SkillState } from '../../../supabase/functions/company/kleon/levels.ts';
import type { Learnt, LearntReport } from '../../../supabase/functions/company/kleon/learn.ts';
export type { ApplicationForm, Check, EvidenceKind, Level, SkillState, CourseSection, FieldId, FormPhase, FormQuestion, Learnt, LearntReport, Profile, Stop, Turn };
export type { About, Block, Competency, Frozen, HiringStep, Locale, OnboardingItem, Option, QuestionItem, QuestionType, Stage, TestResult, TestSkill, Words };

export type Channel = 'telegram' | 'sms' | 'email';
export interface Brand { name: string; color: string | null; logo: string | null }
export interface Front { slug: string; title: string; branch: string | null; about: About; languages: Locale[]; currency: string; opened_at?: string | null }
export interface PublicVacancy { company: Brand | null; company_id: string; vacancy: Front; open: boolean; form: ApplicationForm; steps: { kind: HiringStep['kind']; title: Words; minutes: number | null }[]; notice: Notice }
export interface Notice { version: string; retention_months: number; contact: string | null }

export interface PageQuestion { id: string; type: QuestionType; item: QuestionItem; points: number; skill?: string }
export interface AttemptView {
  id: string; status: 'started' | 'marking' | 'marked'; supervised: boolean; started_at: string; deadline_at: string;
  questions?: PageQuestion[]; responses?: Record<string, unknown>; part?: { skill: string | null; at: number; of: number; page: number } | null; last?: boolean;
}
export interface PlanItem {
  id: string; plan_id: string; position: number; kind: OnboardingItem['kind']; title: Words; details: { text?: Words; url?: string; course?: string; blocks?: Block[]; questions?: PageQuestion[] };
  day: number; due_on: string; start_time: string | null; minutes: number | null; required: boolean; signoff: boolean; done_at: string | null; signed_name: string | null; evidence: { percent?: number; tries?: number; learnt?: Learnt; report?: LearntReport };
}
export interface Observation { id: string; observer_name: string | null; checks: { text: string; type: 'yes_no' | 'scale'; value: boolean | number }[]; went_well: string | null; next_step: string | null; reply: string | null; replied_at: string | null; created_at: string }
export interface Plan { id: string; candidate_id: string; person_name: string | null; programme_name: string; supervisor_id: string | null; starts_on: string; duration_days: number; work_days: number[]; status: 'active' | 'ready' | 'stopped'; ready_at: string | null }
export interface Request { id: string; kind: 'reasons' | 'objection' | 'correction' | 'question'; body: string | null; due_at: string; answer: string | null; answered_at: string | null; created_at: string }
export interface Terms { bonus?: string; schedule?: string; place?: string; benefits?: string; probation_months?: number }
export interface Offer {
  id: string; revision: number; position: string; salary: number; currency: string; pay_period: 'hour' | 'shift' | 'month' | 'year'; terms: Terms; start_date: string; body: string;
  status: 'draft' | 'approval' | 'approved' | 'sent' | 'accepted' | 'declined' | 'expired' | 'withdrawn'; valid_days: number; expires_at: string | null; answer_note: string | null;
  contract_status: 'none' | 'preparing' | 'briefing' | 'sent' | 'signed' | 'cancelled'; briefing_on: string | null; briefing_by: string | null; contract_number: string | null; contract_signed_on: string | null;
  signing_provider: string | null; signing_reference: string | null; approvals?: Approval[];
}
export interface Approval { id: string; round: number; position: number; approver_id: string; status: 'waiting' | 'approved' | 'rejected' | 'skipped'; note: string | null; decided_at: string | null }
export interface HistoryEvent { id: number | string; kind: string; actor_name?: string | null; data: Record<string, unknown>; shown?: boolean; created_at: string }

export interface CourseEntry { id: string; kind: 'lesson' | 'quiz'; title: Words; minutes: number; questions: number | null; done: boolean; started: boolean; percent: number | null }
export interface CourseView {
  id: string; title: Words; summary: Words; outcomes: Words[]; certificate: boolean; valid_months: number | null; minutes: number; total: number; done: number; sections: { id: string; title: Words; items: CourseEntry[] }[];
  next: string | null; started: boolean; due_on: string | null; finished_at: string | null; code: string | null; expires_on: string | null; notes: Record<string, string>;
}
export interface CourseShort { id: string; title: Words; summary: Words; minutes: number; total: number; done: number; started: boolean; due_on: string | null; finished_at: string | null; code: string | null; expires_on: string | null }
export interface QuizMark { passed: boolean; percent: number; review: { id: string; right: boolean; explain: Words | null }[] }
export interface Paper { code: string; company: Brand; name: string; title: Words; minutes: number; issued_on: string; expires_on: string | null; expired: boolean }

export interface SkillRow { skill: string; target: number | null; state: SkillState | null; course_id: string | null; level: Level | null }
export interface OwnSkills { job: string | null; skills: SkillRow[]; ratings: { skill: string; percent: number; note: string | null; by_name: string | null; at: string }[]; checks: { id: string; minutes: number; due_on: string | null; skills: string[] }[]; reviews?: Review[] }
/** What the lead says after 30, 60 and 90 days. The person reads the same words. */
export interface Review { day: number; rating: number; went_well: string | null; next_step: string | null; by_name: string | null; at: string }

/** The team: everyone hired, through Kleon or added by the company. */
export interface Job { id: string; title: string; skills: { skill: string; target: number; course_id: string | null }[] }
export interface StaffRow {
  id: string; name: string | null; phone: string | null; added: boolean; job_id: string | null; place: string; department_id: string | null; lead_id: string | null; lead: string | null; started_on: string | null; left_on: string | null; opened: boolean; first_days: boolean;
  levels: Record<string, Level>; check: { due_on: string | null } | null; learning: string[]; late: number; papers: number; ran_out: number; review?: number | null;
}
export interface StaffPage { people: StaffRow[]; jobs: Job[]; drafts: { vacancy_id: string; title: string; skills: Job['skills'] }[]; courses: { id: string; title: Words; skills: string[] }[]; bank: Record<string, number>; may: { edit: boolean; teach: boolean } }
export interface StaffFile {
  person: { id: string; name: string | null; phone: string | null; email: string | null; locale: Locale; channel: Channel; job_id: string | null; department_id: string | null; lead_id: string | null; started_on: string | null; left_on: string | null; erase_after: string | null; opened: boolean };
  reviews?: Review[]; review_due?: number | null;
  added: boolean; place: string; link: string; plan: { id: string; status: string; starts_on: string } | null; job: { id: string; title: string } | null; skills: SkillRow[]; requests: Request[]; courses: CourseShort[];
  history: { id: string; skill: string; kind: EvidenceKind; percent: number; note: string | null; by_name: string | null; at: string }[];
  checks: { id: string; skills: string[]; minutes: number; due_on: string | null; asked_name: string | null; done_at: string | null; created_at: string; started: boolean; percent: number | null }[]; may: { edit: boolean; rate: boolean; teach: boolean; book?: boolean };
}

export interface PersonPage {
  added: boolean; left_on: string | null; own: OwnSkills; handbook?: number; pool?: { until: string | null; months: number };
  company: Brand | null; vacancy: Front; person: { name: string; phone: string; email: string | null; locale: Locale; channel: Channel }; consented: boolean; notice: Notice;
  stage: Stage; stage_at: string; applied_at: string;
  steps: { id: string; kind: HiringStep['kind']; title: Words; minutes: number | null; state: 'done' | 'open' | 'later'; recheck: boolean; page: number | null; course?: string | null }[]; courses: CourseShort[];
  form: ApplicationForm; profile: Profile; missing: string[]; messages: { id: string; kind: string; subject: string | null; body: string; at: string; read: boolean }[];
  results: { step: string; supervised: boolean; percent: number; level: string | null; skills: { skill: string; percent: number }[] }[];
  interviews: { id: string; title: string; mode: 'onsite' | 'video' | 'phone'; place: string | null; starts_at: string; ends_at: string; status: string; confirmed: boolean; asked: { note: string } | null; can_move: boolean }[];
  offer: Offer | null; decision: { reasons: string; decided_name: string | null; created_at: string } | null; requests: Request[]; events: HistoryEvent[];
  plan: (Plan & { items: PlanItem[]; observations: Observation[] }) | null;
}

export interface Progress { hired: number; active: number; total: number; spent: number }
export interface Vacancy {
  id: string; slug: string; title: string; department_id: string | null; branch: string | null; status: 'draft' | 'approval' | 'open' | 'paused' | 'filled' | 'closed'; about: About; languages: Locale[]; steps: HiringStep[];
  onboarding_programme_id: string | null; owner_id: string | null; recruiter_id: string | null; manager_id: string | null; headcount: number; target_date: string | null; budget: number | null; currency: string; opened_at: string | null; created_at: string; form: ApplicationForm;
}
export interface VacancyRow extends Omit<Vacancy, 'about' | 'steps'> { step_count: number; progress: Progress }
export interface Cost { id: string; category: string; source: string | null; amount: number; spent_on: string; note: string | null }
export interface Problem { code: string; what?: string; name?: Words; need?: number; have?: number }
export interface VacancyPage { vacancy: Vacancy; problems: Problem[]; approvals: Approval[]; costs: Cost[]; progress: Progress; may: { edit: boolean; approve_first: boolean } }

export interface PersonRow {
  id: string; vacancy_id: string; vacancy: string; name: string | null; phone: string | null; email: string | null; locale: Locale; channel: Channel; source: string; stage: Stage; stage_at: string; created_at: string; recruiter_id: string | null;
  needs_support: boolean; overdue_hours: number; marking: boolean; score: number | null; band: 'pass' | 'look' | 'below' | null; erased_at: string | null; erase_after: string | null; pool_until?: string | null; extra_time_percent: number; support?: string | null; consent?: { at?: string }; profile?: Profile | null;
}
export interface Card { id: string; interview_id: string; member_id: string; name: string; lead: boolean; ratings: Record<string, { score?: number; note?: string }>; recommendation: 'strong_yes' | 'yes' | 'no' | 'strong_no' | null; summary: string | null; submitted_at: string | null }
export interface Interview {
  id: string; candidate_id: string; step_id: string | null; title: string; mode: 'onsite' | 'video' | 'phone'; place: string | null; starts_at: string; ends_at: string; status: 'scheduled' | 'done' | 'cancelled' | 'no_show';
  confirmed_at: string | null; change_request: { note: string } | null; moves: number; competencies: Competency[]; people: { id: string; name: string; lead: boolean; submitted: boolean }[];
  summary: { submitted: number; of: number; mean: number | null; competencies: { id: string; mean: number | null; spread: number }[]; disagree: boolean }; cards: Card[]; hidden: boolean; mine: boolean; feedback_due_hours: number | null;
  /** Missing only inside an applicant's own file. */
  candidate?: { id: string; name: string | null; phone: string | null }; vacancy?: { id: string; title: string; about: About }; full?: boolean;
}
export interface Message { id: string; candidate_id: string; kind: string; channel: Channel; subject: string | null; body: string; status: 'scheduled' | 'manual' | 'sending' | 'sent' | 'failed' | 'cancelled'; send_at: string | null; sent_at: string | null; created_at: string; read_at: string | null }
export interface OutboxRow extends Message { candidate: { id: string; name: string | null; phone: string | null; email: string | null }; vacancy: string }
export interface Attempt {
  id: string; step_id: string; supervised: boolean; status: 'started' | 'marking' | 'marked'; kind: 'bank' | 'english'; result: (TestResult & { level?: string | null }) | null; score: number | null; signals: { left?: number; pasted?: number; spent?: number[] };
  started_at: string; submitted_at: string | null; questions?: Frozen[]; responses?: Record<string, unknown>;
}
export interface PersonFile {
  /** Someone the company added itself: they have no application, only a page in the team. */
  added?: boolean;
  form: ApplicationForm; candidate: PersonRow; link: string; overdue_hours: number; vacancy: { id: string; title: string; steps: HiringStep[]; currency: string; onboarding_programme_id: string | null; about: About };
  progress: { step_id: string; status: 'started' | 'done'; started_at: string; finished_at: string | null; data: { learnt?: Learnt; report?: LearntReport } }[]; courses: (CourseShort & { items: { id: string; kind: 'lesson' | 'quiz'; title: Words; done: boolean; tries: number | null; percent: number | null; report: LearntReport | null }[] })[]; attempts: Attempt[]; interviews: Interview[];
  decisions: { id: string; outcome: 'offer' | 'reject' | 'hold'; reasons: string; decided_name: string | null; created_at: string }[]; offers: Offer[]; messages: Message[]; events: HistoryEvent[]; requests: Request[];
  plan: { id: string; status: string; starts_on: string } | null; may: { offer: boolean; erase: boolean };
}

export interface Lesson { id: string; title: Words; minutes: number; blocks?: Block[]; status: 'draft' | 'approved'; source: string | null }
export interface BankQuestion extends Frozen { status: 'draft' | 'approved'; source: string | null; asked: number; earned: number }
export interface Test { id: string; title: Words; minutes: number; intro: Words; skills: TestSkill[]; review_margin: number }
export interface Course { id: string; title: Words; summary: Words; outcomes: Words[]; sections: CourseSection[]; certificate: boolean; valid_months: number | null; recheck_days?: number | null }
export interface Programme { id: string; kind: 'hiring' | 'onboarding'; name: string; description: string | null; duration_days: number; work_days: number[]; day_start: string; day_end: string; items: (HiringStep | OnboardingItem)[]; source: string | null }
export interface InterviewPlan { id: string; name: string; minutes: number; mode: 'onsite' | 'video' | 'phone'; competencies: Competency[]; guide: string | null }
export interface OfferLetter { id: string; name: string; body: string; terms: Terms; valid_days: number }
export interface MediaRow { url: string; type: 'video' | 'picture' | 'audio' | 'file'; uses: { kind: 'lessons' | 'questions'; id: string; title: Words }[] }
interface Who { id: string; name: string | null; stage: Stage; vacancy: string; vacancy_id: string }
export interface TestResults {
  title: Words; vacancies: { id: string; title: string }[]; minutes: number; started: number; finished: number; marking: number; average: number | null; time: number | null; bands: { pass: number; look: number; below: number }; spread: number[];
  skills: { skill: string; average: number | null; passed: number; of: number }[]; questions: { id: string; skill: string; type: QuestionType; stem: Words; asked: number; right: number | null; seconds: number | null }[];
  people: (Who & { status: string; supervised: boolean; score: number | null; band: 'pass' | 'look' | 'below' | null; minutes: number | null; at: string })[];
}
export interface LessonResults {
  title: Words; vacancies: { id: string; title: string }[]; minutes: number; started: number; finished: number; time: number | null; first: number | null; hard: { stem: Words; people: number; tries: number }[]; wrote: (Who & { stem: Words; text: string })[];
  people: (Who & { status: 'started' | 'done'; page: number; seconds: number | null; first: { right: number; of: number } | null; at: string })[];
}
export interface CourseResults {
  title: Words; minutes: number; started: number; finished: number; certificates: number; vacancies: { id: string; title: string }[]; items: { id: string; ref: string; kind: 'lesson' | 'quiz'; section: Words; title: Words; done: number; first: number | null }[];
  people: { id: string; name: string | null; stage: Stage; vacancy: string; done: number; total: number; minutes: number; finished_at: string | null; expires_on: string | null }[];
}
export interface PlaceRow { id: string; course_id: string; candidate_id: string; name: string | null; vacancy: string; stage: Stage; assigned: boolean; done: number; total: number; due_on: string | null; late: boolean; started_at: string | null; finished_at: string | null; code: string | null; expires_on: string | null; expired: boolean }
export interface LearningPage { courses: { id: string; title: Words; items: number; minutes: number; certificate: boolean; valid_months: number | null }[]; people: { id: string; name: string | null; vacancy: string }[]; places: PlaceRow[] }
/** A page of the company's handbook. A list of them comes without the text. */
export interface Article { id: string; title: Words; body?: Words; status: 'draft' | 'approved'; source: string | null; updated_at: string }
export interface Found { id: string; title: string; heading: string | null; text: string; locale: string; sure: boolean }
/** `articles` is missing on a server from before the handbook. */
export interface Library { articles?: Article[]; courses: Course[]; lessons: Lesson[]; questions: BankQuestion[]; tests: Test[]; programmes: Programme[]; interviews: InterviewPlan[]; offers: OfferLetter[] }

export interface WaitingApproval { id: string; subject: 'vacancy' | 'offer'; asked_by: string | null; created_at: string; vacancy?: Pick<Vacancy, 'id' | 'title' | 'about' | 'headcount' | 'target_date' | 'budget' | 'currency'>; offer?: Offer; candidate?: { id: string; name: string | null } }
export interface Home {
  access: { hr: boolean; vacancies: boolean; plans: boolean; leads: boolean }; counts: { open: number; active: number; overdue: number; hired_30: number }; stages: Record<string, number>;
  todo: { reviews?: { candidate_id: string; name: string | null; day: number }[]; approvals: WaitingApproval[]; messages: number; requests: { id: string; candidate_id: string; kind: Request['kind']; due_at: string; name: string | null }[]; asked: { id: string; candidate_id: string; starts_at: string; name: string | null }[]; review: number; decision: number; confirm: number; late_items: number };
  vacancies: { id: string; title: string; status: Vacancy['status']; headcount: number; target_date: string | null; progress: Progress }[]; suggestions: { code: string; values: Record<string, string | number>; to: string }[]; fresh: boolean;
}
export interface Person { id: string; name: string; role: 'owner' | 'admin' | 'manager' | 'employee'; hours_set: boolean }
export interface Team { people: Person[]; departments: { id: string; name: string }[] }
export interface Settings { sla: Record<string, number>; approvals: { vacancy?: string[]; offer?: string[] }; defaults: { work_days?: number[]; day_start?: string; day_end?: string; currency?: string; privacy_contact?: string | null }; retention_months: number; candidates_limit: number | null }
export interface Numbers {
  lasting?: { skill: string; people: number; quiz: number; later: number }[]; after?: { band: 'high' | 'mid' | 'low'; hired: number; reviewed: number; well: number; left: number }[];
  totals: { applied: number; active: number; hired: number; rejected: number; withdrawn: number; spent: Record<string, number>; days_to_hire: number | null; per_hire: Record<string, number> | null }; funnel: { stage: Stage; count: number }[];
  stages: { stage: Stage; now: number; overdue: number; median_hours: number | null; limit_hours: number }[]; sources: { source: string; applied: number; review: number; interview: number; hired: number; spent: Record<string, number> }[];
  recruiters: { id: string | null; name: string | null; vacancies: number; active: number; overdue: number; hired: number }[]; interviewers: { id: string; name: string | null; interviews: number; waiting: number; overdue: number; hours: number | null }[];
  vacancies: { id: string; title: string; status: Vacancy['status']; headcount: number; target_date: string | null; budget: number | null; currency: string; progress: Progress }[];
}
