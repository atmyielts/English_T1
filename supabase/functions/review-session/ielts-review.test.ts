import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildDb, TOKEN, USER_ID } from "../_shared/testing/exam-fixtures.ts";
import { installFakeDb } from "../_shared/testing/fake-supabase.ts";
import { loadHandler } from "../_shared/testing/serve-capture.ts";
import { IELTS_SIMULATOR_PRODUCT_ID, SAT_SIMULATOR_PRODUCT_ID } from "../_shared/product-bundles.ts";

Deno.env.set("SUPABASE_URL", "http://fake.supabase.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-test");

const review = await loadHandler(new URL("./index.ts", import.meta.url));
const notes = { "1": { why: "The man spells his surname.", where: "It's F-A-W-C-E-T-T." } };
const transcript = [{ speaker: "Man", text: "It's F-A-W-C-E-T-T." }];

const makeMock = (productId: string) => {
  const db = buildDb({
    key: "ielts-review",
    productId,
    productSlug: "mock",
    sections: [{
      type: "listening",
      parts: [[
        { type: "audio", data: { url: "https://example.test/part-1.mp3" }, correct: {} },
        { type: "question_text", data: { prompt: "Surname" }, correct: { answers: ["Fawcett"] }, response: { text: "fawcett" } },
      ]],
    }],
  });
  db.tables.answer_keys[0].metadata = { transcript };
  db.tables.answer_keys[1].metadata = { review: notes };
  db.tables.tenant_memberships = [{ user_id: USER_ID, tenant_id: "learner-tenant", status: "active" }];
  db.tables.entitlements = [{
    id: "access", tenant_id: "learner-tenant", resource_type: "product", resource_id: productId,
    is_active: true, starts_at: null, ends_at: null,
  }];
  return db;
};
const request = (sessionId: string) =>
  new Request(`http://fake.supabase.test/functions/v1/review-session?session_id=${sessionId}`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });

Deno.test("a completed IELTS mock shows why each answer is right and the script of each recording", async () => {
  const db = makeMock(IELTS_SIMULATOR_PRODUCT_ID);
  installFakeDb(db);
  const response = await review(request(db.sessionId));
  assertEquals(response.status, 200);
  const { units } = await response.json();
  assertEquals(units[0].transcript, transcript);
  assertEquals(units[0].review_notes, undefined);
  assertEquals(units[1].review_notes, notes);
  assertEquals(units[1].is_correct, true);
});

Deno.test("an unfinished IELTS mock releases neither notes nor scripts", async () => {
  const db = makeMock(IELTS_SIMULATOR_PRODUCT_ID);
  db.tables.sessions[0].status = "in_progress";
  installFakeDb(db);
  const response = await review(request(db.sessionId));
  assertEquals(response.status, 403);
  assertEquals(await response.json(), { error: "Session is not completed" });
});

Deno.test("other products keep their review unchanged", async () => {
  const db = makeMock(SAT_SIMULATOR_PRODUCT_ID);
  installFakeDb(db);
  const { units } = await (await review(request(db.sessionId))).json();
  assertEquals(units[0].transcript, undefined);
  assertEquals(units[1].review_notes, undefined);
});
