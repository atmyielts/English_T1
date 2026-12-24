import { PGlite } from "npm:@electric-sql/pglite@0.3.14";
import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleTribute, readPurchase, signatureIsValid, type TributeDeps } from "./tribute.ts";

const KEY = "test-key-for-this-file-only";
const PLAN = "22222222-2222-4222-8222-222222222222";
const sign = async (body: string, key = KEY) => {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)));
};
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const base64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const bytes = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
const payment = { product_id: 456, product_name: "x", amount: 299, currency: "eur", purchase_id: 9001, transaction_id: 77, telegram_user_id: 5550001, purchase_created_at: "2026-12-23T10:00:00Z" };

Deno.test("signature: hex and base64 of the exact body pass, everything else fails", async () => {
  const body = '{"a":1}', mac = await sign(body);
  assert(await signatureIsValid(bytes(body), hex(mac), KEY));
  assert(await signatureIsValid(bytes(body), hex(mac).toUpperCase(), KEY));
  assert(await signatureIsValid(bytes(body), base64(mac), KEY));
  for (const bad of [null, "", "abc", hex(mac).slice(2), hex(await sign(body, "other")), "0".repeat(64), "=".repeat(44)]) {
    assertEquals(await signatureIsValid(bytes(body), bad, KEY), false);
  }
  assertEquals(await signatureIsValid(bytes('{"a":2}'), hex(mac), KEY), false);
});

Deno.test("webhook: refuses unsigned, forged and malformed calls and never reaches the database with them", async () => {
  const calls: Array<[string, Record<string, unknown>]> = [];
  let failing = false;
  const deps: TributeDeps = {
    apiKey: KEY, userIdFor: (t) => Promise.resolve(t === "good" ? "u1" : null),
    rpc: (n, a) => { calls.push([n, a]); return Promise.resolve(failing ? { data: null, error: { message: "down" } } : { data: n === "tribute_checkout" ? { offered: true, web_link: "x", last_paid_at: null } : "granted", error: null }); },
  };
  const post = async (body: string, signature?: string, d = deps) => (await handleTribute(new Request("https://x/functions/v1/tspay/tribute/webhook", {
    method: "POST", body, headers: { "trbt-signature": signature ?? hex(await sign(body)) } }), d)).status;
  const event = (name: string, payload: unknown) => JSON.stringify({ name, payload, event_id: 1 });
  assertEquals(await post(event("new_digital_product", payment), "0".repeat(64)), 401);
  assertEquals(await post(event("new_digital_product", payment), undefined, { ...deps, apiKey: null }), 503);
  assertEquals(await post("not json"), 400);
  assertEquals(await post(event("new_digital_product", { ...payment, purchase_id: "9001; drop" })), 400);
  assertEquals(await post(event("new_digital_product", { ...payment, amount: -1 })), 400);
  assertEquals(await post("x".repeat(70_000)), 413);
  assertEquals(await post(event("new_donation", {})), 200);
  assertEquals(calls.length, 0);
  assertEquals(await post(event("new_digital_product", payment)), 200);
  assertEquals(await post(event("digital_product_refunded", payment)), 200);
  assertEquals(calls.map(([n]) => n), ["tribute_mailbox_put", "tribute_record", "tribute_mailbox_put", "tribute_refund"]);
  failing = true;
  assertEquals(await post(event("new_digital_product", payment)), 500);
  failing = false;
  const get = (auth: string, plan: string, d = deps) => handleTribute(new Request(`https://x/tspay/tribute/checkout?plan_id=${plan}`, { headers: { authorization: auth } }), d);
  assertEquals((await get("", PLAN)).status, 401);
  assertEquals((await get("Bearer bad", PLAN)).status, 401);
  assertEquals((await get("Bearer good", "1")).status, 400);
  assertEquals((await (await get("Bearer good", PLAN)).json()).offered, true);
  assertEquals((await (await get("Bearer good", PLAN, { ...deps, apiKey: null })).json()).offered, false);
});

Deno.test("migration: one payment gives one plan, to the right person, once", async (t) => {
  const db = new PGlite();
  const user = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const [TG, MAIL, UNCONFIRMED, LATE] = [1, 2, 3, 4].map(user);
  const PRODUCT = "33333333-3333-4333-8333-333333333333", EXTRA = "44444444-4444-4444-8444-444444444444";
  const CENTRE = "55555555-5555-4555-8555-555555555555", CENTRE_PLAN = "66666666-6666-4666-8666-666666666666";
  const AI = "77777777-7777-4777-8777-777777777777", AI_PLAN = "88888888-8888-4888-8888-888888888888";
  const OFFICE = "99999999-9999-4999-8999-999999999991", KLEON = "99999999-9999-4999-8999-999999999992", NOEOS = "99999999-9999-4999-8999-999999999993";
  const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
  const send = async (fn: string, over: Record<string, unknown> = {}) =>
    (await one<{ s: string }>(`select public.${fn}($1::jsonb) s`, [JSON.stringify(readPurchase({ ...payment, ...over }))])).s;
  const days = async (u: string, product = PRODUCT) => {
    const row = await one<{ d: number; on: boolean }>(`select round(extract(epoch from e.ends_at - now())/86400)::int d, e.is_active "on" from entitlements e join tenant_memberships m on m.tenant_id=e.tenant_id where m.user_id=$1 and e.resource_id=$2`, [u, product]);
    return row ? (row.on ? row.d : 0) : null;
  };
  try {
    await db.exec(`create schema auth; create role anon; create role authenticated; create role service_role bypassrls;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz default now());
      create table users(id uuid primary key, telegram_chat_id text unique);
      create table tenants(id uuid primary key);
      create table tenant_memberships(tenant_id uuid, user_id uuid, status text, created_at timestamptz default now());
      create table products(id uuid primary key, metadata jsonb);
      create table plans(id uuid primary key, product_id uuid, name text, amount int, currency text, duration_days int, is_active boolean, metadata jsonb);
      create table payments(id uuid primary key default gen_random_uuid(), user_id uuid, tenant_id uuid, product_id uuid, plan_id uuid, provider text not null,
        provider_transaction_id text not null, amount int not null, currency text, status text, granted_at timestamptz, grant_completed_at timestamptz,
        metadata jsonb, created_at timestamptz default now(), unique(provider, provider_transaction_id));
      create table entitlements(id uuid primary key default gen_random_uuid(), user_id uuid not null, tenant_id uuid not null, resource_type text not null, resource_id uuid,
        is_active boolean not null default true, starts_at timestamptz, ends_at timestamptz, source text not null, value jsonb, unique(tenant_id, resource_type, resource_id));`);
    // The real trigger that fills in the terms of a payment.
    const guard = await Deno.readTextFile(new URL("../../migrations/20260226203000_payments_guardrails_and_catalog_soft_delete.sql", import.meta.url));
    await db.exec(guard.slice(0, guard.indexOf("-- Backfill existing rows")));
    for (const [i, u] of [TG, MAIL, UNCONFIRMED, LATE].entries()) {
      await db.exec(`insert into auth.users values ('${u}', '${["tg@x.uz", "Mail@x.uz", "no@x.uz", "late@x.uz"][i]}', ${i === 2 ? "null" : "now()"});
        insert into users values ('${u}', ${i === 0 ? "'5550001'" : "null"}); insert into tenants values ('${u}'); insert into tenant_memberships values ('${u}','${u}','active');`);
    }
    await db.exec(`insert into products values ('${PRODUCT}','{}'),('${EXTRA}','{}'),('${CENTRE}','{"kind":"institution_service"}'),('${AI}','{"service":"schood-ai"}'),
        ('${OFFICE}','{"catalog":"center_tier"}'),('${KLEON}','{"service":"kleon"}'),('${NOEOS}','{"service":"noeos"}');
      insert into plans values ('${PLAN}','${PRODUCT}','Plus',39000,'UZS',30,true,'{"included_product_ids":["${EXTRA}"],"limits":{"ai":40}}'),
        ('${CENTRE_PLAN}','${CENTRE}','Centre',490000,'UZS',30,true,'{}'),('${AI_PLAN}','${AI}','AI',49000,'UZS',30,true,'{}');`);
    await db.exec(await Deno.readTextFile(new URL("../../migrations/20261230090000_tribute_payments.sql", import.meta.url)));

    await t.step("an unknown product waits, then is honoured once the product is added", async () => {
      assertEquals(await send("tribute_record"), "waiting");
      await db.exec(`insert into tribute_products(product_id,plan_id,amount,currency,web_link) values (456,'${PLAN}',299,'EUR','https://web.tribute.tg/p/abc'),(457,'${CENTRE_PLAN}',299,'EUR','https://web.tribute.tg/p/abd'),(458,'${AI_PLAN}',299,'EUR','https://web.tribute.tg/p/abe')`);
      await one("select tribute_checkout($1,$2)", [TG, PLAN]);
      assertEquals(await days(TG), 30);
      assertEquals(await days(TG, EXTRA), 30);
    });
    await t.step("the same payment repeated adds nothing; a second payment adds its days", async () => {
      for (let i = 0; i < 3; i++) assertEquals(await send("tribute_record"), "granted");
      assertEquals(await days(TG), 30);
      assertEquals(await send("tribute_record", { purchase_id: 9002 }), "granted");
      assertEquals(await days(TG), 60);
      const pay = await one<{ n: number; amount: number; currency: string }>(`select count(*)::int n, max(amount) amount, max(currency) currency from payments where provider='tribute' and status='paid'`);
      assertEquals(pay, { n: 2, amount: 299, currency: "EUR" });
    });
    await t.step("a refund takes back only its own days, once", async () => {
      assertEquals(await send("tribute_refund", { purchase_id: 9002 }), "refunded");
      assertEquals(await send("tribute_refund", { purchase_id: 9002 }), "refunded");
      assertEquals(await send("tribute_record", { purchase_id: 9002 }), "refunded");
      assertEquals(await days(TG), 30);
      assertEquals(await send("tribute_refund"), "refunded");
      assertEquals(await days(TG), 0);
      assertEquals(await send("tribute_refund", { purchase_id: 9009 }), "refunded");
      assertEquals(await send("tribute_record", { purchase_id: 9009 }), "refunded");
    });
    await t.step("e-mail buyers: a confirmed address matches, an unconfirmed one waits", async () => {
      assertEquals(await send("tribute_record", { purchase_id: 1, telegram_user_id: undefined, email: "mail@X.uz" }), "granted");
      assertEquals(await days(MAIL), 30);
      assertEquals(await send("tribute_record", { purchase_id: 1, telegram_user_id: 888, email: "mail@x.uz" }), "granted");
      assertEquals(await days(MAIL), 30);
      assertEquals(await send("tribute_record", { purchase_id: 2, telegram_user_id: undefined, email: "no@x.uz" }), "waiting");
      assertEquals(await days(UNCONFIRMED), null);
    });
    await t.step("a payment from an unknown Telegram is honoured when that Telegram is connected", async () => {
      assertEquals(await send("tribute_record", { purchase_id: 3, telegram_user_id: 777 }), "waiting");
      await db.exec(`update users set telegram_chat_id='777' where id='${LATE}'`);
      const seen = (await one<{ r: { last_paid_at: string; offered: boolean } }>("select tribute_checkout($1,$2) r", [LATE, PLAN])).r;
      assert(seen.last_paid_at);
      assertEquals(seen.offered, false);
      assertEquals(await days(LATE), 30);
    });
    await t.step("access without an end is never shortened", async () => {
      await db.exec(`update entitlements set ends_at=null where user_id='${LATE}'`);
      await send("tribute_record", { purchase_id: 4, telegram_user_id: 777 });
      await send("tribute_refund", { purchase_id: 4, telegram_user_id: 777 });
      assertEquals(await one(`select ends_at, is_active from entitlements where user_id=$1 and resource_id=$2`, [LATE, PRODUCT]), { ends_at: null, is_active: true });
    });
    await t.step("offered only when switched on, and only for what Tribute may sell", async () => {
      for (const [product, sold] of [[PRODUCT, true], [NOEOS, true], [CENTRE, false], [OFFICE, false], [KLEON, true], [AI, false], [TG, false]] as const) {
        assertEquals((await one<{ s: boolean }>("select tribute_sellable($1) s", [product])).s, sold);
      }
      await db.exec("update tribute_products set is_active=true");
      const offer = (await one<{ r: Record<string, unknown> }>("select tribute_checkout($1,$2) r", [MAIL, PLAN])).r;
      assertEquals([offer.offered, offer.amount, offer.currency, offer.telegram_connected, offer.email], [true, 299, "EUR", false, "Mail@x.uz"]);
      for (const [i, refused] of [CENTRE_PLAN, AI_PLAN].entries()) {
        assertEquals((await one<{ r: { offered: boolean } }>("select tribute_checkout($1,$2) r", [MAIL, refused])).r.offered, false);
        assertEquals(await send("tribute_record", { purchase_id: 5 + i, product_id: 457 + i }), "waiting");
      }
    });
    await t.step("browsers can read or call none of it", async () => {
      for (const role of ["anon", "authenticated"]) {
        await db.exec(`set role ${role}`);
        for (const sql of ["select * from tribute_products", "select * from tribute_purchases", "select tribute_record('{}')", "select tribute_refund('{}')", "select tribute_settle(1)", `select tribute_checkout('${TG}','${PLAN}')`]) {
          await assertRejects(() => db.query(sql), Error, "permission denied");
        }
        await db.exec("reset role");
      }
    });
  } finally {
    await db.close();
  }
});
