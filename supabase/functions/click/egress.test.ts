import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleClickRequest } from "./handler.ts";

// Drives the real GET /click/status route. Only the database and the network
// edge (globalThis.fetch) are doubles: no request leaves this process.

const payer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const paymentId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const clickStatusUrl =
  "https://api.click.uz/v2/merchant/payment/status/104316/123456";
const proxyPassword = "pr0xy-s3cret";

type Ctx = {
  row: Record<string, unknown>;
  paymentUpdates: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  clickCalls: { url: string; proxied: boolean }[];
  telegramBodies: string[];
  clients: Deno.HttpClient[];
  clickAnswer: (proxied: boolean) => Promise<Response>;
  pending: Promise<unknown>[];
};

async function scenario(
  proxyUrl: string | null,
  test: (ctx: Ctx, request: (path: string) => Promise<{ status: number; body: any }>) => Promise<void>,
) {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://qa.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "qa",
    CLICK_SERVICE_ID: "104316",
    CLICK_MERCHANT_ID: "1",
    CLICK_MERCHANT_USER_ID: "1",
    CLICK_SECRET_KEY: "qa",
    TELEGRAM_PUBLIC_BOT_TOKEN: "qa",
  };
  if (proxyUrl !== null) env.CLICK_EGRESS_PROXY_URL = proxyUrl;
  const keys = [...Object.keys(env), "CLICK_EGRESS_PROXY_URL"];
  const previous = Object.fromEntries(keys.map((k) => [k, Deno.env.get(k)]));
  Deno.env.delete("CLICK_EGRESS_PROXY_URL");
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);

  const ctx: Ctx = {
    row: {
      id: paymentId, provider: "click", provider_transaction_id: "123456",
      user_id: payer, tenant_id: null, product_id: null, plan_id: null,
      status: "pending", amount: 1000, currency: "UZS", granted_at: null,
      grant_completed_at: null, metadata: { click_trans_id: "123456" },
    },
    paymentUpdates: [],
    notifications: [],
    clickCalls: [],
    telegramBodies: [],
    clients: [],
    clickAnswer: () => Promise.resolve(Response.json({ payment_status: 1 })),
    pending: [],
  };

  const oldFetch = globalThis.fetch;
  const runtime = (globalThis as any).EdgeRuntime;
  (globalThis as any).EdgeRuntime = {
    waitUntil: (p: Promise<unknown>) => ctx.pending.push(p),
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: any) => {
    const url = String(input);
    if (url.startsWith("https://api.telegram.org/")) {
      ctx.telegramBodies.push(String(init?.body ?? ""));
      return Response.json({ ok: true, result: { message_id: 1 } });
    }
    if (url.startsWith("https://api.click.uz/")) {
      const proxied = Boolean(init?.client);
      if (proxied) ctx.clients.push(init.client);
      ctx.clickCalls.push({ url, proxied });
      return await ctx.clickAnswer(proxied);
    }
    throw new Error(`Unexpected network call in test: ${url}`);
  }) as typeof fetch;

  const sb: any = {
    auth: { getUser: async () => ({ data: { user: { id: payer } }, error: null }) },
    rpc: async () => ({ data: null, error: null }),
    from: (table: string) => {
      let update: any = null;
      let inserted: any = null;
      const finish = () => {
        if (table === "payments") {
          if (update) {
            ctx.paymentUpdates.push(update);
            return { data: null, error: null };
          }
          return { data: ctx.row, error: null };
        }
        if (table === "users") {
          return { data: [{ id: "admin-1", telegram_chat_id: "42" }], error: null };
        }
        if (table === "platform_notifications") {
          if (inserted) {
            ctx.notifications.push(inserted);
            return { data: { id: "n1" }, error: null };
          }
          return { data: null, error: null };
        }
        return { data: null, error: null };
      };
      const query: any = {
        select: () => query, eq: () => query, in: () => query, not: () => query,
        limit: () => query, order: () => query,
        update: (v: any) => { update = v; return query; },
        insert: (v: any) => { inserted = v; return query; },
        maybeSingle: async () => finish(),
        then: (resolve: any, reject: any) => Promise.resolve(finish()).then(resolve, reject),
      };
      return query;
    },
  };

  const request = async (path: string) => {
    const response = await handleClickRequest(
      new Request(`https://qa.invalid/functions/v1/click${path}`, {
        method: "GET",
        headers: { Authorization: "Bearer synthetic" },
      }),
      sb,
    );
    await Promise.all(ctx.pending);
    ctx.pending = [];
    return { status: response.status, body: await response.json() };
  };

  try {
    await test(ctx, request);
  } finally {
    await Promise.all(ctx.pending);
    // The handler caches one proxy client per secret value; close the ones
    // this test created (each test uses its own secret value).
    for (const client of new Set(ctx.clients)) client.close();
    globalThis.fetch = oldFetch;
    (globalThis as any).EdgeRuntime = runtime;
    for (const [k, v] of Object.entries(previous)) {
      v === undefined ? Deno.env.delete(k) : Deno.env.set(k, v);
    }
  }
}

const statusPath = `/status?transaction_id=${paymentId}`;

Deno.test("status check without the proxy secret calls CLICK directly, as before", () =>
  scenario(null, async (ctx, request) => {
    const res = await request(statusPath);
    assertEquals(res.status, 200);
    assertEquals(res.body.status, "pending");
    assertEquals(res.body.api_status, "click_api");
    assertEquals(ctx.clickCalls, [{ url: clickStatusUrl, proxied: false }]);
    assertEquals(ctx.notifications.length, 0);
  }));

Deno.test("status check with the proxy secret sends the CLICK call through the proxy client", () =>
  scenario(`http://schood:${proxyPassword}@127.0.0.1:3128`, async (ctx, request) => {
    ctx.clickAnswer = () => Promise.resolve(Response.json({ payment_status: 1 }));
    const res = await request(statusPath);
    assertEquals(res.status, 200);
    assertEquals(res.body.api_status, "click_api");
    assertEquals(ctx.clickCalls, [{ url: clickStatusUrl, proxied: true }]);
    assertEquals(ctx.notifications.length, 0);
  }));

Deno.test("a proxy failure leaves the payment pending and alerts operators without the secret", () =>
  scenario(`http://schood:${proxyPassword}@127.0.0.1:3129`, async (ctx, request) => {
    ctx.clickAnswer = () => Promise.reject(new TypeError("client error (Connect)"));
    const res = await request(statusPath);
    assertEquals(res.status, 200);
    assertEquals(res.body.status, "pending");
    assertEquals(res.body.api_status, "db");
    assertEquals(ctx.clickCalls.length, 1);
    assert(ctx.paymentUpdates.every((u) => u.status === "pending"));

    assertEquals(ctx.notifications.length, 1);
    const alert = ctx.notifications[0] as any;
    assertEquals(alert.type, "click_ops_merchant_api_egress_failed");
    assertEquals(alert.metadata.egress_error, "proxy_request_failed");
    assertEquals(alert.metadata.severity, "warn");
    const everything = JSON.stringify(ctx.notifications) + ctx.telegramBodies.join("");
    assert(!everything.includes(proxyPassword));
    assert(!everything.includes("127.0.0.1"));
  }));

Deno.test("a malformed proxy secret fails closed: no CLICK call, payment pending, alert sent", () =>
  scenario(`socks5://schood:${proxyPassword}@127.0.0.1:1080`, async (ctx, request) => {
    const res = await request(statusPath);
    assertEquals(res.status, 200);
    assertEquals(res.body.status, "pending");
    assertEquals(res.body.api_status, "db");
    assertEquals(ctx.clickCalls.length, 0);
    assert(ctx.paymentUpdates.every((u) => u.status === "pending"));
    assertEquals((ctx.notifications[0] as any)?.metadata?.egress_error, "proxy_misconfigured");
    assert(!JSON.stringify(ctx.notifications).includes(proxyPassword));
  }));

Deno.test("a proxy failure never turns a pending payment into paid or failed", () =>
  scenario(`http://schood:${proxyPassword}@127.0.0.1:3130`, async (ctx, request) => {
    ctx.clickAnswer = () => Promise.reject(new DOMException("timed out", "TimeoutError"));
    for (let i = 0; i < 3; i += 1) {
      const res = await request(statusPath);
      assertEquals(res.body.status, "pending");
    }
    assert(ctx.paymentUpdates.length > 0);
    assert(ctx.paymentUpdates.every((u) => u.status === "pending"));
    // Hourly de-duplication lives in the database (dedupe_key); every attempt
    // reserves under the same key.
    const keys = new Set(ctx.notifications.map((n: any) => n.dedupe_key));
    assertEquals(keys.size, 1);
    assertEquals((ctx.notifications[0] as any).metadata.egress_error, "proxy_timeout");
  }));

Deno.test("readiness reports the egress mode, never the proxy address", async () => {
  for (
    const [secret, mode] of [
      [null, "direct"],
      [`http://schood:${proxyPassword}@127.0.0.1:3131`, "proxy"],
      ["not a url", "invalid"],
    ] as const
  ) {
    await scenario(secret, async (_ctx, request) => {
      const res = await request("/readiness");
      assertEquals(res.status, 200);
      assertEquals(res.body.merchant_api_egress, mode);
      assert(!JSON.stringify(res.body).includes("127.0.0.1"));
    });
  }
});
