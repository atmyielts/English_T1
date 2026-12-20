// Fills the database (once), answers every call to the `company` function with the real
// handler, then starts the app.
import { installKleon } from '../../../supabase/functions/company/kleon/fake.ts';
import { createCompanyHandler } from '../../../supabase/functions/company/handler.ts';
import { allRoutes } from '../../../supabase/functions/company/routes.ts';
import { FakeDb, TEST_ENV } from '../../../supabase/functions/company/testing.ts';
import { seed } from './seed.ts';

const STORE = 'kleon-preview-db', reset = new URLSearchParams(location.search).get('reset') === '1';
let saved: string | null = null;
try { saved = reset ? null : localStorage.getItem(STORE); } catch { /* preview only */ }
const db = new FakeDb(saved ? JSON.parse(saved) : undefined), clock = { now: null as Date | null };
installKleon(db);
db.rpcs.company_consume_ai = () => true;
const handler = createCompanyHandler({
  db, routes: allRoutes, origins: [], env: { ...TEST_ENV, aiDailyLimit: 1000, appUrl: location.origin }, now: () => clock.now ?? new Date(),
  ai: async (request, fallback) => {
    if (request.feature !== 'kleon_draft') return { data: fallback, status: 'unconfigured' };
    await new Promise((done) => setTimeout(done, 900));
    return { data: { questions: [{ type: 'single_choice', stem: 'Preview question: who may open the cold room?', options: ['Anyone on the shift', 'Trained staff with a badge', 'Drivers'], correct: 1, explain: 'A made-up draft: no AI runs in the preview.' }, { type: 'true_false', stem: 'Preview statement: the cold room door stays closed.', value: true, explain: 'A made-up draft.' }] } as typeof fallback, status: 'ok' };
  },
  userFromToken: (token) => Promise.resolve(db.rows('users').some((row) => row.id === token) ? { id: token, email: `${token.slice(-4)}@preview.local` } : null),
});
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(db.tables)); } catch { /* over the quota: memory only */ } };
const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith('https://preview.local/')) return realFetch(input, init);
  const response = await handler(new Request(url, init));
  if (init?.method && init.method !== 'GET') save();
  return response;
};
if (!saved) { await seed(db, clock); clock.now = null; save(); }
// @ts-expect-error for looking around from the console
window.preview = { db, people: () => db.rows('kleon_candidates').map((row) => [row.name, row.stage, `/c/${row.access_key}`]) };
await import('../src/main.tsx');
