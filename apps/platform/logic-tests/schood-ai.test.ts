import { assertEquals } from 'jsr:@std/assert@1';
import { isSchoodAi, isSchoodAiOneOff, schoodAiRedirectUrl, plansForSeats, withPaymentReference } from '../src/lib/schoodAi.ts';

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
    assertEquals(schoodAiRedirectUrl(item), null);
  }
});

Deno.test('a Schood AI buyer returns to the page of the plan being bought', () => {
  assertEquals(schoodAiRedirectUrl(ai({ slug: 'schood-ai-gift-plus-30', ai: { gift_plan: 'plus' } })), DONE);
  assertEquals(schoodAiRedirectUrl(ai({ slug: 'schood-ai-plus-30', ai: { plan: 'plus' } })), 'https://ai.schood.online/pricing/done?plan=schood-ai-plus-30');
  assertEquals(schoodAiRedirectUrl(ai({ slug: 'a&b=c' })), 'https://ai.schood.online/pricing/done?plan=a%26b%3Dc');
  // No slug to name the plan with: the page that lists what the person bought.
  for (const slug of [undefined, null, '', 5]) assertEquals(schoodAiRedirectUrl(ai({ slug })), 'https://ai.schood.online/pricing', String(slug));
});

Deno.test('seat and voucher lists leave out every Schood AI plan, from what each office function sends', () => {
  const ielts = { id: 'ielts', metadata: { features: [] }, products: { name: 'IELTS Complete' } }, bare = { id: 'bare', metadata: null, products: null };
  // teacher-office: products ( name ).
  const credits = { id: 'credits', metadata: { service: 'schood-ai', ai: { credits: 1000 } }, products: { name: 'Schood AI credits' } };
  const plus = { id: 'plus', metadata: { service: 'schood-ai', ai: { plan: 'plus' } }, products: { name: 'Schood AI Plus' } };
  // partner-office: products ( name, metadata ); here only the product says whose plan it is.
  const byProduct = { id: 'product', metadata: {}, products: { name: 'Schood AI Teacher', metadata: { service: 'schood-ai' } } };
  assertEquals(plansForSeats([credits, ielts, plus, byProduct, bare]).map((plan) => plan.id), ['ielts', 'bare']);
  assertEquals(plansForSeats([{ id: 'kleon', metadata: { kleon: { tier: 'start', open_vacancies: 2 } } }, { id: 'by-product', metadata: {}, products: { metadata: { service: 'kleon' } } }]), []);
  assertEquals(plansForSeats(undefined), []);
});

Deno.test('a buyer who finishes here carries the parameters the click function adds', () => {
  assertEquals(withPaymentReference(DONE, PAYMENT), `${DONE}&payment=${PAYMENT}&kind=plan&provider=click`);
  // An order covered by credit answers with "credit-<uuid>", which is not the payment id.
  assertEquals(withPaymentReference(DONE, `credit-${PAYMENT}`), DONE);
});
