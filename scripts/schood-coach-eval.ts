// Tries Schood Coach on the topics in scripts/schood-coach-eval/topics.ts and reports which
// rules each answer keeps (checks.ts). Every message goes through the real worker and the
// real coach code over memory stores and a fake Telegram: no database, no Schood account.
//
// Offline (default), with the hand-written answers. No network, no keys:
//   deno run --no-lock --allow-read --allow-env scripts/schood-coach-eval.ts [--show] [--only chess,python]
//
// Live, by hand only, with a real model on any OpenAI-compatible https address. It makes
// about 45 paid or rate-limited calls and sends only the made-up messages in topics.ts:
//   SCHOOD_COACH_EVAL_BASE_URL=<https://…/v1> SCHOOD_COACH_EVAL_KEY=<key> SCHOOD_COACH_EVAL_MODEL=<model id> \
//     deno run --no-lock --allow-net --allow-read --allow-env scripts/schood-coach-eval.ts --live \
//     [--only chess] [--pause 4] [--price 0.10,0.40] [--show]
// --pause: seconds between calls, for free models with a limit a minute. --price: US dollars
// per million input and output tokens, to print what a lesson costs. --show prints every
// answer, so a person can read whether the teaching is good: the checks cannot tell that.
import { costUsd, estimateTokens } from '../packages/ai-core/src/mod.ts';
import { SEED_REGISTRY } from '../supabase/functions/schood-ai/memory-repository.ts';
import { failures, run, written, type Model } from './schood-coach-eval/run.ts';
import { TOPICS } from './schood-coach-eval/topics.ts';

const value = (name: string) => { const at = Deno.args.indexOf(`--${name}`); return at < 0 ? undefined : Deno.args[at + 1]; };
const live = Deno.args.includes('--live'), show = Deno.args.includes('--show'), only = value('only')?.split(',');
const chosen = TOPICS.filter((topic) => !only || only.includes(topic.id));
if (!chosen.length) { console.error(`Unknown topic. There are: ${TOPICS.map((topic) => topic.id).join(', ')}`); Deno.exit(2); }

const used = { calls: 0, input: 0, output: 0, counted: true };
const sizeOf = (messages: { content: unknown }[]) => estimateTokens(messages.reduce((sum, message) => sum + (typeof message.content === 'string' ? message.content : JSON.stringify(message.content)).length, 0));

function liveModel(): Model {
  const base = Deno.env.get('SCHOOD_COACH_EVAL_BASE_URL')?.replace(/\/+$/, ''), key = Deno.env.get('SCHOOD_COACH_EVAL_KEY'), model = Deno.env.get('SCHOOD_COACH_EVAL_MODEL');
  if (!base?.startsWith('https://') || !key || !model) { console.error('--live needs SCHOOD_COACH_EVAL_BASE_URL (https), SCHOOD_COACH_EVAL_KEY and SCHOOD_COACH_EVAL_MODEL.'); Deno.exit(2); }
  const pause = Number(value('pause') ?? '0') * 1000;
  return async (_topic, _at, messages) => {
    if (pause && used.calls) await new Promise((resolve) => setTimeout(resolve, pause));
    used.calls += 1;
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90_000),
      body: JSON.stringify({ model, messages, max_tokens: 1800, temperature: 0.4, response_format: { type: 'json_object' } }),
    });
    if (!response.ok) { console.error(`  the model answered ${response.status}`); throw new Error(`model ${response.status}`); }
    const body = await response.json(), text = String(body.choices?.[0]?.message?.content ?? '');
    if (!body.usage) used.counted = false;
    used.input += body.usage?.prompt_tokens ?? sizeOf(messages);
    used.output += body.usage?.completion_tokens ?? estimateTokens(text.length);
    return text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '');
  };
}
const offline: Model = (topic, at) => written(topic, at, []);

const model = live ? liveModel() : offline;
let broken = 0, answers = 0;
for (const topic of chosen) {
  const says = live ? topic.says : topic.says.slice(0, topic.replies.length);
  const result = await run({ ...topic, says }, async (entry, at, messages) => {
    const text = await model(entry, at, messages);
    if (!live) { used.calls += 1; used.counted = false; used.input += sizeOf(messages); used.output += estimateTokens(text.length); }
    return text;
  });
  const wrong = failures(result);
  answers += result.turns.length;
  if (wrong.length) broken += 1;
  console.log(`${wrong.length ? 'BROKEN' : 'ok    '} ${topic.lang} ${topic.kind.padEnd(9)} ${topic.id}`);
  for (const entry of wrong) console.log(`         message ${entry.at + 1}, ${entry.check}: ${entry.detail}`);
  if (show) for (const turn of result.turns) console.log(`\n  > ${turn.said}\n\n${turn.sent.join('\n\n').replace(/^/gm, '    ')}\n`);
}

console.log(`\n${chosen.length - broken} of ${chosen.length} topics keep every rule (${answers} answers, ${used.calls} model calls).`);
if (!live) console.log('The answers are hand-written: this proves the coach\'s code and the checks, not how well a model teaches.');
const input = Math.round(used.input / Math.max(1, used.calls)), output = Math.round(used.output / Math.max(1, used.calls));
console.log(`One model call: about ${input} input and ${output} output tokens${used.counted ? '' : ' (estimated from length; Uzbek and Russian may use more)'}. A lesson of 10 messages is about 10 to 13 calls.`);
const price = value('price')?.split(',').map(Number);
const cost = (name: string, model: Parameters<typeof costUsd>[0]) => console.log(`  ${name}: $${(costUsd(model, input, output) * 12).toFixed(4)} for 12 calls`);
if (price?.length === 2 && price.every((entry) => entry >= 0)) cost('at --price', { inputUsdPerMTok: price[0], outputUsdPerMTok: price[1] });
else if (!live) for (const entry of SEED_REGISTRY.models.filter((entry) => entry.capabilities.includes('chat'))) cost(`${entry.displayName}, the only model with a price in the repo`, entry);
if (broken) Deno.exit(1);
