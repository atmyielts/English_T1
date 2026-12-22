// Fills the database (once), answers every call to the `company` function with the real
// handler, then starts the app.
import { installKleon } from '../../../supabase/functions/company/kleon/fake.ts';
import { createCompanyHandler } from '../../../supabase/functions/company/handler.ts';
import { allRoutes } from '../../../supabase/functions/company/routes.ts';
import { FakeDb, TEST_ENV } from '../../../supabase/functions/company/testing.ts';
import { ORG_ID, PERSONAS, setPersona } from './personas.ts';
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
    if (request.systemPrompt.startsWith('You write a short lesson')) return { data: { title: 'Preview lesson', blocks: [{ type: 'chapter', text: 'A made-up draft' }, { type: 'text', text: 'No AI runs in the preview.' }, { type: 'steps', items: ['Close the door', 'Wear the gloves'] }, { type: 'check', stem: 'What comes first?', options: ['The door', 'The gloves'], explain: 'The text says so.' }] } as unknown as typeof fallback, status: 'ok' };
    if (request.systemPrompt.startsWith('You write a conversation')) return { data: { title: 'Preview conversation', who: 'Customer', scene: 'A made-up draft: no AI runs in the preview.', turns: [{ says: 'Is this open?', replies: [{ text: 'Yes, come in.', back: 'Thank you.' }, { text: 'No.', back: 'But the sign says yes!' }], explain: 'A friendly word first.' }], end: 'They come in.' } as unknown as typeof fallback, status: 'ok' };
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
// Addresses that work in any browser: ?open=job | applicant | course | certificate | interview | offer | employee | colleague | invite.
const open = new URLSearchParams(location.search).get('open');
if (open) {
  const person = (stage: string) => `/c/${db.rows('kleon_candidates').find((row) => row.stage === stage)?.access_key}`;
  const paths: Record<string, () => string | Promise<string>> = {
    job: () => `/j/${db.rows('kleon_vacancies').find((row) => row.status === 'open')?.slug}`,
    applicant: () => { const store = db.rows('kleon_vacancies').find((row) => row.branch === 'Sergeli')?.id, fresh = db.rows('kleon_candidates').filter((row) => row.stage === 'applied'); return `/c/${(fresh.find((row) => row.vacancy_id === store) ?? fresh[0])?.access_key}`; }, interview: () => person('interview'), offer: () => `/c/${db.rows('kleon_candidates').find((row) => db.rows('kleon_offers').some((offer) => offer.candidate_id === row.id && offer.status === 'sent'))?.access_key}`, employee: () => person('hired'), colleague: () => `/c/${db.rows('kleon_candidates').find((row) => db.rows('kleon_checks').some((check) => check.candidate_id === row.id && !check.done_at) && (row.consent as { at?: string } | null)?.at)?.access_key}`,
    course: () => { const row = db.rows('kleon_places').find((one) => !one.finished_at && one.assigned) ?? db.rows('kleon_places')[0]; return `/c/${db.rows('kleon_candidates').find((one) => one.id === row.candidate_id)?.access_key}/course/${row.course_id}`; },
    certificate: () => `/certificate/${db.rows('kleon_places').find((row) => row.code)?.code}`,
    invite: async () => {
      const reply = await handler(new Request(`https://preview.local/functions/v1/company/orgs/${ORG_ID}/invites`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${PERSONAS.owner.id}` }, body: JSON.stringify({ kind: 'personal', full_name: 'New Colleague', role: 'manager', email: null }) }));
      save(); setPersona('newcomer');
      return new URL((await reply.json()).link).pathname;
    },
  };
  if (paths[open]) { const lang = new URLSearchParams(location.search).get('lang'); location.replace(`${await paths[open]()}${lang ? `?lang=${lang}` : ''}`); await new Promise(() => {}); }
}
await import('../src/main.tsx');
