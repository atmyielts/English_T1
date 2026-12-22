// Noeos's AI for people signed in to Schood. The jobs, their instructions and the checks of what comes back are in
// packages/noeos-ai. This file holds who may ask, how often, and which models answer.
//
// It is served by the feedback-engine function (/functions/v1/feedback-engine/noeos), because production has 100
// functions and that is the most the present plan allows. docs/architecture/backend-order.md says when it moves out.
//
// Cost: only free models answer unless NOEOS_AI_ALLOW_PAID is "true" (NOEOS_AI_MODELS then names them). Free capacity is
// shared by all of Schood, so NOEOS_AI_DAILY caps what Noeos takes of it in a day; 0 switches it off. Nothing people
// send is stored or logged.
import { answerOf, FREE_MODELS, isFree, isJob, type Lang, Refused, requestFor } from "../../../packages/noeos-ai/src/jobs.ts";

export type NoeosAiDeps = {
  user: (req: Request) => Promise<string | null>;
  /** What their plan gives them in a day (public.noeos_ai_day). */
  share: (user: string) => Promise<{ tier: string; day: number }>;
  /** One more call for this name in this window; not ok when there are none left. */
  take: (bucket: string, limit: number, seconds: number) => Promise<{ ok: boolean; remaining?: number }>;
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
  log?: (line: Record<string, unknown>) => void;
};
/** When the plan cannot be read, nobody who paid is sent away: they get this much. */
export const EACH_DAY = 15;
/** The part of a day that those people may use together; the rest is kept for plans that could be read. */
export const FREE_PART = 0.6;
const DAY = 86_400, MOST = 2_200_000;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors },
  });
const whole = (value: string | undefined, or: number) => {
  const n = Number(value);
  return value?.trim() && Number.isInteger(n) && n >= 0 && n <= 1_000_000 ? n : or;
};

export function modelsFor(env: (name: string) => string | undefined): string[] {
  const named = (env("NOEOS_AI_MODELS") ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  const all = named.length ? named : [env("OPENROUTER_MODEL")?.trim() ?? "", ...FREE_MODELS];
  const paid = env("NOEOS_AI_ALLOW_PAID") === "true" && named.length > 0;
  const allowed = [...new Set(all)].filter((m) => m && (paid || isFree(m)));
  return (allowed.length ? allowed : FREE_MODELS).slice(0, 3);
}

async function sentBody(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > MOST) return null;
  const text = await req.text();
  if (text.length > MOST) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export const createNoeosAi = (deps: NoeosAiDeps) => async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { code: "method" });
  const log = deps.log ?? (() => undefined);
  try {
    const user = await deps.user(req);
    if (!user) return json(401, { code: "sign_in" });
    const sent = await sentBody(req);
    if (!sent || !isJob(sent.job)) return json(400, { code: "bad_input" });
    const lang: Lang = sent.lang === "ru" || sent.lang === "uz" ? sent.lang : "en";
    const key = deps.env("OPENROUTER_API_KEY"), daily = whole(deps.env("NOEOS_AI_DAILY"), 400);
    if (!key || !daily) return json(503, { code: "off" });
    // What is asked must make sense before it counts.
    const { x, body: ask } = requestFor(sent.job, sent.input, lang, modelsFor(deps.env));
    if (!(await deps.take(`noeos-ai:minute:${user}`, 12, 60)).ok) return json(429, { code: "slow" });
    const share = await deps.share(user).catch((cause) => {
      log({ event: "noeos_ai_share", why: cause instanceof Error ? cause.message.slice(0, 200) : "unknown" });
      return { tier: "free", day: EACH_DAY };
    });
    if (share.day < 1) return json(402, { code: "plan" });
    const mine = await deps.take(`noeos-ai:day:${user}`, share.day, DAY);
    if (!mine.ok) return json(429, { code: "day" });
    const base = (deps.env("OPENROUTER_BASE_URL") ?? "https://openrouter.ai/api/v1").replace(/\/+$/, "");
    const until = Date.now() + 55_000;
    let last = "failed";
    for (let go = 0; go < 2; go++) {
      const left = until - Date.now();
      if (left < 6_000) break;
      if (share.tier === "free" && !(await deps.take("noeos-ai:day:free", Math.ceil(daily * FREE_PART), DAY)).ok) {
        return json(503, { code: "busy" });
      }
      if (!(await deps.take("noeos-ai:day:all", daily, DAY)).ok) return json(503, { code: "busy" });
      try {
        const answer = await deps.fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://noeos.schood.online",
            "X-Title": "Noeos",
          },
          body: JSON.stringify(ask),
          signal: AbortSignal.timeout(Math.min(left, 40_000)),
        });
        if (!answer.ok) {
          last = answer.status === 429 ? "busy" : "failed";
          log({ event: "noeos_ai_provider", job: sent.job, status: answer.status });
          await answer.body?.cancel().catch(() => undefined);
          // A provider that is full, or that refuses the request, says the same a second later.
          if (answer.status < 500) break;
          continue;
        }
        return json(200, { result: answerOf(sent.job, x, await answer.json()), left: mine.remaining ?? null });
      } catch (cause) {
        last = "failed";
        log({
          event: "noeos_ai_reply",
          job: sent.job,
          go,
          why: cause instanceof Refused ? cause.message : cause instanceof Error ? cause.name : "unknown",
        });
      }
    }
    return json(503, { code: last });
  } catch (cause) {
    if (cause instanceof Refused) return json(400, { code: cause.code });
    log({ event: "noeos_ai_error", why: cause instanceof Error ? cause.message.slice(0, 200) : "unknown" });
    return json(500, { code: "failed" });
  }
};
