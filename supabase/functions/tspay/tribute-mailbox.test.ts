import { PGlite } from "npm:@electric-sql/pglite@0.3.14";
import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleTribute, type TributeDeps } from "./tribute.ts";

const API_KEY = "test-key-for-this-file-only", BOT_KEY = "b".repeat(43), OTHER_KEY = "o".repeat(43);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const enc = (s: string) => new TextEncoder().encode(s);
const sign = async (body: string) => hex(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", enc(API_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc(body)));
const fingerprint = async (key: string) => hex(await crypto.subtle.digest("SHA-256", enc(key)));

Deno.test("mailbox: another service's payments reach only that service, once, and never touch Schood's", async (t) => {
  const db = new PGlite();
  const toSchood: string[] = [];
  let broken = "";
  const deps: TributeDeps = {
    apiKey: API_KEY, userIdFor: () => Promise.resolve(null),
    rpc: async (name, args) => {
      if (name === broken) return { data: null, error: { message: "down" } };
      if (!name.startsWith("tribute_mailbox")) { toSchood.push(name); return { data: "waiting", error: null }; }
      const keys = Object.keys(args);
      const { rows } = await db.query<{ r: unknown }>(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) r`, Object.values(args));
      return { data: rows[0].r, error: null };
    },
  };
  const event = (name: string, purchase_id: number, product_id: number, sent = "1") =>
    JSON.stringify({ name, event_id: 5, sent_at: sent, payload: { product_id, purchase_id, amount: 299, currency: "eur", telegram_user_id: 7, email: null, note: "Ўзбек 🎲" } });
  const hook = async (body: string) => (await handleTribute(new Request("https://x/functions/v1/tspay/tribute/webhook", { method: "POST", body, headers: { "trbt-signature": await sign(body) } }), deps)).status;
  const collect = async (key: string | null, body: string | undefined = undefined, method = "POST") => {
    const r = await handleTribute(new Request("https://x/functions/v1/tspay/tribute/outbox", { method, body, headers: key ? { authorization: `Bearer ${key}` } : {} }), deps);
    return { status: r.status, events: (await r.json()).events as { id: number; body: string }[] };
  };
  try {
    await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table public.tribute_products (product_id bigint primary key); insert into tribute_products values (100);");
    await db.exec(await Deno.readTextFile(new URL("../../migrations/20261231090000_tribute_mailbox.sql", import.meta.url)));

    await t.step("before any mailbox exists, everything still goes to Schood", async () => {
      assertEquals(await hook(event("new_digital_product", 1, 100)), 200);
      assertEquals(await hook(event("new_digital_product", 2, 200)), 200);
      assertEquals(toSchood, ["tribute_record", "tribute_record"]);
      assertEquals((await collect(BOT_KEY)).status, 401);
    });

    await db.query("insert into tribute_mailboxes (name, key_sha256) values ('blicko', $1), ('other', $2)", [await fingerprint(BOT_KEY), await fingerprint(OTHER_KEY)]);
    // 100 is sold by Schood. Listing it here by mistake must not take Schood's payments away.
    await db.exec("insert into tribute_mailbox_products values (200, 'blicko'), (300, 'other'), (100, 'blicko')");
    toSchood.length = 0;

    await t.step("each payment goes to its own place, exactly as sent, and a repeat is stored once", async () => {
      const first = event("new_digital_product", 10, 200);
      assertEquals(await hook(first), 200);
      assertEquals(await hook(event("new_digital_product", 10, 200, "2")), 200);
      assertEquals(await hook(event("digital_product_refunded", 10, 200)), 200);
      assertEquals(await hook(event("new_digital_product", 11, 300)), 200);
      assertEquals(toSchood, []);
      assertEquals(await hook(event("new_digital_product", 12, 100)), 200);
      assertEquals(toSchood, ["tribute_record"]);
      const mine = await collect(BOT_KEY);
      assertEquals(mine.events.length, 2);
      assertEquals(mine.events[0].body, first);
      assertEquals((await collect(OTHER_KEY)).events.length, 1);
    });

    await t.step("events come again until they are done; one service cannot finish another's", async () => {
      const [a, b] = (await collect(BOT_KEY)).events.map((e) => e.id);
      await collect(OTHER_KEY, JSON.stringify({ done: [a, b] }));
      assertEquals((await collect(BOT_KEY)).events.map((e) => e.id), [a, b]);
      assertEquals((await collect(BOT_KEY, JSON.stringify({ done: [a] }))).events.map((e) => e.id), [b]);
      assertEquals((await collect(BOT_KEY, JSON.stringify({ done: [a, b] }))).events, []);
      assertEquals(await hook(event("new_digital_product", 10, 200, "3")), 200);
      assertEquals((await collect(BOT_KEY)).events, []);
    });

    await t.step("wrong keys and wrong calls are refused", async () => {
      for (const key of [null, "short", "x".repeat(43), await fingerprint(BOT_KEY)]) assertEquals((await collect(key)).status, 401);
      for (const body of ["{", '{"done":1}', '{"done":["1"]}', '{"done":[-1]}', '{"done":[0]}', JSON.stringify({ done: Array(201).fill(1) })]) assertEquals((await collect(BOT_KEY, body)).status, 400);
      assertEquals((await collect(BOT_KEY, undefined, "GET")).status, 405);
      await db.exec("update tribute_mailboxes set is_active = false where name = 'other'");
      assertEquals((await collect(OTHER_KEY)).status, 401);
    });

    await t.step("fifty at a time, oldest first; collected ones are erased after 30 days", async () => {
      for (let i = 0; i < 55; i++) assertEquals(await hook(event("new_digital_product", 1000 + i, 200)), 200);
      const page = (await collect(BOT_KEY)).events;
      assertEquals([page.length, JSON.parse(page[0].body).payload.purchase_id], [50, 1000]);
      assertEquals((await collect(BOT_KEY, JSON.stringify({ done: page.map((e) => e.id) }))).events.length, 5);
      await db.exec("update tribute_mailbox_events set collected_at = now() - interval '31 days' where collected_at is not null; update tribute_mailbox_events set received_at = now() - interval '90 days'");
      assertEquals((await collect(BOT_KEY)).events.length, 5);
      assertEquals((await db.query<{ n: number }>("select count(*)::int n from tribute_mailbox_events where mailbox = 'blicko'")).rows[0].n, 5);
    });

    await t.step("if the database fails, Tribute and the service are told to try again", async () => {
      toSchood.length = 0;
      broken = "tribute_mailbox_put";
      assertEquals(await hook(event("new_digital_product", 2000, 200)), 500);
      assertEquals(toSchood, []);
      broken = "tribute_mailbox_collect";
      assertEquals((await collect(BOT_KEY)).status, 503);
      broken = "";
    });

    await t.step("visitors and signed-in people cannot reach any of it", async () => {
      for (const role of ["anon", "authenticated"]) {
        await db.exec(`set role ${role}`);
        for (const sql of ["select * from tribute_mailboxes", "select * from tribute_mailbox_products", "select * from tribute_mailbox_events", "select tribute_mailbox_collect('x', '{}')", "select tribute_mailbox_put('a', 200, 1, '')"]) await assertRejects(() => db.query(sql));
        await db.exec("reset role");
      }
    });
  } finally {
    await db.close();
  }
});
