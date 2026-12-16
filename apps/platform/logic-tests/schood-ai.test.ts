import { assertEquals } from 'jsr:@std/assert@1';
import { isSchoodAi, isSchoodAiOneOff, schoodAiRedirectUrl, withPaymentReference } from '../src/lib/schoodAi.ts';

const ai = (metadata: Record<string, unknown>) => ({ metadata: { service: 'schood-ai', ...metadata } });
const DONE = 'https://ai.schood.online/pricing/done?plan=schood-ai-gift-plus-30';
const PAYMENT = '0b3c9d5e-8a51-4c7e-9a53-0f3a5e0b7d11';

// Metadata shapes from supabase/migrations/20261030500000_schood_ai_pricing.sql.
Deno.test('credit packs, gifts, sittings and team orders are one-off; timed plans and passes are not', () => {
  for (const product of [
    { sale_kind: 'credits', consumable: true }, { sale_kind: 'gift', consumable: true },
    { sale_kind: 'certificate', consumable: true }, { sale_kind: 'coach_team' },
  ]) assertEquals(isSchoodAiOneOff(ai(product)), true, JSON.stringify(product));
  for (const terms of [
    { credits: 1000 }, { gift_plan: 'plus', gift_days: 30 }, { gift_credits: 1000 }, { sittings: 1 }, { seats: 5, per_seat_amount: 39000 },
  ]) assertEquals(isSchoodAiOneOff(ai({ ai: terms })), true, JSON.stringify(terms));
  for (const timed of [
    { sale_kind: 'plan' }, { sale_kind: 'coach_pass' }, { ai: { plan: 'plus', monthly_credits: 1500 } },
    { ai: { plan: 'family' } }, { ai: { coach: 'B1' } }, { ai: { plan: 'centre', teacher_seats: 5, students: 100 } },
  ]) assertEquals(isSchoodAiOneOff(ai(timed)), false, JSON.stringify(timed));
});

Deno.test('nothing outside Schood AI is touched', () => {
  for (const item of [null, undefined, {}, { metadata: null }, { metadata: [] }, { metadata: { slug: 'ielts-complete' } }, { metadata: { service: 'ielts', consumable: true, ai: { credits: 5 } } }]) {
    assertEquals(isSchoodAi(item), false);
    assertEquals(isSchoodAiOneOff(item), false);
    assertEquals(schoodAiRedirectUrl(item, DONE), null);
  }
});

Deno.test('only an external https *.schood.online address is sent to Click', () => {
  const plan = ai({ ai: { gift_plan: 'plus' } });
  assertEquals(schoodAiRedirectUrl(plan, DONE), DONE);
  for (const target of ['/account', '/start/result', 'http://ai.schood.online/pricing/done', 'https://schood.online/account', 'https://evilschood.online/', 'https://ai.schood.online.evil.test/', 'http://127.0.0.1:4178/', '']) {
    assertEquals(schoodAiRedirectUrl(plan, target), null, target);
  }
});

Deno.test('a buyer who finishes here carries the parameters the click function adds', () => {
  assertEquals(withPaymentReference(DONE, PAYMENT), `${DONE}&payment=${PAYMENT}&kind=plan&provider=click`);
  // An order covered by credit answers with "credit-<uuid>", which is not the payment id.
  assertEquals(withPaymentReference(DONE, `credit-${PAYMENT}`), DONE);
});
