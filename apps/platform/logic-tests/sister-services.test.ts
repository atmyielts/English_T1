import { assertEquals } from 'jsr:@std/assert@1';
import { isKleon, isNoeos, sisterOf, sisterRedirectUrl } from '../src/lib/sisterServices.ts';
import { plansForSeats } from '../src/lib/schoodAi.ts';

// Metadata shapes from 20261221110000_company_kleon_plans.sql and 20261222090100_noeos_plans.sql.
const kleonPlan = { metadata: { slug: 'kleon-start-30', kleon: { tier: 'start', open_vacancies: 2 } } };
const noeosPlan = { metadata: { slug: 'noeos-plus-30', noeos: { tier: 'plus' } } };
const noeosProduct = { metadata: { slug: 'noeos', service: 'noeos' } };

Deno.test('a product or a plan says which sister service it belongs to', () => {
  assertEquals([isKleon(kleonPlan), isNoeos(kleonPlan), isNoeos(noeosPlan), isNoeos(noeosProduct), isKleon(noeosProduct)], [true, false, true, true, false]);
  for (const item of [null, undefined, {}, { metadata: null }, { metadata: [] }, { metadata: { slug: 'ielts-complete' } }, { metadata: { service: 'schood-ai' } }, { metadata: { noeos: 'plus' } }]) assertEquals(sisterOf(item), null);
});

Deno.test('a buyer goes back to the service they bought from, and to no other place', () => {
  assertEquals(sisterRedirectUrl(noeosPlan, 'https://noeos.schood.online/s/ab12?page=2'), 'https://noeos.schood.online/s/ab12?page=2');
  assertEquals(sisterRedirectUrl(kleonPlan, 'https://kleon.schood.online/w/plan'), 'https://kleon.schood.online/w/plan');
  for (const elsewhere of ['/', '', 'https://kleon.schood.online/w', 'https://noeos.schood.online.evil.test/desk', 'http://noeos.schood.online/desk', 'https://noeos.schood.online@evil.test/']) {
    assertEquals(sisterRedirectUrl(noeosPlan, elsewhere), 'https://noeos.schood.online/desk', elsewhere);
  }
  assertEquals(sisterRedirectUrl({ metadata: { slug: 'ielts-complete' } }, 'https://noeos.schood.online/desk'), null);
});

Deno.test('a teacher or a centre may give Noeos Plus as a seat; a Kleon plan covers only its buyer', () => {
  assertEquals(plansForSeats([{ id: 'plus', ...noeosPlan }, { id: 'start', ...kleonPlan }]).map((plan) => plan.id), ['plus']);
});
