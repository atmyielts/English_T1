// Runs the real learner_today_snapshot migration in an in-memory PostgreSQL
// (PGlite). Every table it reads is built from its own migrations, minus the
// foreign keys to tables this function never touches. No hosted database is used.
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const TABLES = ['platform_settings', 'languages', 'learner_language_goals', 'learner_language_daily_plans',
  'user_vocabulary_notebook_entries', 'learner_review_items', 'ielts_practice_user_goals', 'ielts_practice_plan_items',
  'ielts_practice_blueprints', 'ielts_practice_exercises', 'ielts_practice_item_reviews', 'sat_practice_user_goals',
  'sat_practice_plan_items', 'sat_practice_srs_queue', 'learner_subject_goals', 'learner_subject_daily_plans', 'learner_subject_answers',
  'products', 'exam_outcomes', 'sat_practice_daily_activity', 'sat_practice_mistake_notebook'];
const MIGRATION = '20261218090000_learner_today.sql';
// With --with-goals, the same checks run against the snapshot as the goals release rewrites it.
const GOALS = process.argv.includes('--with-goals') ? '20261219100000_learner_goals.sql' : null;
const dir = 'supabase/migrations';
const names = TABLES.join('|');
const statement = new RegExp(
  `^(?:create table (?:if not exists )?(?:public\\.)?(?:${names})\\s*\\(|alter table (?:if exists )?(?:only )?(?:public\\.)?(?:${names})\\s+add column|create (?:unique )?index [^;]*? on (?:public\\.)?(?:${names})\\b)[^;]*;`, 'gim');
const withoutReferences = (sql) => sql
  .replace(/,\s*(?:constraint \w+ )?foreign key[^,]*?references[^,]*?(?=,|\n\s*\))/gi, '')
  .replace(/references\s+[\w.]+\s*(?:\([^)]*\))?(?:\s+on delete (?:cascade|set null|restrict|no action))?/gi, '');

const db = new PGlite();
const me = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
const en = '33333333-3333-4333-8333-333333333333', day = '2026-12-18';
const snapshot = async (user = me) => (await db.query('select learner_today_snapshot($1, $2) as value', [user, day])).rows[0].value;
/** Inserts a row, filling required columns the test doesn't care about. */
const insert = async (table, row) => {
  const { rows: columns } = await db.query(`select column_name as name, data_type as type from information_schema.columns
    where table_schema = 'public' and table_name = $1 and is_nullable = 'NO' and column_default is null and is_identity = 'NO' and is_generated = 'NEVER'`, [table]);
  const filler = { uuid: en, text: 'reading', integer: 1, jsonb: '{}', date: day, 'timestamp with time zone': '2026-12-01T00:00:00Z', numeric: 1, 'double precision': 0, boolean: false, smallint: 1 };
  const full = { ...Object.fromEntries(columns.map((c) => [c.name, filler[c.type]])), ...row };
  const keys = Object.keys(full);
  await db.query(`insert into ${table} (${keys.map((key) => `"${key}"`).join(',')}) values (${keys.map((_, i) => `$${i + 1}`).join(',')})`,
    keys.map((key) => full[key]));
};
const check = async (name, run) => { await run(); console.log(`PASS: ${name}`); };

try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    create table public.users(id uuid primary key);
    create function public.account_personal_erasure_tables() returns text[] language sql immutable as $$ select '{}'::text[] $$;
    create function public.guard_closed_personal_record() returns trigger language plpgsql as $$ begin return new; end $$;`);
  const built = new Set();
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql') && name < MIGRATION).sort()) {
    const sql = readFileSync(`${dir}/${file}`, 'utf8').replace(/--[^\n]*/g, '');
    for (const [found] of sql.matchAll(statement)) {
      await db.exec(withoutReferences(found));
      built.add(/(?:create|alter) table (?:if (?:not )?exists )?(?:only )?(?:public\.)?(\w+)/i.exec(found)?.[1]);
    }
  }
  for (const table of TABLES) assert.ok(built.has(table), `${table} was not built`);
  // Checks on content the test doesn't care about would only get in the way of filler values.
  for (const { name, rel } of (await db.query(`select conname as name, conrelid::regclass::text as rel from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace and conrelid <> 0`)).rows) {
    await db.exec(`alter table ${rel} drop constraint "${name}"`);
  }
  const migration = readFileSync(`${dir}/${MIGRATION}`, 'utf8');
  await db.exec(`insert into languages(id, code, name) values ('${en}', 'en', 'English') on conflict do nothing; insert into platform_settings(id) values (1) on conflict do nothing;`);
  await db.exec(migration);
  await db.exec(migration); // safe to run twice
  if (GOALS) await db.exec(readFileSync(`${dir}/${GOALS}`, 'utf8'));

  await check('starts off and returns null', async () => assert.equal(await snapshot(), null));
  await db.exec('update platform_settings set learner_today_enabled = true where id = 1');

  await check('a new learner gets no services and nothing due', async () => {
    const value = await snapshot();
    assert.deepEqual(value.unavailable, []);
    assert.deepEqual(Object.values(value.tracks).map((track) => track.active), [false, false, false]);
    assert.deepEqual(value.due, { english: 0, ielts: 0, sat: 0 });
  });

  await check('reads each saved plan for the Tashkent day', async () => {
    await insert('learner_language_daily_plans', { user_id: me, language_id: en, plan_date: day, status: 'active', tasks: '[{"id":"a","done":false}]' });
    await insert('learner_language_daily_plans', { user_id: me, language_id: en, plan_date: '2026-12-15', status: 'completed', tasks: '[{"id":"z","done":true}]' });
    const exercise = '44444444-4444-4444-8444-444444444444';
    await insert('ielts_practice_exercises', { id: exercise, title: 'Matching headings', estimated_minutes: 20 });
    await insert('ielts_practice_plan_items', { user_id: me, language_id: en, plan_date: day, section_type: 'reading', status: 'planned', exercise_id: exercise });
    await insert('ielts_practice_plan_items', { user_id: me, language_id: en, plan_date: day, section_type: 'listening', status: 'skipped' });
    await insert('sat_practice_user_goals', { user_id: me, test_date: '2027-03-13', hours_per_week: 7 });
    await insert('sat_practice_plan_items', { user_id: me, scheduled_for: day, task_type: 'drill', status: 'pending', estimated_minutes: 15, payload: '{"skill":"Linear equations","official_domain":"Algebra"}' });
    await insert('learner_subject_goals', { user_id: me, subject: 'math', section_id: 'compulsory_math', exam_date: '2027-07-01', daily_minutes: 30 });
    await insert('learner_subject_daily_plans', { user_id: me, subject: 'math', plan_date: day, tasks: '[{"topic_code":"math.algebra","questions":6}]' });
    // 18:59 UTC is still yesterday in Tashkent; 19:01 is today.
    for (const [id, at] of [['5', '2026-12-17T18:59:00Z'], ['6', '2026-12-17T19:01:00Z']]) {
      await insert('learner_subject_answers', { user_id: me, subject: 'math', topic_code: 'math.algebra', mode: 'practice', correct: true, created_at: at,
        client_answer_id: `${id}5555555-5555-4555-8555-555555555555` });
    }
    const { tracks, unavailable } = await snapshot();
    assert.deepEqual(unavailable, []);
    assert.equal(tracks.english.tasks.length, 1);
    assert.equal(tracks.english.last_active, '2026-12-15');
    assert.deepEqual(tracks.ielts.tasks.map((task) => [task.title, task.minutes]), [['Matching headings', 20]]);
    assert.deepEqual([tracks.sat.tasks[0].skill, tracks.sat.exam_date, tracks.sat.daily_minutes], ['Linear equations', '2027-03-13', 60]);
    assert.deepEqual(tracks.maths.tasks, [{ questions: 6, answered: 1 }]);
    assert.equal(tracks.maths.last_active, '2026-12-17');
  });

  await check('counts only due reviews, stops at 100', async () => {
    for (let i = 0; i < 3; i += 1) {
      await insert('sat_practice_srs_queue', { user_id: me, question_id: `${i}6666666-6666-4666-8666-666666666666`, next_review_at: i < 2 ? '2020-01-01T00:00:00Z' : '2999-01-01T00:00:00Z' });
    }
    await db.exec('alter table user_vocabulary_notebook_entries disable trigger all');
    for (let i = 0; i < 120; i += 1) {
      await insert('user_vocabulary_notebook_entries', { id: `${String(i).padStart(8, '0')}-7777-4777-8777-777777777777`, user_id: me, language_id: en, next_review_at: '2020-01-01T00:00:00Z', is_archived: false,
        ...Object.fromEntries((await db.query(`select column_name as name from information_schema.columns where table_name = 'user_vocabulary_notebook_entries' and data_type = 'text' and is_nullable = 'NO' and column_default is null`)).rows.map((c) => [c.name, `word ${i}`])) });
    }
    const { due } = await snapshot();
    assert.deepEqual(due, { english: 100, ielts: 0, sat: 2 });
  });

  await check("never shows one learner another learner's work", async () => {
    const value = await snapshot(other);
    assert.deepEqual(value.due, { english: 0, ielts: 0, sat: 0 });
    assert.ok(Object.values(value.tracks).every((track) => track.tasks.length === 0));
  });

  await check('one broken service is named and the others still show', async () => {
    await db.exec('alter table sat_practice_plan_items rename to sat_practice_plan_items_gone');
    const value = await snapshot();
    assert.deepEqual(value.unavailable, ['sat']);
    assert.equal(value.tracks.sat, undefined);
    assert.equal(value.tracks.english.tasks.length, 1);
    await db.exec('alter table sat_practice_plan_items_gone rename to sat_practice_plan_items');
  });

  await check('only the server role can call it', async () => {
    const { rows } = await db.query(`select r as role, has_function_privilege(r, 'learner_today_snapshot(uuid,date)', 'execute') as allowed from unnest(array['anon','authenticated','service_role']) r`);
    assert.deepEqual(rows.map((row) => row.allowed), [false, false, true]);
  });
} finally {
  await db.close();
}
