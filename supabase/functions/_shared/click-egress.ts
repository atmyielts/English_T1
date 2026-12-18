// ---------------------------------------------------------------------------
// Outgoing CLICK Merchant API egress
// ---------------------------------------------------------------------------
//
// CLICK accepts Merchant API calls (payment/status, ofd_data/submit_items)
// only from one whitelisted IPv4 address. Supabase Edge Functions have no
// fixed egress IP, so when the optional secret CLICK_EGRESS_PROXY_URL is set
// these calls are sent through the operator's static-IP HTTP(S) proxy:
//
//   CLICK_EGRESS_PROXY_URL=http://user:password@proxy-host:port
//
// Without the secret every call is a plain `fetch`, exactly as before.
// With a malformed secret calls fail closed: they never fall back to a direct
// request, so a typo cannot silently send traffic from an unlisted address.
// A failed proxy request throws ClickEgressError; callers treat that as "no
// answer from CLICK" and leave the payment state unchanged.
//
// CLICK's incoming Prepare/Complete callback is not affected by this module.
// ---------------------------------------------------------------------------

export const CLICK_EGRESS_PROXY_ENV = "CLICK_EGRESS_PROXY_URL";

const DEFAULT_PROXY_TIMEOUT_MS = 15_000;

export type ClickEgressProxy = {
  /** Proxy origin without credentials, e.g. http://203.0.113.7:3128. */
  url: string;
  basicAuth?: { username: string; password: string };
  /** Safe to log: scheme, host and port only. */
  label: string;
};

export type ClickEgressPlan =
  | { mode: "direct" }
  | { mode: "proxy"; proxy: ClickEgressProxy }
  | { mode: "invalid"; reason: string };

export type ClickEgressErrorCode =
  | "proxy_misconfigured"
  | "proxy_request_failed"
  | "proxy_timeout";

export class ClickEgressError extends Error {
  readonly code: ClickEgressErrorCode;
  constructor(code: ClickEgressErrorCode, message: string) {
    super(message);
    this.name = "ClickEgressError";
    this.code = code;
  }
}

/** Parses the secret without ever returning or logging its credentials. */
export const planClickEgress = (
  raw: string | null | undefined,
): ClickEgressPlan => {
  const value = String(raw ?? "").trim();
  if (!value) return { mode: "direct" };

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { mode: "invalid", reason: "not_a_url" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { mode: "invalid", reason: "unsupported_scheme" };
  }
  if (!parsed.hostname) return { mode: "invalid", reason: "missing_host" };
  if ((parsed.pathname && parsed.pathname !== "/") || parsed.search || parsed.hash) {
    return { mode: "invalid", reason: "unexpected_path" };
  }

  let username = "";
  let password = "";
  try {
    username = decodeURIComponent(parsed.username);
    password = decodeURIComponent(parsed.password);
  } catch {
    return { mode: "invalid", reason: "bad_credentials_encoding" };
  }
  if (password && !username) {
    return { mode: "invalid", reason: "password_without_username" };
  }

  const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
  const origin = `${parsed.protocol}//${parsed.hostname}:${port}`;
  return {
    mode: "proxy",
    proxy: {
      url: origin,
      basicAuth: username ? { username, password } : undefined,
      label: origin,
    },
  };
};

export type ClickMerchantFetch = ((
  url: string,
  init?: RequestInit,
) => Promise<Response>) & { readonly mode: ClickEgressPlan["mode"] };

type HttpClientLike = { close(): void };

export type ClickEgressDeps = {
  /** Defaults to the global fetch, looked up at call time. */
  fetchImpl?: typeof fetch;
  /** Defaults to Deno.createHttpClient. */
  createHttpClient?: (options: {
    proxy: { url: string; basicAuth?: { username: string; password: string } };
  }) => HttpClientLike;
  /** Applies to proxied requests only. */
  timeoutMs?: number;
};

const withMode = (
  fn: (url: string, init?: RequestInit) => Promise<Response>,
  mode: ClickEgressPlan["mode"],
): ClickMerchantFetch => Object.assign(fn, { mode }) as ClickMerchantFetch;

const isTimeout = (error: unknown): boolean =>
  error instanceof DOMException &&
  (error.name === "TimeoutError" || error.name === "AbortError");

/**
 * Returns the fetch to use for CLICK Merchant API calls. The proxy client is
 * created lazily on first use, so building the fetch never opens a socket.
 */
export const createClickMerchantFetch = (
  raw: string | null | undefined,
  deps: ClickEgressDeps = {},
): ClickMerchantFetch => {
  const baseFetch = (): typeof fetch => deps.fetchImpl ?? globalThis.fetch;
  const plan = planClickEgress(raw);

  if (plan.mode === "direct") {
    return withMode((url, init) => baseFetch()(url, init), "direct");
  }

  if (plan.mode === "invalid") {
    return withMode(() =>
      Promise.reject(
        new ClickEgressError(
          "proxy_misconfigured",
          `${CLICK_EGRESS_PROXY_ENV} is set but invalid (${plan.reason})`,
        ),
      ), "invalid");
  }

  const { proxy } = plan;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_PROXY_TIMEOUT_MS;
  let client: HttpClientLike | null = null;
  const getClient = (): HttpClientLike => {
    if (client) return client;
    const create = deps.createHttpClient ??
      ((options) => Deno.createHttpClient(options));
    client = create({
      proxy: proxy.basicAuth
        ? { url: proxy.url, basicAuth: proxy.basicAuth }
        : { url: proxy.url },
    });
    return client;
  };

  return withMode(async (url, init = {}) => {
    let httpClient: HttpClientLike;
    try {
      httpClient = getClient();
    } catch {
      throw new ClickEgressError(
        "proxy_misconfigured",
        `CLICK egress proxy client could not be created for ${proxy.label}`,
      );
    }
    try {
      return await baseFetch()(url, {
        ...init,
        signal: init.signal ?? AbortSignal.timeout(timeoutMs),
        client: httpClient,
      } as RequestInit);
    } catch (error) {
      // Deliberately drop the underlying message: it is never needed to act
      // and keeps any proxy detail out of logs and alerts.
      if (isTimeout(error)) {
        throw new ClickEgressError(
          "proxy_timeout",
          `CLICK request via ${proxy.label} timed out`,
        );
      }
      throw new ClickEgressError(
        "proxy_request_failed",
        `CLICK request via ${proxy.label} failed`,
      );
    }
  }, "proxy");
};

let cached: { raw: string; fetch: ClickMerchantFetch } | null = null;

/**
 * Per-isolate cached variant for Edge Function handlers: one proxy client is
 * reused across requests until the secret value changes.
 */
export const clickMerchantFetchFor = (
  raw: string | null | undefined,
): ClickMerchantFetch => {
  const key = String(raw ?? "");
  if (cached && cached.raw === key) return cached.fetch;
  cached = { raw: key, fetch: createClickMerchantFetch(key) };
  return cached.fetch;
};
