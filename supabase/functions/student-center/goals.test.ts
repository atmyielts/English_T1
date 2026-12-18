import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { goalsArgs, saveGoals } from "./goals.ts";

const user = "11111111-1111-4111-8111-111111111111";
const body = { daily_minutes: 45, rest_days: [6, 7], tracks: [{ track: "sat", target: "1450", exam_date: "2027-03-13" }, { track: "english" }] };

Deno.test("shapes a save request, filling defaults", () => {
  assertEquals(goalsArgs(user, body), {
    p_user: user,
    p_daily_minutes: 45,
    p_rest_days: [6, 7],
    p_tracks: [
      { track: "sat", target: "1450", exam_date: "2027-03-13", status: "active" },
      { track: "english", target: null, exam_date: null, status: "active" },
    ],
  });
});

Deno.test("refuses a request of the wrong shape before it reaches the database", () => {
  for (const bad of [null, [], "x", { daily_minutes: "45", tracks: [] }, { daily_minutes: 45.5, tracks: [] }, { daily_minutes: 45 },
    { daily_minutes: 45, tracks: [1] }, { daily_minutes: 45, tracks: [{ track: "sat", target: 1450 }] },
    { daily_minutes: 45, rest_days: ["sat"], tracks: [] }, { daily_minutes: 45, tracks: [{}, {}, {}, {}, {}] }]) {
    assertEquals(goalsArgs(user, bad), null);
  }
});

Deno.test("turns database answers into answers the page can show", async () => {
  const answer = (error: { code?: string; message?: string } | null) => saveGoals(() => Promise.resolve({ error }), user, body);
  assertEquals(await answer(null), { status: 200, body: { ok: true } });
  assertEquals(await answer({ message: "today_disabled" }), { status: 403, body: { error: "today_disabled" } });
  assertEquals(await answer({ code: "PGRST202", message: "Could not find the function" }), { status: 403, body: { error: "today_disabled" } });
  assertEquals(await answer({ code: "22023", message: "invalid_target" }), { status: 400, body: { error: "invalid_target" } });
  assertEquals(await answer({ message: "canceling statement due to statement timeout" }), { status: 503, body: { error: "goals_unavailable" } });
  assertEquals(await saveGoals(() => { throw new Error("must not be called"); }, user, { tracks: [] }), { status: 400, body: { error: "invalid_request" } });
});

Deno.test("the save always uses the signed-in learner, whatever the body says", () => {
  assertEquals(goalsArgs(user, { ...body, p_user: "someone-else", user_id: "someone-else" })!.p_user, user);
});
