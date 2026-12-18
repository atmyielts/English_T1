import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resetScoreReturnSwitchCache, returnAcademyScore, scaledScore } from "./academy-score-return.ts";
import { normalizeSchoodActivity, schoodActivityFromUrl, schoodActivityUrl } from "./academy-activity-link.ts";

type Row = Record<string, unknown>;

/** A small in-memory stand-in for the PostgREST builder, covering what score return uses. */
function fakeDb(seed: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = Object.fromEntries(Object.entries(seed).map(([name, rows]) => [name, rows.map((row) => ({ ...row }))]));
  const writes: Array<{ table: string; kind: string; row: Row }> = [];
  let ids = 0;
  const read = (row: Row, column: string) => {
    const path = column.split(/->>?/);
    let value: unknown = row;
    for (const key of path) value = value && typeof value === "object" ? (value as Row)[key] : undefined;
    return value;
  };
  const from = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let mode: "select" | "insert" | "update" = "select";
    let payload: Row = {};
    let limit = Infinity;
    const run = () => {
      const rows = tables[table] ?? (tables[table] = []);
      if (mode === "insert") {
        if (table === "academy_submissions" && rows.some((row) => row.assignment_id === payload.assignment_id && row.contact_id === payload.contact_id)) {
          return { data: null, error: { code: "23505", message: "duplicate key" } };
        }
        const row = { id: `sub-${++ids}`, updated_at: `2026-12-19T00:00:0${ids}Z`, ...payload };
        rows.push(row);
        writes.push({ table, kind: "insert", row });
        return { data: [row], error: null };
      }
      const matched = rows.filter((row) => filters.every((test) => test(row))).slice(0, limit);
      if (mode === "update") {
        for (const row of matched) {
          Object.assign(row, payload, { updated_at: `2026-12-19T00:01:0${++ids}Z` });
          writes.push({ table, kind: "update", row });
        }
      }
      return { data: matched, error: null };
    };
    const builder = {
      select: () => builder,
      insert: (row: Row) => ((mode = "insert"), (payload = row), builder),
      update: (row: Row) => ((mode = "update"), (payload = row), builder),
      eq: (column: string, value: unknown) => (filters.push((row) => read(row, column) === value), builder),
      in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(read(row, column))), builder),
      is: (column: string, value: unknown) => (filters.push((row) => (read(row, column) ?? null) === value), builder),
      limit: (count: number) => ((limit = count), builder),
      maybeSingle: () => {
        const { data, error } = run();
        return Promise.resolve({ data: (data as Row[] | null)?.[0] ?? null, error });
      },
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
    };
    return builder;
  };
  return { db: { from }, tables, writes };
}

const academy = "a0000000-0000-4000-8000-000000000001";
const otherAcademy = "a0000000-0000-4000-8000-000000000002";
const learner = "11111111-1111-4111-8111-111111111111";
const classmate = "22222222-2222-4222-8222-222222222222";
const classA = "c0000000-0000-4000-8000-00000000000a";
const classB = "c0000000-0000-4000-8000-00000000000b";
const attempt = "e0000000-0000-4000-8000-000000000001";
const link = { service: "sat_practice", ref: "short-set/paired-01" };

const world = (overrides: Partial<Record<string, Row[]>> = {}) => fakeDb({
  platform_settings: [{ id: 1, academy_score_return_enabled: true }],
  academy_contacts: [
    { id: "contact-me", academy_id: academy, user_id: learner, status: "active" },
    { id: "contact-mate", academy_id: academy, user_id: classmate, status: "active" },
  ],
  academy_classroom_memberships: [
    { academy_id: academy, classroom_id: classA, contact_id: "contact-me", status: "active" },
    { academy_id: academy, classroom_id: classA, contact_id: "contact-mate", status: "active" },
    { academy_id: academy, classroom_id: classB, contact_id: "contact-mate", status: "active" },
  ],
  academy_assignments: [
    { id: "assign-a", academy_id: academy, classroom_id: classA, status: "active", max_score: 20, metadata: { schood_activity: link } },
    { id: "assign-b", academy_id: academy, classroom_id: classB, status: "active", max_score: null, metadata: { schood_activity: link } },
    { id: "assign-other", academy_id: academy, classroom_id: classA, status: "active", metadata: { schood_activity: { service: "sat_practice", ref: "short-set/timed-01" } } },
  ],
  academy_submissions: [],
  ...overrides,
});

const finish = (db: { from: (table: string) => unknown }, extra: Partial<Parameters<typeof returnAcademyScore>[1]> = {}) => {
  resetScoreReturnSwitchCache();
  return returnAcademyScore(db as Parameters<typeof returnAcademyScore>[0], {
    userId: learner, ...link, service: "sat_practice", attemptRef: attempt, score: 3, maxScore: 4, ...extra,
  }, { now: new Date("2026-12-19T10:00:00Z") });
};

Deno.test("records the score only on the learner's own submission for the linked assignment", async () => {
  const { db, tables } = world();
  const result = await finish(db);
  assertEquals(result.status, "done");
  assertEquals(result.outcomes.map((item) => [item.assignment_id, item.status]), [["assign-a", "recorded"]]);
  const rows = tables.academy_submissions;
  assertEquals(rows.length, 1);
  const [row] = rows;
  assertEquals([row.assignment_id, row.contact_id, row.user_id, row.classroom_id], ["assign-a", "contact-me", learner, classA]);
  // 3 of 4 on an assignment marked out of 20.
  assertEquals([row.score, row.max_score, row.status, row.session_id], [15, 20, "graded", attempt]);
  assertEquals((row.metadata as Row).score_return && ((row.metadata as Row).score_return as Row).attempt_ref, attempt);
});

Deno.test("records once: a replay or a second completion changes nothing", async () => {
  const { db, tables, writes } = world();
  await finish(db);
  const again = await finish(db, { attemptRef: "e0000000-0000-4000-8000-000000000002", score: 4 });
  assertEquals(again.outcomes.map((item) => item.status), ["already_recorded"]);
  assertEquals(tables.academy_submissions.length, 1);
  assertEquals(tables.academy_submissions[0].score, 15);
  assertEquals(writes.length, 1);
});

Deno.test("two completions racing each other write one submission", async () => {
  const { db, tables } = world();
  const [first, second] = await Promise.all([finish(db), finish(db)]);
  const statuses = [...first.outcomes, ...second.outcomes].map((item) => item.status).sort();
  assertEquals(statuses, ["already_recorded", "recorded"]);
  assertEquals(tables.academy_submissions.length, 1);
});

Deno.test("a classroom the learner does not belong to is refused", async () => {
  // The classmate belongs to class B; this learner does not, so assign-b is never touched.
  const { db, tables } = world();
  await finish(db);
  assert(!tables.academy_submissions.some((row) => row.assignment_id === "assign-b"));
  assert(!tables.academy_submissions.some((row) => row.contact_id === "contact-mate"));

  // A membership row pointing into another academy does not count either.
  const crossed = world({
    academy_classroom_memberships: [{ academy_id: otherAcademy, classroom_id: classA, contact_id: "contact-me", status: "active" }],
  });
  const result = await finish(crossed.db);
  assertEquals(result.status, "no_link");
  assertEquals(crossed.tables.academy_submissions.length, 0);

  // Inactive membership: nothing.
  const left = world({
    academy_classroom_memberships: [{ academy_id: academy, classroom_id: classA, contact_id: "contact-me", status: "dropped" }],
  });
  assertEquals((await finish(left.db)).status, "no_link");
  assertEquals(left.tables.academy_submissions.length, 0);
});

Deno.test("a teacher's mark is never overwritten, an open submission is filled", async () => {
  const graded = world({
    academy_submissions: [{ id: "existing", academy_id: academy, assignment_id: "assign-a", contact_id: "contact-me", score: 18, status: "graded", metadata: {}, updated_at: "t1" }],
  });
  assertEquals((await finish(graded.db)).outcomes.map((item) => item.status), ["teacher_graded"]);
  assertEquals(graded.tables.academy_submissions[0].score, 18);

  const missing = world({
    academy_submissions: [{ id: "existing", academy_id: academy, assignment_id: "assign-a", contact_id: "contact-me", score: null, status: "missing", graded_at: null, metadata: { note: "kept" }, updated_at: "t1" }],
  });
  assertEquals((await finish(missing.db)).outcomes.map((item) => item.status), ["recorded"]);
  const [row] = missing.tables.academy_submissions;
  assertEquals([row.score, row.status, (row.metadata as Row).note], [15, "graded", "kept"]);
});

Deno.test("switch off, unknown links and unreleased work write nothing", async () => {
  const off = world({ platform_settings: [{ id: 1, academy_score_return_enabled: false }] });
  assertEquals((await finish(off.db)).status, "off");
  assertEquals(off.tables.academy_submissions.length, 0);

  const before = world({ platform_settings: [{ id: 1 }] }); // column not there yet
  assertEquals((await finish(before.db)).status, "off");

  const other = world();
  assertEquals((await finish(other.db, { ref: "short-set/hard-math-03" })).status, "no_link");
  assertEquals((await finish(other.db, { ref: "short-set/../../x" })).status, "invalid");
  assertEquals((await finish(other.db, { userId: "not-a-user" })).status, "invalid");

  const future = world({
    academy_assignments: [{ id: "assign-a", academy_id: academy, classroom_id: classA, status: "active", released_at: "2027-01-01T00:00:00Z", metadata: { schood_activity: link } }],
  });
  assertEquals((await finish(future.db)).outcomes.map((item) => item.status), ["not_released"]);
  assertEquals(future.tables.academy_submissions.length, 0);
});

Deno.test("an activity without an automatic mark is handed in for the teacher", async () => {
  const { db, tables } = world({
    academy_assignments: [{ id: "assign-w", academy_id: academy, classroom_id: classA, status: "active", due_at: "2026-12-18T00:00:00Z", metadata: { schood_activity: { service: "ielts_practice", ref: "library/task-2-cities" } } }],
  });
  const result = await finish(db, { service: "ielts_practice", ref: "library/task-2-cities", attemptRef: "library:task-2-cities", score: null, maxScore: null });
  assertEquals(result.outcomes.map((item) => item.status), ["recorded"]);
  const [row] = tables.academy_submissions;
  assertEquals([row.score, row.status, row.session_id], [null, "late", null]);
});

Deno.test("a database failure is swallowed so the practice result still returns", async () => {
  const broken = { from: () => { throw new Error("offline"); } };
  resetScoreReturnSwitchCache();
  const result = await returnAcademyScore(broken, { userId: learner, service: "sat_practice", ref: "short-set/paired-01", attemptRef: attempt, score: 1, maxScore: 4 });
  assertEquals(result.status, "error");
});

Deno.test("scores are scaled and bounded", () => {
  assertEquals(scaledScore(3, 4, 20), { score: 15, max: 20 });
  assertEquals(scaledScore(2, 3, null), { score: 2, max: 3 });
  assertEquals(scaledScore(5, 4, 20), { score: null, max: null });
  assertEquals(scaledScore(-1, 4, 20), { score: null, max: null });
  assertEquals(scaledScore(1, 0, 20), { score: null, max: null });
});

Deno.test("activity links are read only from Schood addresses", () => {
  assertEquals(schoodActivityFromUrl("https://practice.sat.schood.online/short-sets?set=paired-01"), { service: "sat_practice", ref: "short-set/paired-01" });
  assertEquals(schoodActivityFromUrl("https://practice.ielts.schood.online/library/task-2-cities"), { service: "ielts_practice", ref: "library/task-2-cities" });
  assertEquals(schoodActivityFromUrl("https://english.schood.online/reading/city-bikes"), { service: "english_hub", ref: "reading/city-bikes" });
  assertEquals(schoodActivityFromUrl("https://reading.english.schood.online/city-bikes"), { service: "english_hub", ref: "reading/city-bikes" });
  assertEquals(schoodActivityFromUrl("https://english.schood.online/roleplay/1"), null);
  assertEquals(schoodActivityFromUrl("http://english.schood.online/reading/city-bikes"), null);
  assertEquals(schoodActivityFromUrl("https://english.schood.online.evil.test/reading/x"), null);
  assertEquals(schoodActivityFromUrl("https://practice.sat.schood.online/short-sets"), null);
  assertEquals(schoodActivityFromUrl("not a url"), null);
  assertEquals(normalizeSchoodActivity({ service: "english_hub", ref: "reading/a/b" }), null);
  assertEquals(schoodActivityUrl({ service: "sat_practice", ref: "short-set/paired-01" }), "https://practice.sat.schood.online/short-sets?set=paired-01");
  assertEquals(schoodActivityUrl({ service: "english_hub", ref: "reading/city-bikes" }), "https://english.schood.online/reading/city-bikes");
});

Deno.test("each service names the activity it finished", async () => {
  const { shortSetSlug } = await import("../sat-practice/completion.ts");
  const { shortSetQuestionIds } = await import("./sat-practice-short-sets.ts");
  const { englishAttemptMark } = await import("./english-learning.ts");
  assertEquals(shortSetSlug(shortSetQuestionIds("timed-02")), "timed-02");
  assertEquals(shortSetSlug([...shortSetQuestionIds("timed-02")].reverse()), null);
  assertEquals(shortSetSlug(["a", "b"]), null);
  assertEquals(englishAttemptMark({ correct: 7, total: 8 }, 0.5), { score: 7, maxScore: 8 });
  assertEquals(englishAttemptMark({ correct: 9, total: 8 }, 0.5), { score: 50, maxScore: 100 });
  assertEquals(englishAttemptMark(null, 0.834), { score: 83, maxScore: 100 });
});
