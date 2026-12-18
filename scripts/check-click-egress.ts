// Checks the static-IP proxy for outgoing CLICK Merchant API calls.
//
//   npm run check:click-egress
//
// Reads CLICK_EGRESS_PROXY_URL, CLICK_SERVICE_ID, CLICK_MERCHANT_USER_ID and
// CLICK_SECRET_KEY from the gitignored .click-production.env (or from the
// environment), then, through the proxy, using the same code as the `click`
// Edge Function:
//   1. asks api.ipify.org which public IP the request came from: that is the
//      IP CLICK sees;
//   2. makes one read-only Merchant API call, payment/status for payment id 1
//      (no such Schood payment), and prints CLICK's answer.
// Nothing is written anywhere, no payment is touched, and no secret value,
// proxy credential or Auth header is printed.

import {
  ClickEgressError,
  createClickMerchantFetch,
  planClickEgress,
} from "../supabase/functions/_shared/click-egress.ts";

const ENV_FILE = Deno.args.find((a) => a.startsWith("--env-file="))
  ?.slice("--env-file=".length) ?? ".click-production.env";
const DOCUMENTED_STATIC_IP = "89.168.67.25";
const NAMES = [
  "CLICK_EGRESS_PROXY_URL",
  "CLICK_SERVICE_ID",
  "CLICK_MERCHANT_USER_ID",
  "CLICK_SECRET_KEY",
] as const;

const readEnvFile = async (): Promise<Record<string, string>> => {
  try {
    const text = await Deno.readTextFile(ENV_FILE);
    const values: Record<string, string> = {};
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
    return values;
  } catch {
    return {};
  }
};

const fileValues = await readEnvFile();
const config = Object.fromEntries(
  NAMES.map((name) => {
    let value = fileValues[name] ?? "";
    if (!value) {
      try {
        value = Deno.env.get(name) ?? "";
      } catch {
        value = "";
      }
    }
    return [name, value.trim()];
  }),
) as Record<(typeof NAMES)[number], string>;

// Everything printed passes through redact(), so a secret echoed back by a
// server still never reaches the terminal.
const secrets = new Set<string>();
const addSecret = (value: string) => {
  if (value && value.length >= 3) secrets.add(value);
};
addSecret(config.CLICK_SECRET_KEY);
addSecret(config.CLICK_EGRESS_PROXY_URL);
try {
  const parsed = new URL(config.CLICK_EGRESS_PROXY_URL);
  addSecret(decodeURIComponent(parsed.password));
  addSecret(decodeURIComponent(parsed.username));
} catch { /* reported below */ }

const redact = (text: string): string => {
  let out = text;
  for (const secret of secrets) out = out.split(secret).join("[redacted]");
  return out;
};
const say = (line: string) => console.log(redact(line));

let failed = false;
const fail = (line: string) => {
  failed = true;
  say(`FAIL ${line}`);
};

say(`Reading ${ENV_FILE} (values are not printed).`);
const missing = NAMES.filter((name) => !config[name]);
if (missing.length) {
  fail(`missing: ${missing.join(", ")}`);
  say(
    `Add them to ${ENV_FILE}. CLICK_EGRESS_PROXY_URL looks like http://user:password@proxy-host:port`,
  );
  Deno.exit(1);
}

const plan = planClickEgress(config.CLICK_EGRESS_PROXY_URL);
if (plan.mode !== "proxy") {
  fail(
    `CLICK_EGRESS_PROXY_URL is not usable (${
      plan.mode === "invalid" ? plan.reason : "empty"
    }). Expected http://user:password@proxy-host:port`,
  );
  Deno.exit(1);
}
say(
  `Proxy: ${plan.proxy.label} (${
    plan.proxy.basicAuth ? "with" : "without"
  } a username and password)`,
);

const merchantFetch = createClickMerchantFetch(config.CLICK_EGRESS_PROXY_URL);
const describe = (error: unknown): string =>
  error instanceof ClickEgressError
    ? `${error.code}: ${error.message}`
    : error instanceof Error
    ? error.message
    : String(error);

// 1. Which IP does the outside world (and so CLICK) see?
let egressIp: string | null = null;
try {
  const res = await merchantFetch("https://api.ipify.org?format=json");
  const body = await res.json().catch(() => ({}));
  egressIp = typeof body?.ip === "string" ? body.ip : null;
  if (!res.ok || !egressIp) {
    fail(`IP check through the proxy answered HTTP ${res.status}`);
  } else {
    say(`PASS IP seen through the proxy: ${egressIp}`);
    say(
      egressIp === DOCUMENTED_STATIC_IP
        ? `     This is the documented Schood static IP (${DOCUMENTED_STATIC_IP}).`
        : `     Note: the documented static IP is ${DOCUMENTED_STATIC_IP}. Make sure CLICK whitelisted ${egressIp}.`,
    );
  }
} catch (error) {
  fail(`IP check through the proxy failed (${describe(error)})`);
}

// 2. One read-only Merchant API call through the proxy.
const sha1Hex = async (message: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-1",
    new TextEncoder().encode(message),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};
const timestamp = Math.floor(Date.now() / 1000).toString();
const digest = await sha1Hex(`${timestamp}${config.CLICK_SECRET_KEY}`);
addSecret(digest);
const authHeader = `${config.CLICK_MERCHANT_USER_ID}:${digest}:${timestamp}`;
addSecret(authHeader);

try {
  const res = await merchantFetch(
    `https://api.click.uz/v2/merchant/payment/status/${
      encodeURIComponent(config.CLICK_SERVICE_ID)
    }/1`,
    {
      method: "GET",
      headers: { Auth: authHeader, Accept: "application/json" },
    },
  );
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch { /* not JSON */ }
  const code = body?.error_code ?? "(none)";
  const note = String(body?.error_note ?? text ?? "").slice(0, 300);
  say(`PASS CLICK answered through the proxy: HTTP ${res.status}`);
  say(`     error_code: ${code}`);
  say(`     error_note: ${note || "(empty)"}`);
  say(
    "     Payment id 1 does not exist, so a 'not found' style answer means CLICK accepted this IP and the credentials.",
  );
  say(
    `     An access, IP or authorization error means CLICK has not accepted${
      egressIp ? ` ${egressIp}` : " this IP"
    } yet, or the merchant credentials are wrong.`,
  );
} catch (error) {
  fail(`CLICK Merchant API call through the proxy failed (${describe(error)})`);
}

Deno.exit(failed ? 1 : 0);
