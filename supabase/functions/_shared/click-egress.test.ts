import {
  assert,
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  ClickEgressError,
  createClickMerchantFetch,
  planClickEgress,
} from "./click-egress.ts";
import { submitFiscalItems } from "./click-fiscalization.ts";

// ---------------------------------------------------------------------------
// A real local HTTP proxy on 127.0.0.1. It records what each client sent and
// answers forward-proxy requests itself, so nothing leaves this machine:
//   - absolute-form GET/POST (plain-HTTP target): 200 JSON {"via":"proxy"}
//   - CONNECT (HTTPS target such as api.click.uz): 403, so the tunnel fails
//   - hang mode: accepts the connection and never answers
// ---------------------------------------------------------------------------

type Seen = {
  method: string;
  target: string;
  proxyAuthorization: string | null;
  body: string;
};

const startTestProxy = (mode: "answer" | "hang" = "answer") => {
  const listener = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const port = (listener.addr as Deno.NetAddr).port;
  const seen: Seen[] = [];
  const conns = new Set<Deno.Conn>();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const handle = async (conn: Deno.Conn) => {
    conns.add(conn);
    try {
      let raw = "";
      const buf = new Uint8Array(8192);
      while (!raw.includes("\r\n\r\n")) {
        const n = await conn.read(buf);
        if (n === null) return;
        raw += decoder.decode(buf.subarray(0, n));
      }
      const [head, rest = ""] = raw.split("\r\n\r\n");
      const [requestLine, ...headerLines] = head.split("\r\n");
      const [method, target] = requestLine.split(" ");
      const headers = new Map(
        headerLines.map((line) => {
          const i = line.indexOf(":");
          return [line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim()];
        }),
      );
      let body = rest;
      const length = Number(headers.get("content-length") ?? 0);
      while (encoder.encode(body).length < length) {
        const n = await conn.read(buf);
        if (n === null) break;
        body += decoder.decode(buf.subarray(0, n));
      }
      seen.push({
        method,
        target,
        proxyAuthorization: headers.get("proxy-authorization") ?? null,
        body,
      });
      if (mode === "hang") {
        await new Promise(() => {}); // never answers; closed by stop()
      }
      if (method === "CONNECT") {
        await conn.write(
          encoder.encode("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n"),
        );
        return;
      }
      const payload = JSON.stringify({ via: "proxy", payment_status: 2, error_code: 0 });
      await conn.write(encoder.encode(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n" +
          `Content-Length: ${encoder.encode(payload).length}\r\n` +
          `Connection: close\r\n\r\n${payload}`,
      ));
    } catch {
      // connection closed by the client or by stop()
    } finally {
      conns.delete(conn);
      try {
        conn.close();
      } catch { /* already closed */ }
    }
  };

  const loop = (async () => {
    for await (const conn of listener) handle(conn);
  })().catch(() => {});

  return {
    port,
    seen,
    url: `http://127.0.0.1:${port}`,
    stop: async () => {
      listener.close();
      for (const conn of conns) {
        try {
          conn.close();
        } catch { /* already closed */ }
      }
      await loop;
    },
  };
};

const freePort = (): number => {
  const l = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const port = (l.addr as Deno.NetAddr).port;
  l.close();
  return port;
};

// Tracks the HttpClients the code under test creates so each test closes them.
const trackedClients = () => {
  const clients: Deno.HttpClient[] = [];
  return {
    createHttpClient: (options: Deno.CreateHttpClientOptions) => {
      const client = Deno.createHttpClient(options);
      clients.push(client);
      return client;
    },
    created: () => clients.length,
    closeAll: () => clients.forEach((c) => c.close()),
  };
};

// Hostnames that cannot resolve: a direct request would fail, so an answer
// proves the request went through the proxy. Tests never name api.click.uz,
// and run with --allow-net limited to 127.0.0.1 and these .invalid hosts, so
// no test can reach CLICK even if routing were broken.
const UNRESOLVABLE = "http://merchant.click.invalid/v2/merchant/payment/status/104316/1";
const HTTPS_MERCHANT = "https://api.click.invalid/v2/merchant/payment/status/104316/1";

Deno.test("egress plan: unset secret means direct, credentials never reach the label", () => {
  assertEquals(planClickEgress(undefined), { mode: "direct" });
  assertEquals(planClickEgress("   "), { mode: "direct" });

  const plan = planClickEgress("http://ops%40schood:p%3Ass@203.0.113.7:3128");
  assert(plan.mode === "proxy");
  assertEquals(plan.proxy.url, "http://203.0.113.7:3128");
  assertEquals(plan.proxy.label, "http://203.0.113.7:3128");
  assertEquals(plan.proxy.basicAuth, { username: "ops@schood", password: "p:ss" });

  const https = planClickEgress("https://proxy.example.com");
  assert(https.mode === "proxy");
  assertEquals(https.proxy.url, "https://proxy.example.com:443");
  assertEquals(https.proxy.basicAuth, undefined);
});

Deno.test("egress plan: malformed secrets are invalid, never direct", () => {
  for (
    const [raw, reason] of [
      ["not a url", "not_a_url"],
      ["socks5://203.0.113.7:1080", "unsupported_scheme"],
      ["http://203.0.113.7:3128/path", "unexpected_path"],
      ["http://203.0.113.7:3128/?x=1", "unexpected_path"],
      ["http://:secret@203.0.113.7:3128", "password_without_username"],
      ["http://user:%E0%A4%A@203.0.113.7:3128", "bad_credentials_encoding"],
    ]
  ) {
    assertEquals(planClickEgress(raw), { mode: "invalid", reason }, raw);
  }
});

Deno.test("without the secret, calls go straight to the target and no proxy client is created", async () => {
  const origin = startTestProxy(); // used here as a plain origin server
  const tracker = trackedClients();
  try {
    const merchantFetch = createClickMerchantFetch(undefined, {
      createHttpClient: tracker.createHttpClient,
    });
    assertEquals(merchantFetch.mode, "direct");
    const res = await merchantFetch(`${origin.url}/v2/merchant/payment/status/104316/1`);
    assertEquals(res.status, 200);
    await res.body?.cancel();
    assertEquals(tracker.created(), 0);
    // Origin-form request line: no proxy was involved.
    assertEquals(origin.seen.map((s) => [s.method, s.target]), [
      ["GET", "/v2/merchant/payment/status/104316/1"],
    ]);
    assertEquals(origin.seen[0].proxyAuthorization, null);
  } finally {
    tracker.closeAll();
    await origin.stop();
  }
});

Deno.test("with the secret, calls go through the proxy with basic auth", async () => {
  const proxy = startTestProxy();
  const tracker = trackedClients();
  try {
    const merchantFetch = createClickMerchantFetch(
      `http://schood:s3cret@127.0.0.1:${proxy.port}`,
      { createHttpClient: tracker.createHttpClient },
    );
    assertEquals(merchantFetch.mode, "proxy");
    assertEquals(tracker.created(), 0, "client is created lazily");

    const res = await merchantFetch(UNRESOLVABLE, {
      method: "GET",
      headers: { Auth: "1:digest:1700000000" },
    });
    assertEquals(res.status, 200);
    assertEquals((await res.json()).via, "proxy");

    // A second call reuses the same client.
    const again = await merchantFetch(UNRESOLVABLE);
    await again.body?.cancel();
    assertEquals(tracker.created(), 1);

    assertEquals(proxy.seen.length, 2);
    assertEquals(proxy.seen[0].method, "GET");
    assertEquals(proxy.seen[0].target, UNRESOLVABLE); // absolute-form = proxied
    assertEquals(proxy.seen[0].proxyAuthorization, `Basic ${btoa("schood:s3cret")}`);
  } finally {
    tracker.closeAll();
    await proxy.stop();
  }
});

Deno.test("HTTPS Merchant API calls tunnel through the proxy with CONNECT", async () => {
  const proxy = startTestProxy(); // refuses CONNECT, so nothing reaches CLICK
  const tracker = trackedClients();
  try {
    const merchantFetch = createClickMerchantFetch(
      `http://schood:s3cret@127.0.0.1:${proxy.port}`,
      { createHttpClient: tracker.createHttpClient },
    );
    const error = await assertRejects(
      () => merchantFetch(HTTPS_MERCHANT),
      ClickEgressError,
    );
    assertEquals(error.code, "proxy_request_failed");
    assert(!error.message.includes("s3cret"));
    assertEquals(proxy.seen.map((s) => [s.method, s.target]), [
      ["CONNECT", "api.click.invalid:443"],
    ]);
    assertEquals(proxy.seen[0].proxyAuthorization, `Basic ${btoa("schood:s3cret")}`);
  } finally {
    tracker.closeAll();
    await proxy.stop();
  }
});

Deno.test("an unreachable proxy fails as ClickEgressError without leaking credentials", async () => {
  const tracker = trackedClients();
  try {
    const merchantFetch = createClickMerchantFetch(
      `http://schood:s3cret@127.0.0.1:${freePort()}`,
      { createHttpClient: tracker.createHttpClient },
    );
    const error = await assertRejects(
      () => merchantFetch(UNRESOLVABLE),
      ClickEgressError,
    );
    assertEquals(error.code, "proxy_request_failed");
    assert(!error.message.includes("s3cret"));
    assert(!error.message.includes("schood:"));
  } finally {
    tracker.closeAll();
  }
});

Deno.test("a proxy that never answers times out as proxy_timeout", async () => {
  const proxy = startTestProxy("hang");
  const tracker = trackedClients();
  try {
    const merchantFetch = createClickMerchantFetch(proxy.url, {
      createHttpClient: tracker.createHttpClient,
      timeoutMs: 200,
    });
    const error = await assertRejects(
      () => merchantFetch(UNRESOLVABLE),
      ClickEgressError,
    );
    assertEquals(error.code, "proxy_timeout");
  } finally {
    tracker.closeAll();
    await proxy.stop();
  }
});

Deno.test("an invalid secret fails closed with no network request at all", async () => {
  let calls = 0;
  const merchantFetch = createClickMerchantFetch("socks5://127.0.0.1:1080", {
    fetchImpl: (() => {
      calls += 1;
      return Promise.resolve(new Response("{}"));
    }) as typeof fetch,
  });
  assertEquals(merchantFetch.mode, "invalid");
  const error = await assertRejects(
    () => merchantFetch(HTTPS_MERCHANT),
    ClickEgressError,
  );
  assertEquals(error.code, "proxy_misconfigured");
  assertEquals(calls, 0);
});

Deno.test("fiscal submit_items goes through the proxy when given the egress fetch", async () => {
  const proxy = startTestProxy();
  const tracker = trackedClients();
  const egress = createClickMerchantFetch(`http://schood:s3cret@127.0.0.1:${proxy.port}`, {
    createHttpClient: tracker.createHttpClient,
  });
  try {
    const result = await submitFiscalItems({
      authHeader: "1:digest:1700000000",
      serviceId: "104316",
      clickTransId: "123456",
      items: [{
        Name: "IELTS Practice (1 шт.)",
        SPIC: "10305008002000000",
        PackageCode: "1500596",
        Price: 100000,
        Amount: 1,
        VAT: 0,
        VATPercent: 0,
        CommissionInfo: { TIN: "123456789" },
      }],
      // Same egress fetch, with CLICK's host swapped for an unresolvable one
      // so this test can never reach CLICK.
      fetchImpl: (url: string, init?: RequestInit) =>
        egress(url.replace("https://api.click.uz/", "https://api.click.invalid/"), init),
    });
    // The test proxy cannot tunnel to CLICK, so the HTTPS call fails at the
    // proxy: proof it was sent there rather than directly.
    assertEquals(result.ok, false);
  } catch (error) {
    assert(error instanceof ClickEgressError);
  } finally {
    tracker.closeAll();
    await proxy.stop();
  }
  assertEquals(proxy.seen.map((s) => [s.method, s.target]), [
    ["CONNECT", "api.click.invalid:443"],
  ]);
});
