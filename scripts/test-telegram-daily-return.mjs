// Runs the real telegram_daily_return migration in an in-memory PostgreSQL
// (PGlite), on a platform_settings table built from its own earlier migrations.
// No hosted database is used.
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const MIGRATION = '20261219200000_telegram_daily_return.sql';
const SWITCHES = ['telegram_today_message_enabled', 'telegram_parent_report_enabled', 'telegram_app_today_enabled', 'telegram_voice_practice_enabled'];
const dir = 'supabase/migrations';
const statement = /^(?:create table (?:if not exists )?(?:public\.)?platform_settings\s*\(|alter table (?:if exists )?(?:only )?(?:public\.)?platform_settings\s+add column)[^;]*;/gim;
const withoutReferences = (sql) => sql
  .replace(/,\s*(?:constraint \w+ )?foreign key[^,]*?references[^,]*?(?=,|\n\s*\))/gi, '')
  .replace(/references\s+[\w.]+\s*(?:\([^)]*\))?(?:\s+on delete (?:cascade|set null|restrict|no action))?/gi, '');

const db = new PGlite();
const check = async (name, run) => { await run(); console.log(`PASS: ${name}`); };
const settings = async () => (await db.query('select * from platform_settings where id = 1')).rows[0];

try {
  let built = false;
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql') && name < MIGRATION).sort()) {
    const sql = readFileSync(`${dir}/${file}`, 'utf8').replace(/--[^\n]*/g, '');
    for (const [found] of sql.matchAll(statement)) {
      await db.exec(withoutReferences(found));
      built = true;
    }
  }
  assert.ok(built, 'platform_settings was not built from its migrations');
  await db.exec('insert into platform_settings(id) values (1) on conflict do nothing');
  const before = await settings();
  const migration = readFileSync(`${dir}/${MIGRATION}`, 'utf8');

  await check('adds only the four switches, and nothing else', async () => {
    assert.doesNotMatch(migration.replace(/--[^\n]*/g, ''), /create (?:table|function|or replace function|trigger)|cron\.|schedule\(/i);
    await db.exec(migration);
    const after = await settings();
    assert.deepEqual(Object.keys(after).filter((key) => !(key in before)).sort(), [...SWITCHES].sort());
  });

  await check('every switch starts off on the existing row', async () => {
    const row = await settings();
    for (const key of SWITCHES) assert.equal(row[key], false, key);
  });

  await check('safe to run twice and keeps a switch that was turned on', async () => {
    await db.exec('update platform_settings set telegram_voice_practice_enabled = true where id = 1');
    await db.exec(migration);
    const row = await settings();
    assert.equal(row.telegram_voice_practice_enabled, true);
    assert.equal(row.telegram_today_message_enabled, false);
  });

  await check('switches cannot be null', async () => {
    await assert.rejects(db.exec('update platform_settings set telegram_app_today_enabled = null where id = 1'));
  });

  await check('each switch says what it does', async () => {
    const { rows } = await db.query(`select a.attname as name, col_description(a.attrelid, a.attnum) as comment
      from pg_attribute a where a.attrelid = 'public.platform_settings'::regclass and a.attname = any($1)`, [SWITCHES]);
    assert.equal(rows.length, 4);
    for (const row of rows) assert.ok(row.comment && row.comment.length > 40, row.name);
  });
} finally {
  await db.close();
}
