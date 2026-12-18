// Runs the real Today goals migration (20261219100000_learner_goals.sql) on top of
// the Today migration in an in-memory PostgreSQL (PGlite). Every table it touches
// is built from its own migrations, minus foreign keys to tables it never reads.
// No hosted database is used.
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const TABLES = ['platform_settings', 'languages', 'products', 'learner_language_goals', 'learner_language_daily_plans',
  'user_vocabulary_notebook_entries', 'learner_review_items', 'ielts_practice_user_goals', 'ielts_practice_plan_items',
  'ielts_practice_blueprints', 'ielts_practice_exercises', 'ielts_practice_item_reviews', 'sat_practice_user_goals',
  'sat_practice_plan_items', 'sat_practice_srs_queue', 'sat_practice_daily_activity', 'sat_practice_mistake_notebook',
  'learner_subject_goals', 'learner_subject_daily_plans', 'learner_subject_answers', 'exam_outcomes'];
const RELEASES = ['20261218090000_learner_today.sql', '20261219100000_learner_goals.sql'];
const dir = 'supabase/migrations';
const names = TABLES.join('|');
const statement = new RegExp(
  `^(?:create table (?:if not exists )?(?:public\\.)?(?:${names})\\s*\\(|alter table (?:if exists )?(?:only )?(?:public\\.)?(?:${names})\\s+add column|create (?:unique )?index [^;]*? on (?:public\\.)?(?:${names})\\b)[^;]*;`, 'gim');
const withoutReferences = (sql) => sql
  .replace(/,\s*(?:constraint \w+ )?foreign key[^,]*?references[^,]*?(?=,|\n\s*\))/gi, '')
  .replace(/references\s+[\w.]+\s*(?:\([^)]*\))?(?:\s+on delete (?:cascade|set null|restrict|no action))?/gi, '');

const db = new PGlite();
const me = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
const en = '33333333-3333-4333-8333-333333333333', ieltsProduct = '44444444-4444-4444-8444-444444444444';
const satSim = '55555555-5555-4555-8555-555555555555', ieltsSim = '66666666-6666-4666-8666-666666666666';
// Today in Tashkent, so the save function's own date checks line up with the test.
const day = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);
const shift = (days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const snapshot = async (user = me) => (await db.query('select learner_today_snapshot($1, $2) as value', [user, day])).rows[0].value;
const save = (minutes, rest, tracks, user = me) =>
  db.query('select save_learner_goals($1, $2, $3::smallint[], $4::jsonb) as value', [user, minutes, rest, JSON.stringify(tracks)]);
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const rejects = async (promise, code) => assert.rejects(promise, (error) => { assert.match(error.message, new RegExp(code)); return true; });
const insert = async (table, row) => {
  const { rows: columns } = await db.query(`select column_name as name, data_type as type from information_schema.columns
    where table_schema = 'public' and table_name = $1 and is_nullable = 'NO' and column_default is null and is_identity = 'NO' and is_generated = 'NEVER'`, [table]);
  const filler = { uuid: en, text: 'x', integer: 1, jsonb: '{}', date: day, 'timestamp with time zone': new Date().toISOString(), numeric: 1, 'double precision': 0, boolean: false, smallint: 1 };
  const full = { ...Object.fromEntries(columns.map((c) => [c.name, filler[c.type]])), ...row };
  const keys = Object.keys(full);
  await db.query(`insert into ${table} (${keys.map((key) => `"${key}"`).join(',')}) values (${keys.map((_, i) => `$${i + 1}`).join(',')})`,
    keys.map((key) => full[key]));
};
const check = async (name, run) => { await run(); console.log(`PASS: ${name}`); };

try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    create table public.users(id uuid primary key);
    insert into public.users values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
    -- Stand-ins for the account-closure helpers the migration registers with.
    create function public.account_personal_erasure_tables() returns text[] language sql immutable as $$ select array['user_profiles']::text[] $$;
    create function public.guard_closed_personal_record() returns trigger language plpgsql as $$ begin return new; end $$;`);
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql') && name < RELEASES[0]).sort()) {
    const sql = readFileSync(`${dir}/${file}`, 'utf8').replace(/--[^\n]*/g, '');
    for (const [found] of sql.matchAll(statement)) await db.exec(withoutReferences(found));
  }
  for (const { name, rel } of (await db.query(`select conname as name, conrelid::regclass::text as rel from pg_constraint
      where contype = 'c' and connamespace = 'public'::regnamespace and conrelid <> 0`)).rows) {
    // Keep the goal tables' own checks; drop the rest so filler values fit.
    if (!/sat_practice_user_goals|ielts_practice_user_goals|learner_language_goals|learner_subject_goals/.test(rel)) {
      await db.exec(`alter table ${rel} drop constraint "${name}"`);
    }
  }
  await db.exec(`insert into languages(id, code, name) values ('${en}', 'en', 'English') on conflict do nothing;
    insert into platform_settings(id) values (1) on conflict do nothing;`);
  await insert('products', { id: ieltsProduct, metadata: { slug: 'ielts-practice' } });
  await insert('products', { id: satSim, metadata: { slug: 'sat-simulator', exam_type: 'sat' } });
  await insert('products', { id: ieltsSim, metadata: { slug: 'ielts-simulator' } });
  for (const release of RELEASES) await db.exec(readFileSync(`${dir}/${release}`, 'utf8'));
  await db.exec(readFileSync(`${dir}/${RELEASES[1]}`, 'utf8')); // safe to run twice

  await check('saving is refused while Today is off', async () => {
    await rejects(save(30, [], []), 'today_disabled');
  });
  await db.exec('update platform_settings set learner_today_enabled = true where id = 1');

  await check('a new learner has no goals, practice days, mocks or mistakes', async () => {
    const value = await snapshot();
    assert.deepEqual(value.goals, { settings: null, tracks: [] });
    assert.deepEqual([value.active_days, value.mocks, value.mistakes], [[], [], []]);
  });

  await check("each service's own goal is offered as a suggestion", async () => {
    await insert('learner_language_goals', { user_id: me, language_id: en, target_cefr: 'B1', metadata: { placement: { completed_at: '2026-11-01' }, league: 'gold' } });
    await insert('sat_practice_user_goals', { user_id: me, target_score: 1350, test_date: shift(60) });
    await insert('learner_subject_goals', { user_id: me, subject: 'math', exam_code: 'dtm', format_version: '2026', section_id: 'compulsory_math', question_locale: 'uz', exam_date: shift(200), target_points: 150 });
    const { tracks } = await snapshot();
    assert.deepEqual([tracks.english.target, tracks.sat.target, tracks.sat.exam_date, tracks.maths.target], ['B1', 1350, shift(60), 150]);
  });

  await check("saving goals updates each service's own goal in the same step", async () => {
    await save(45, [7, 6, 6], [
      { track: 'sat', target: '1450', exam_date: shift(90) },
      { track: 'ielts', target: '7.0', exam_date: shift(400) },
      { track: 'english', target: 'B2' },
      { track: 'maths', target: '180', exam_date: shift(150) },
    ]);
    const { goals } = await snapshot();
    assert.deepEqual(goals.settings, { daily_minutes: 45, rest_days: [6, 7] });
    assert.deepEqual(goals.tracks.map((t) => [t.track, t.target, t.exam_date, t.status]), [
      ['sat', '1450', shift(90), 'active'], ['ielts', '7.0', shift(400), 'active'], ['english', 'B2', null, 'active'], ['maths', '180', shift(150), 'active'],
    ]);
    assert.deepEqual(await one('select target_score, test_date::text as d from sat_practice_user_goals where user_id = $1', [me]), { target_score: 1450, d: shift(90) });
    // IELTS plans at most a year ahead, so a later exam leaves its programme date empty.
    assert.deepEqual(await one('select target_overall_band::text as band, target_date, product_id from ielts_practice_user_goals where user_id = $1', [me]),
      { band: '7.0', target_date: null, product_id: ieltsProduct });
    const english = await one('select target_cefr, metadata from learner_language_goals where user_id = $1', [me]);
    assert.deepEqual(english, { target_cefr: 'B2', metadata: { placement: { completed_at: '2026-11-01' }, league: 'gold' } });
    assert.deepEqual(await one('select target_points::text as p, exam_date::text as d from learner_subject_goals where user_id = $1', [me]), { p: '180.0', d: shift(150) });
  });

  await check('a service taken off the list stops being a goal, and its own data stays', async () => {
    await save(30, [], [{ track: 'sat', target: '1450', exam_date: shift(90) }, { track: 'english', status: 'paused' }]);
    const { goals } = await snapshot();
    assert.deepEqual(goals.tracks.map((t) => [t.track, t.status]), [['sat', 'active'], ['english', 'paused']]);
    assert.ok(await one('select 1 as found from ielts_practice_user_goals where user_id = $1', [me]));
    // A paused goal leaves the service's own goal as it was.
    assert.equal((await one('select target_cefr from learner_language_goals where user_id = $1', [me])).target_cefr, 'B2');
  });

  await check('bad input is refused and nothing is half-saved', async () => {
    const before = await one('select daily_minutes from learner_core_settings where user_id = $1', [me]);
    for (const [minutes, rest, tracks, code] of [
      [5, [], [], 'invalid_minutes'],
      [30, [1, 2, 3, 4, 5, 6, 7], [], 'invalid_rest_days'],
      [30, [8], [], 'invalid_rest_days'],
      [30, [], [{ track: 'toefl' }], 'invalid_track'],
      [30, [], [{ track: 'sat' }, { track: 'sat' }], 'invalid_track'],
      [30, [], [{ track: 'sat', target: '1455' }], 'invalid_target'],
      [30, [], [{ track: 'ielts', target: '9.3' }], 'invalid_target'],
      [30, [], [{ track: 'english', target: 'B3' }], 'invalid_target'],
      [30, [], [{ track: 'maths', target: 'lots' }], 'invalid_target'],
      [30, [], [{ track: 'sat', exam_date: shift(2000) }], 'invalid_exam_date'],
      [30, [], [{ track: 'sat', exam_date: 'soon' }], 'invalid_exam_date'],
      [30, [], [{ track: 'sat', status: 'maybe' }], 'invalid_status'],
      [30, [], [{ track: 'english' }, { track: 'ielts' }, { track: 'sat' }, { track: 'maths' }, { track: 'english' }], 'invalid_tracks'],
    ]) {
      await rejects(save(minutes, rest, tracks), code);
    }
    // A valid first track followed by a bad one rolls back as one.
    await rejects(save(60, [], [{ track: 'maths', target: '1' }, { track: 'sat', target: 'x' }]), 'invalid_target');
    assert.deepEqual(await one('select daily_minutes from learner_core_settings where user_id = $1', [me]), before);
    assert.equal((await one("select target_points::text as p from learner_subject_goals where user_id = $1", [me])).p, '180.0');
  });

  await check('a recently passed exam date is kept, and never moves the service backwards', async () => {
    await save(30, [], [{ track: 'sat', target: '1450', exam_date: shift(-5) }]);
    assert.equal((await snapshot()).goals.tracks[0].exam_date, shift(-5));
    assert.equal((await one('select test_date::text as d from sat_practice_user_goals where user_id = $1', [me])).d, shift(90));
  });

  await check('practice days come from every service, in Tashkent days', async () => {
    await insert('learner_language_daily_plans', { user_id: me, language_id: en, plan_date: shift(-1), status: 'completed', tasks: [{ id: 'a', done: true }] });
    await insert('learner_language_daily_plans', { user_id: me, language_id: en, plan_date: shift(-2), status: 'active', tasks: [{ id: 'b', done: false }] });
    await insert('sat_practice_daily_activity', { user_id: me, day, attempts: 1, minutes_studied: 10 });
    await insert('learner_subject_answers', { user_id: me, subject: 'math', topic_code: 'math.algebra', mode: 'practice', correct: true,
      client_answer_id: '77777777-7777-4777-8777-777777777777', created_at: `${shift(-3)}T20:00:00Z` }); // 01:00 the next day in Tashkent
    assert.deepEqual((await snapshot()).active_days, [day, shift(-1), shift(-2)]);
  });

  await check('mocks come oldest first with their exam, practice tests included for the planner to drop', async () => {
    await insert('exam_outcomes', { user_id: me, product_id: ieltsSim, status: 'completed', overall_band: 6.0, computed_at: '2026-11-01T00:00:00Z', session_id: '88888888-8888-4888-8888-888888888881' });
    await insert('exam_outcomes', { user_id: me, product_id: satSim, status: 'completed', overall_score: 1250, computed_at: '2026-12-01T00:00:00Z', session_id: '88888888-8888-4888-8888-888888888882' });
    await insert('exam_outcomes', { user_id: me, product_id: satSim, status: 'failed', overall_score: 400, computed_at: '2026-12-02T00:00:00Z', session_id: '88888888-8888-4888-8888-888888888883' });
    const { mocks } = await snapshot();
    assert.deepEqual(mocks.map((m) => [m.slug, m.exam_type, Number(m.overall_band ?? m.overall_score)]), [['ielts-simulator', null, 6], ['sat-simulator', 'sat', 1250]]);
  });

  await check('the mistake book lists the newest mistakes across services', async () => {
    await insert('sat_practice_mistake_notebook', { user_id: me, section_type: 'math', domain: 'Algebra', mistake_pattern: 'Sign error', source: 'practice_lab', status: 'active', updated_at: '2026-12-10T00:00:00Z' });
    await insert('sat_practice_mistake_notebook', { user_id: me, section_type: 'math', domain: 'Geometry', source: 'practice_lab', status: 'mastered', updated_at: '2026-12-11T00:00:00Z' });
    await insert('learner_review_items', { user_id: me, language_id: en, kind: 'grammar', item_key: 'grammar:past', box: 1, payload: { source_title: 'Past simple', prompt: 'She ___ yesterday.' }, updated_at: '2026-12-12T00:00:00Z' });
    const { mistakes } = await snapshot();
    assert.deepEqual(mistakes.map((m) => [m.track, m.label, m.detail]), [['english', 'Past simple', 'She ___ yesterday.'], ['sat', 'Algebra', 'Sign error']]);
  });

  await check("never shows one learner another learner's goals or history", async () => {
    const value = await snapshot(other);
    assert.deepEqual(value.goals, { settings: null, tracks: [] });
    assert.deepEqual([value.active_days, value.mocks, value.mistakes], [[], [], []]);
  });

  await check('closed accounts erase the goals, and only the server can read or save them', async () => {
    const tables = (await one('select account_personal_erasure_tables() as t')).t;
    assert.ok(tables.includes('learner_core_settings') && tables.includes('learner_tracks') && tables.includes('user_profiles'));
    const { rows } = await db.query(`select r, has_function_privilege(r, 'save_learner_goals(uuid,integer,smallint[],jsonb)', 'execute') as save,
        has_table_privilege(r, 'learner_tracks', 'select') as read from unnest(array['anon','authenticated','service_role']) r`);
    assert.deepEqual(rows.map((row) => [row.save, row.read]), [[false, false], [false, false], [true, true]]);
    const triggers = (await one(`select count(*)::int as n from pg_trigger where tgname = 'account_closed_personal_guard'
      and tgrelid in ('learner_core_settings'::regclass, 'learner_tracks'::regclass)`)).n;
    assert.equal(triggers, 2);
  });
} finally {
  await db.close();
}
