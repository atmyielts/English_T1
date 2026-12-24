// Tribute, the second way to pay beside Click. It lives in the retired TsPay function because the project is at its
// limit of 100 functions. Tribute's documentation: wiki.tribute.tg/for-content-creators/api-documentation/webhooks
export type TributeDeps = {
  apiKey: string | null;
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
  userIdFor: (token: string) => Promise<string | null>;
  log?: (event: string, detail: Record<string, unknown>) => void;
};

const headers: Record<string, string> = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY = 64 * 1024;

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
};

// Tribute's page says HMAC-SHA256 of the body with the API key, but not how the result is written. Both usual
// spellings, hexadecimal and base64, are read; each must decode to the same 32 bytes.
const readSignature = (value: string): Uint8Array | null => {
  const text = value.trim().replace(/^sha256=/i, "");
  if (/^[0-9a-f]{64}$/i.test(text)) return Uint8Array.from(text.match(/../g)!, (pair) => parseInt(pair, 16));
  if (!/^[A-Za-z0-9+/_-]{43}=?$/.test(text)) return null;
  try {
    return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/").replace(/=$/, "") + "="), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};

export const signatureIsValid = async (body: Uint8Array<ArrayBuffer>, signature: string | null, apiKey: string): Promise<boolean> => {
  const given = signature ? readSignature(signature) : null;
  if (!given) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(apiKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return sameBytes(new Uint8Array(await crypto.subtle.sign("HMAC", key, body)), given);
};

const whole = (value: unknown): number | null => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
const words = (value: unknown, max: number): string | null => typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;

export const readPurchase = (payload: unknown): Record<string, unknown> | null => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const p = payload as Record<string, unknown>;
  const purchase = whole(p.purchase_id), product = whole(p.product_id), amount = whole(p.amount), currency = words(p.currency, 8);
  if (!purchase || !product || amount === null || amount > 2_000_000_000 || !currency) return null;
  const at = words(p.purchase_created_at, 40);
  return {
    purchase_id: purchase, product_id: product, amount, currency: currency.toUpperCase(), transaction_id: whole(p.transaction_id),
    telegram_user_id: whole(p.telegram_user_id) ? String(p.telegram_user_id) : null, email: words(p.email, 320),
    purchased_at: at && Number.isFinite(Date.parse(at)) ? at : null,
  };
};

const webhook = async (req: Request, deps: TributeDeps): Promise<Response> => {
  if (!deps.apiKey) return reply(503, { error: "Tribute is not connected yet" });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return reply(413, { error: "Too large" });
  const body = new Uint8Array(await req.arrayBuffer());
  if (body.length > MAX_BODY) return reply(413, { error: "Too large" });
  if (!await signatureIsValid(body, req.headers.get("trbt-signature"), deps.apiKey)) return reply(401, { error: "Invalid signature" });

  const text = new TextDecoder().decode(body);
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(text);
  } catch {
    return reply(400, { error: "Invalid JSON" });
  }
  const name = String(event?.name ?? "");
  const call = name === "new_digital_product" || name === "new_digital_product_email" ? "tribute_record"
    : name === "digital_product_refunded" ? "tribute_refund" : null;
  // Donations, channel subscriptions and raffles are not Schood plans.
  if (!call) return reply(200, { ok: true, ignored: true });
  const purchase = readPurchase(event.payload);
  if (!purchase) return reply(400, { error: "Invalid purchase" });

  // The same Tribute account sells for the owner's other services. Their payments wait in a mailbox and are not Schood's.
  const post = await deps.rpc("tribute_mailbox_put", { p_event_name: name, p_product_id: purchase.product_id, p_purchase_id: purchase.purchase_id, p_body: text });
  if (post.error) {
    deps.log?.("tribute_mailbox_failed", { name, purchase_id: purchase.purchase_id, error: post.error.message });
    return reply(500, { error: "Try again" });
  }
  if (post.data === true) {
    deps.log?.("tribute_mailbox_stored", { name, purchase_id: purchase.purchase_id });
    return reply(200, { ok: true, state: "stored" });
  }

  const { data, error } = await deps.rpc(call, { p_purchase: purchase });
  if (error) {
    // Tribute repeats anything that is not a success, so nothing is lost.
    deps.log?.("tribute_payment_failed", { name, purchase_id: purchase.purchase_id, error: error.message });
    return reply(500, { error: "Try again" });
  }
  deps.log?.("tribute_payment", { name, purchase_id: purchase.purchase_id, state: data });
  return reply(200, { ok: true, state: data });
};

const checkout = async (req: Request, url: URL, deps: TributeDeps): Promise<Response> => {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const userId = token ? await deps.userIdFor(token) : null;
  if (!userId) return reply(401, { error: "Unauthorized" });
  const planId = url.searchParams.get("plan_id") ?? "";
  if (!UUID.test(planId)) return reply(400, { error: "A valid plan_id is required" });
  const { data, error } = await deps.rpc("tribute_checkout", { p_user_id: userId, p_plan_id: planId });
  if (error || !data || typeof data !== "object") return reply(503, { error: "Tribute is unavailable right now" });
  const offer = data as Record<string, unknown>;
  // Never send a buyer away to pay while Schood could not hear about the payment.
  return reply(200, deps.apiKey ? offer : { offered: false, last_paid_at: offer.last_paid_at ?? null });
};

const MAX_DONE = 200;

// Another of the owner's services collects its payments here. It cannot be called from outside, so it asks.
const outbox = async (req: Request, deps: TributeDeps): Promise<Response> => {
  const key = req.headers.get("authorization")?.match(/^Bearer ([\x21-\x7e]{32,200})$/i)?.[1];
  if (!key) return reply(401, { error: "Unauthorized" });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return reply(413, { error: "Too large" });
  let done: unknown;
  try {
    done = raw.trim() ? JSON.parse(raw)?.done ?? [] : [];
  } catch {
    return reply(400, { error: "Invalid JSON" });
  }
  if (!Array.isArray(done) || done.length > MAX_DONE || !done.every((id) => whole(id))) return reply(400, { error: "done must be a list of event ids" });
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  const fingerprint = [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
  const { data, error } = await deps.rpc("tribute_mailbox_collect", { p_key_sha256: fingerprint, p_done: done });
  if (error) {
    deps.log?.("tribute_outbox_failed", { error: error.message });
    return reply(503, { error: "Try again" });
  }
  return Array.isArray(data) ? reply(200, { events: data }) : reply(401, { error: "Unauthorized" });
};

export const handleTribute = async (req: Request, deps: TributeDeps): Promise<Response> => {
  const url = new URL(req.url);
  if (url.pathname.endsWith("/tribute/webhook")) return req.method === "POST" ? await webhook(req, deps) : reply(405, { error: "POST only" });
  if (url.pathname.endsWith("/tribute/checkout")) return req.method === "GET" ? await checkout(req, url, deps) : reply(405, { error: "GET only" });
  if (url.pathname.endsWith("/tribute/outbox")) return req.method === "POST" ? await outbox(req, deps) : reply(405, { error: "POST only" });
  return reply(404, { error: "Not found" });
};
