// Runs the real lesson video migrations in an in-memory PostgreSQL (PGlite), on stand-ins for
// the few tables they point at. No hosted database is used.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const read = (name) => readFileSync(`supabase/migrations/${name}`, 'utf8');
const check = async (name, run) => { await run(); console.log(`PASS: ${name}`); };
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [academy, user, lesson] = [id(1), id(2), id(3)];

const foundation = read('20260814120000_student_center_classroom_video_foundation.sql');
const between = (from, to) => foundation.slice(foundation.indexOf(from), foundation.indexOf(to, foundation.indexOf(from)));

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table tenants(id uuid primary key); create table users(id uuid primary key);
    create table academy_lessons(id uuid, academy_id uuid, status text, primary key(id, academy_id));
    create table platform_settings(id integer primary key);
    insert into tenants values ('${academy}'); insert into users values ('${user}');
    insert into academy_lessons values ('${lesson}', '${academy}', 'published');
    insert into platform_settings values (1);
    alter table platform_settings
      add column academy_video_provider text not null default 'cloudflare_stream' check (academy_video_provider in ('cloudflare_stream')),
      add column academy_video_uploads_enabled boolean not null default false;`);
  await db.exec(between('create table if not exists public.academy_video_policies', 'alter table public.academy_classroom_resources'));
  await db.exec(between('create or replace function public.academy_reserve_video_asset(', 'drop trigger if exists academy_session_delivery_updated_at'));
  const migration = read('20261228093000_lesson_video_on_s3.sql');
  await db.exec(migration);

  await check('new uploads go to S3 and stay switched off', async () => {
    const { rows } = await db.query('select academy_video_provider p, academy_video_uploads_enabled e from platform_settings');
    assert.deepEqual(rows, [{ p: 's3', e: false }]);
    await assert.rejects(db.query("update platform_settings set academy_video_provider = 'somewhere'"));
  });

  const reserve = (key, extra = '') => db.query(`select academy_reserve_video_asset(p_academy_id => '${academy}', p_lesson_id => '${lesson}',
    p_provider_asset_id => '${key}', p_title => 'Lesson', p_max_duration_seconds => 600, p_created_by => '${user}'${extra}) a`);

  await check('the switch, the approval and the limits still decide', async () => {
    await assert.rejects(reserve('k0', ", p_provider => 's3'"), /GLOBAL_DISABLED/);
    await db.exec('update platform_settings set academy_video_uploads_enabled = true');
    await assert.rejects(reserve('k0', ", p_provider => 's3'"), /ACADEMY_NOT_APPROVED/);
    await db.exec(`insert into academy_video_policies(academy_id, upload_enabled, max_asset_duration_seconds, max_total_stored_minutes, max_monthly_upload_minutes, approved_by, approved_at)
      values ('${academy}', true, 600, 25, 25, '${user}', now())`);
  });

  await check('an upload is recorded with its storage; the function live today still works', async () => {
    assert.equal((await reserve('k1', ", p_provider => 's3'")).rows[0].a.provider, 's3');
    assert.equal((await reserve('k2')).rows[0].a.provider, 'cloudflare_stream');
    await assert.rejects(reserve('k3', ", p_provider => 's3'"), /STORAGE_QUOTA_REACHED/);
    assert.equal((await db.query('select count(*)::int n from academy_lesson_media')).rows[0].n, 2);
  });

  await check('browsers cannot call it', async () => {
    const signature = 'academy_reserve_video_asset(uuid, uuid, text, text, integer, uuid, text)';
    for (const [role, allowed] of [['anon', false], ['authenticated', false], ['service_role', true]]) {
      const { rows } = await db.query(`select has_function_privilege('${role}', '${signature}', 'execute') ok`);
      assert.equal(rows[0].ok, allowed, role);
    }
  });
} finally {
  await db.close();
}
