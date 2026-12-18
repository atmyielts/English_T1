import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { learnerDate } from "./learner-day.ts";
import { englishNextActions, examWeight, planLearnerToday, streakFrom } from "./learner-today.ts";

const now = new Date("2026-12-18T10:00:00Z"); // 15:00 in Tashkent
const hours = (count: number) => new Date(now.getTime() + count * 3_600_000).toISOString();
const homework = (id: string, due_at: string | null) => ({ id, title: `Homework ${id}`, context: "Class A", due_at, href: "https://academy.schood.online/x" });
const english = (extra = {}) => ({
  active: true,
  has_plan: true,
  daily_minutes: 30,
  tasks: [
    { id: "r", intent: "review", title: "Review due vocabulary", estimated_minutes: 5, done: false, href: "https://english.schood.online/review" },
    { id: "a", intent: "activity", skill: "grammar", title: "Past simple", reason: "fix_mistake", estimated_minutes: 10, done: true, href: "https://english.schood.online/grammar/past" },
    { id: "b", intent: "activity", skill: "reading", title: "City life", reason: "balance", estimated_minutes: 10, done: false, href: "https://english.schood.online/reading/city" },
  ],
  ...extra,
});
const sat = (extra = {}) => ({
  active: true,
  has_plan: true,
  tasks: [
    { id: "n", task_type: "notebook_review", status: "pending", minutes: 10 },
    { id: "d", task_type: "drill", status: "pending", minutes: 15, skill: "Linear equations in one variable" },
  ],
  ...extra,
});
const plan = (tracks: object, due = {}, work: ReturnType<typeof homework>[] = [], unavailable: string[] = []) =>
  planLearnerToday({ snapshot: { tracks, due, unavailable }, homework: work, now });

Deno.test("the learner's day starts at midnight in Tashkent", () => {
  assertEquals(learnerDate("2026-12-17T18:59:59Z"), "2026-12-17");
  assertEquals(learnerDate("2026-12-17T19:00:00Z"), "2026-12-18");
});

Deno.test("homework, review and plans make one ordered list", () => {
  const today = plan({ english: english(), sat: sat() }, { english: 8, sat: 4 }, [homework("1", hours(20))]);
  assertEquals(today.cards.map((card) => card.kind), ["homework", "review", "activity"]);
  assertEquals(today.cards[0].reason, "homework_tomorrow");
  assertEquals(today.cards[1].count, 12);
  assertEquals(today.cards[1].parts!.map((part) => [part.track, part.count]), [["english", 8], ["sat", 4]]);
});

Deno.test("each service's own review tasks are left to the review card", () => {
  const ids = plan({ english: english({ daily_minutes: 60 }), sat: sat() }).cards.map((card) => card.id);
  assertEquals(ids, ["english:a", "english:b", "sat:d"]);
});

Deno.test("finished tasks stay on the list, ticked", () => {
  const today = plan({ english: english() });
  assertEquals(today.cards.map((card) => card.done), [true, false]);
  assertEquals(today.done_count, 1);
});

Deno.test("a service without a plan today gets one start card, not an invented task", () => {
  const [card] = plan({ ielts: { active: true, has_plan: false, tasks: [] } }).cards;
  assertEquals([card.kind, card.title, card.href], ["start", null, "https://practice.ielts.schood.online/today"]);
});

Deno.test("a plan that holds only review adds no empty block", () => {
  const today = plan({ sat: sat({ tasks: [{ id: "n", task_type: "notebook_review", status: "completed", minutes: 10 }] }) });
  assertEquals(today.cards, []);
});

Deno.test("a short day covers few services: the nearest exam, then the longest unpractised", () => {
  const tracks = {
    english: english({ daily_minutes: 20, last_active: "2026-12-17" }),
    ielts: { active: true, has_plan: false, tasks: [], last_active: "2026-12-01" },
    sat: sat({ exam_date: "2026-12-23", last_active: "2026-12-17" }),
  };
  const today = plan(tracks);
  assertEquals([...new Set(today.cards.map((card) => card.track))], ["sat", "ielts"]);
  assertEquals(today.cards[0].reason, "exam_soon");
  assertEquals(today.exams, [{ track: "sat", date: "2026-12-23", days: 5, target: null }]);
});

Deno.test("exam dates only ever raise a service's share, and past dates are ignored", () => {
  assertEquals([null, 200, 60, 20, 5].map(examWeight), [1, 1, 1.5, 2.5, 4]);
  assertEquals(plan({ sat: sat({ exam_date: "2026-12-01" }) }).exams, []);
});

Deno.test("old homework can't push out tomorrow's, and the rest is kept for later", () => {
  const work = [homework("old", hours(-2000)), homework("new", hours(20)), homework("a", hours(-5)), homework("b", hours(-30)), homework("far", hours(200)), homework("none", null)];
  const today = plan({}, {}, work);
  assertEquals(today.cards.map((card) => card.id), ["homework:a", "homework:new", "homework:b"].filter((id) => id !== "homework:new" || today.minutes / 2 >= 20));
  const everywhere = [...today.cards, ...today.later].map((card) => card.id).sort();
  assertEquals(everywhere, work.map((item) => `homework:${item.id}`).sort());
});

Deno.test("large review counts stop at 99+ and never fill the day", () => {
  const today = plan({ english: english() }, { english: 200 });
  const review = today.cards.find((card) => card.kind === "review")!;
  assertEquals([review.count, review.minutes], [100, 9]);
  assert(today.cards.some((card) => card.kind === "activity"));
});

Deno.test("Maths is one card and is done when every question is answered", () => {
  const maths = (answered: number) => ({ active: true, has_plan: true, section: "compulsory_math", daily_minutes: 30, tasks: [{ questions: 6, answered: 6 }, { questions: 4, answered }] });
  const [card] = plan({ maths: maths(3) }).cards;
  assertEquals([card.count, card.minutes, card.done], [10, 15, false]);
  assertEquals(plan({ maths: maths(4) }).cards[0].done, true);
});

Deno.test("links outside Schood are never followed", () => {
  for (const href of ["https://evil.example/x", "javascript:alert(1)", "https://schood.online.evil.example/", "http://english.schood.online/"]) {
    const tasks = [{ id: "a", intent: "activity", title: "x", href }];
    assertEquals(plan({ english: english({ tasks }) }).cards[0].href, "https://english.schood.online/");
  }
});

Deno.test("a broken or empty snapshot gives an empty day, not an error", () => {
  for (const snapshot of [null, [], "x", { tracks: { english: 5, sat: { active: true, has_plan: true, tasks: "no" } } }]) {
    assertEquals(planLearnerToday({ snapshot, homework: [], now }).cards, []);
  }
  assertEquals(plan({}, {}, [], ["sat"]).unavailable, ["sat"]);
});

Deno.test("the older list drops finished tasks and other days, and links to the task", () => {
  const tasks = [{ title: "Done", done: true }, { title: "City life", done: false, href: "https://english.schood.online/reading/city" }];
  const actions = englishNextActions([
    { id: "old", plan_date: "2026-12-10", status: "active", tasks: [{ title: "Old", done: false }] },
    { id: "p", plan_date: "2026-12-18", status: "active", tasks },
  ], now);
  assertEquals(actions.map((action) => [action.title, action.href]), [["City life", "https://english.schood.online/reading/city"]]);
  assertEquals(englishNextActions([{ id: "old", plan_date: "2026-12-10", status: "active", tasks }], now), []);
});

const withGoals = (tracks: object, goals: object | null, extra = {}) =>
  planLearnerToday({ snapshot: { tracks, due: {}, unavailable: [], goals, ...extra }, homework: [], now });
const ielts = { active: true, has_plan: false, tasks: [], target: 6.5, suggested_date: "2027-01-20", daily_minutes: 40 };

Deno.test("before goals are saved, each service's own goal is offered as a suggestion", () => {
  const { goals } = withGoals({ ielts, sat: sat({ exam_date: "2027-03-13", target: 1450 }) }, { settings: null, tracks: [] });
  assertEquals(goals, {
    configured: false,
    daily_minutes: 40,
    rest_days: [],
    tracks: [
      { track: "ielts", target: "6.5", exam_date: "2027-01-20", status: "active" },
      { track: "sat", target: "1450", exam_date: "2027-03-13", status: "active" },
    ],
  });
});

Deno.test("saved goals decide the services, exam dates and minutes", () => {
  const goals = {
    settings: { daily_minutes: 60, rest_days: [] },
    tracks: [{ track: "ielts", target: "7.0", exam_date: "2026-12-28", status: "active" }, { track: "sat", target: "1400", exam_date: null, status: "paused" }],
  };
  const today = withGoals({ ielts, sat: sat({ exam_date: "2026-12-20" }) }, goals);
  assertEquals(today.minutes, 60);
  assertEquals([...new Set(today.cards.map((card) => card.track))], ["ielts"]);
  assertEquals(today.exams, [{ track: "ielts", date: "2026-12-28", days: 10, target: "7.0" }]);
  assertEquals(today.goals!.configured, true);
});

Deno.test("a rest day keeps review and urgent homework, and drops practice", () => {
  // 18 Dec 2026 is a Friday (5).
  const goals = { settings: { daily_minutes: 30, rest_days: [5] }, tracks: [{ track: "english", target: "B2", exam_date: null, status: "active" }] };
  const today = planLearnerToday({
    snapshot: { tracks: { english: english() }, due: { english: 3 }, goals },
    homework: [homework("1", hours(5))],
    now,
  });
  assertEquals(today.rest_day, true);
  assertEquals(today.cards.map((card) => card.kind), ["homework", "review"]);
});

Deno.test("an exam that just passed asks how it went, instead of more practice", () => {
  const goals = { settings: { daily_minutes: 30, rest_days: [] }, tracks: [
    { track: "sat", target: "1400", exam_date: "2026-12-12", status: "active" },
    { track: "ielts", target: "7.0", exam_date: "2026-10-01", status: "active" },
  ] };
  const today = withGoals({ sat: sat(), ielts }, goals);
  assertEquals(today.cards[0], { id: "sat:result", track: "sat", kind: "result", title: null, label: "result", reason: "exam_passed", minutes: 2, href: "#goals", done: false });
  assert(!today.cards.some((card) => card.track === "sat" && card.kind !== "result"));
  // Long past: no question, and the plan carries on.
  assert(today.cards.some((card) => card.track === "ielts" && card.kind === "start"));
  assertEquals(today.exams, []);
});

Deno.test("the streak counts days in a row, ending today or yesterday", () => {
  assertEquals(streakFrom(["2026-12-18", "2026-12-17", "2026-12-16", "2026-12-14"], "2026-12-18"), { days: 3, today: true });
  assertEquals(streakFrom(["2026-12-17", "2026-12-16"], "2026-12-18"), { days: 2, today: false });
  assertEquals(streakFrom(["2026-12-15"], "2026-12-18"), { days: 0, today: false });
  assertEquals(plan({}).streak, null);
  assertEquals(withGoals({}, null, { active_days: ["2026-12-18", "x"] }).streak, { days: 1, today: true });
});

Deno.test("the forecast uses full mocks only, on each exam's own scale", () => {
  const mocks = [
    { slug: "ielts-simulator", overall_band: 5.5, overall_score: null },
    { slug: "ielts-simulator", overall_band: 6.0, overall_score: null },
    { slug: "ielts-practice", overall_band: 8.5 },
    { slug: "sat-simulator", overall_score: 1210 },
    { slug: "sat-simulator", overall_score: 99999 },
  ];
  const goals = { settings: { daily_minutes: 30, rest_days: [] }, tracks: [{ track: "ielts", target: "7.0", exam_date: null, status: "active" }] };
  const [first, second] = withGoals({ ielts }, goals, { mocks }).forecasts;
  assertEquals([first.track, first.current, first.next, first.mocks, first.target], ["ielts", 6, 6.5, 2, "7.0"]);
  assertEquals([second.track, second.current, second.mocks, second.target], ["sat", 1210, 1, null]);
  assertEquals(plan({}).forecasts, []);
});

Deno.test("the mistake book links each mistake to its service and drops anything it can't name", () => {
  const mistakes = [
    { track: "sat", label: "Linear equations", detail: "Sign error", at: "2026-12-17T10:00:00Z" },
    { track: "english", label: "Past simple", detail: null, at: "2026-12-16T10:00:00Z" },
    { track: "maths", label: "x", at: "" },
    { track: "ielts", label: "", at: "" },
  ];
  const book = withGoals({}, null, { mistakes }).mistakes;
  assertEquals(book.map((item) => [item.track, item.label, item.detail, item.href]), [
    ["sat", "Linear equations", "Sign error", "https://practice.sat.schood.online/reviews"],
    ["english", "Past simple", null, "https://english.schood.online/review"],
  ]);
});
