// Runs the real picture migration in an in-memory PostgreSQL (PGlite).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const migration = readFileSync('supabase/migrations/20261228092000_redrawn_ielts_writing_pictures.sql', 'utf8');
const db = new PGlite();
try {
  await db.exec('create table content_units(id text primary key, type text, data jsonb, metadata jsonb)');
  const unit = (id, type, path, data = {}, metadata = {}) => db.query('insert into content_units values ($1,$2,$3,$4)',
    [id, type, JSON.stringify({ ...data, storage: { provider: 's3', bucket: 'old', path } }), metadata && JSON.stringify(metadata)]);
  const old = (n) => `contentgen/ielts/2026-11-23/schood-lrw-${n}/media/writing-task-1.png`;
  await unit('a', 'image', old('08'), { alt: 'The y-axis ranges from 30 to 50.' }, { chart_type: 'bar_chart', width: 2000 });
  await unit('b', 'image', 'ielts-library/writing/4_test/image.png', { alt: 'x' }, null);
  await unit('c', 'image', 'ielts-library/writing/1_test/image.png', { alt: 'x' });
  await unit('d', 'audio', old('09'));
  const untouched = (await db.query("select * from content_units where id in ('c','d') order by id")).rows;
  await db.exec(migration);
  await db.exec(migration); // safe to run twice

  const { rows: [a, b, ...rest] } = await db.query('select * from content_units order by id');
  assert.deepEqual(a.data.storage, { provider: 'supabase', bucket: 'ielts-assets', path: 'contentgen/ielts/2026-12-23/schood-lrw-08/writing-task-1.png' });
  assert.equal(a.data.alt, 'The y-axis ranges from 0 to 50.');
  assert.equal(a.metadata.chart_type, 'bar_chart');
  assert.equal(a.metadata.previous_storage.path, old('08'));
  assert.match(a.metadata.sha256, /^[0-9a-f]{64}$/);
  assert.equal(b.metadata.previous_storage.path, 'ielts-library/writing/4_test/image.png');
  assert.deepEqual(rest, untouched);
  assert.equal(new Set(migration.match(/contentgen\/ielts\/2026-12-23\/[^']+/g)).size, 41);
  console.log('PASS: 41 pictures repointed, nothing else touched, old places kept');
} finally {
  await db.close();
}
