// Runs the real 20261219300000_academy_centre_switches migration in an in-memory
// PostgreSQL (PGlite). platform_settings is built from its own migrations; no
// hosted database is used.
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const MIGRATION = '20261219300000_academy_centre_switches.sql';
const SWITCHES = ['academy_score_return_enabled', 'academy_quick_start_enabled', 'academy_calendar_links_enabled'];
const dir = 'supabase/migrations';
const statement = /^(?:create table (?:if not exists )?(?:public\.)?platform_settings\s*\(|alter table (?:if exists )?(?:only )?(?:public\.)?platform_settings\s+add column)[^;]*;/gim;
const withoutReferences = (sql) => sql
  .replace(/,\s*(?:constraint \w+ )?foreign key[^,]*?references[^,]*?(?=,|\n\s*\))/gi, '')
  .replace(/references\s+[\w.]+\s*(?:\([^)]*\))?(?:\s+on delete (?:cascade|set null|restrict|no action))?/gi, '');
const check = async (name, run) => { await run(); console.log(`PASS: ${name}`); };

const db = new PGlite();
try {
  const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
  assert.ok(files.includes(MIGRATION), `${MIGRATION} is missing`);
  assert.equal(files.filter((name) => name.startsWith('202612193')).length, 1, 'one migration in the 202612193 slot');
  for (const file of files.filter((name) => name < MIGRATION)) {
    const sql = readFileSync(`${dir}/${file}`, 'utf8').replace(/--[^\n]*/g, '');
    for (const [found] of sql.matchAll(statement)) await db.exec(withoutReferences(found));
  }
  await db.exec('insert into platform_settings(id) values (1) on conflict do nothing');
  const before = (await db.query('select * from platform_settings where id = 1')).rows[0];
  const migration = readFileSync(`${dir}/${MIGRATION}`, 'utf8');

  await check('touches only platform_settings: no tables, functions, jobs or policies', async () => {
    const code = migration.replace(/--[^\n]*/g, '').toLowerCase();
    assert.match(code, /alter table public\.platform_settings/);
    for (const banned of ['create table', 'create function', 'create or replace function', 'cron.', 'create policy', 'drop ', 'grant ', 'delete ', 'update ']) {
      assert.ok(!code.includes(banned), `migration must not contain "${banned}"`);
    }
  });

  await db.exec(migration);
  await db.exec(migration); // safe to run twice

  await check('every switch starts off on the existing row', async () => {
    const row = (await db.query('select * from platform_settings where id = 1')).rows[0];
    for (const name of SWITCHES) assert.equal(row[name], false, name);
    for (const [key, value] of Object.entries(before)) {
      if (key !== 'updated_at') assert.deepEqual(row[key], value, `${key} is unchanged`);
    }
  });

  await check('switches are required booleans with an off default', async () => {
    const { rows } = await db.query(`select column_name, data_type, is_nullable, column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'platform_settings' and column_name = any($1) order by column_name`, [SWITCHES]);
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.equal(row.data_type, 'boolean');
      assert.equal(row.is_nullable, 'NO');
      assert.equal(row.column_default, 'false');
    }
    await assert.rejects(db.query('update platform_settings set academy_quick_start_enabled = null where id = 1'));
  });

  await check('each switch turns on and off on its own', async () => {
    for (const name of SWITCHES) {
      await db.exec(`update platform_settings set ${name} = true where id = 1`);
      const row = (await db.query('select * from platform_settings where id = 1')).rows[0];
      for (const other of SWITCHES) assert.equal(row[other], other === name, `${other} after turning on ${name}`);
      await db.exec(`update platform_settings set ${name} = false where id = 1`);
    }
  });
} finally {
  await db.close();
}
