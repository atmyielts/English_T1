import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const learner = '5707de88-d682-4811-9165-5ec273189910';
const other = '6399f0a5-bb04-43bf-b724-dbc0d7db92df';
const reviewer = '5b917045-ca2a-4d39-8b64-a55dd3058bb2';
const second = '35b0d292-5f1a-403c-b24c-8b4daf3218d2';
const version = 'b1-2026-12-v1';
const request = () => crypto.randomUUID();
const input = { choice: 1, writing: 'Please meet me by Room 7.', speaking: '' };
const result = { reading: true, writingDetail: true, speakingSample: false };
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const submit = async ({ phase = 'baseline', week = 1, id = request(), user = learner, response = input, share = true } = {}) =>
  (await one('select public.english_course_submit($1, $2, $3, $4, $5, $6, $7, true, $8) as value',
    [user, version, week, phase, id, JSON.stringify(response), JSON.stringify(result), share])).value;
const rate = async (user, id) => (await one('select public.english_course_rate($1, $2, $3, 2::smallint, 2::smallint) as value',
  [user, version, id])).value;
const language = '94bd2391-aa8c-4b73-b5b7-f6caeae1896b';
const item = '33d889f4-d578-49fb-94fb-51019e0fa217';
const marks = { scores: { task_completion: 2, organization: 1, register: 2, accuracy: 2 },
  quote: 'meet me by Room 7', note: 'Put the confirmed time after the room so the reader can act.' };
const calibrate = async (user, id, feedback = marks) => (await one(
  'select public.english_course_rate_calibrated($1,$2,$3,$4) as value', [user, version, id, JSON.stringify(feedback)],
)).value;

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table public.users(id uuid primary key, closed boolean not null default false);
    create table public.learning_attempts(user_id uuid, language_id uuid, content_item_id uuid, status text);
    grant select on public.learning_attempts to service_role;
    create function public.account_personal_erasure_tables() returns text[] language sql immutable as $$select array['example']$$;
    create function public.guard_closed_personal_record() returns trigger language plpgsql security definer as $$
      begin
        if (select closed from public.users where id = new.user_id) then raise exception 'account closed'; end if;
        return new;
      end;
    $$;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261201140000_english_guided_course.sql', import.meta.url), 'utf-8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261201180000_english_guided_pathway_progress.sql', import.meta.url), 'utf-8'));
  for (const user of [learner, other, reviewer, second]) await db.query('insert into public.users values ($1, false)', [user]);
  await db.query("insert into public.learning_attempts values ($1,$2,$3,'submitted'),($1,$2,$3,'failed'),($4,$2,$3,'started')", [learner, language, item, other]);
  assert.deepEqual((await one('select public.account_personal_erasure_tables() as tables')).tables, ['example', 'english_course_attempts']);

  await db.exec('set role authenticated');
  await assert.rejects(db.query('select * from public.english_course_attempts'), /permission denied/);
  await assert.rejects(submit(), /permission denied/);
  await assert.rejects(db.query('select * from public.english_course_samples($1, $2)', [reviewer, version]), /permission denied/);
  await assert.rejects(db.query('select * from public.english_guided_completed_activities($1,$2,$3)', [learner, language, [item]]), /permission denied/);
  await assert.rejects(db.query('select * from public.english_course_writing_feedback($1,$2)', [learner, version]), /permission denied/);
  await db.exec('set role service_role');

  const id = request();
  const baseline = await submit({ id });
  assert.equal(typeof baseline.receipt, 'string');
  assert.deepEqual(await submit({ id }), baseline);
  assert.equal((await submit({ id, response: { ...input, choice: 0 } })).code, 'request_conflict');
  assert.equal((await submit()).code, 'phase_completed');
  assert.equal((await submit({ phase: 'transfer' })).code, 'not_due');
  assert.equal((await submit({ week: 2 })).code, 'not_due');
  assert.notEqual((await submit({ user: other, id, share: false })).receipt, baseline.receipt);
  assert.ok((await submit({ phase: 'revision', share: false })).receipt);
  assert.ok((await submit({ phase: 'transfer', share: false })).receipt);
  assert.equal((await submit({ phase: 'week' })).code, 'not_due');
  assert.deepEqual((await db.query('select * from public.english_guided_completed_activities($1,$2,$3)', [learner, language, [item]])).rows, [{ content_item_id: item }]);
  assert.equal(await one('select * from public.english_guided_completed_activities($1,$2,$3)', [other, language, [item]]), undefined);

  const sample = await one('select * from public.english_course_samples($1, $2)', [reviewer, version]);
  assert.deepEqual(sample, { id: baseline.receipt, week: 1, phase: 'baseline', writing: input.writing });
  assert.equal(await rate(reviewer, baseline.receipt), 'rated');
  assert.equal(await rate(reviewer, baseline.receipt), 'already_rated');
  assert.equal(await rate(second, baseline.receipt), 'rated');
  const summary = await one("select * from public.english_course_quality($1) where week = 1 and phase = 'baseline'", [version]);
  assert.equal(Number(summary.submitted), 2);
  assert.equal(Number(summary.paired_ratings), 1);
  assert.equal(Number(summary.detail_rater_matches), 1);
  const transfer = await one("select * from public.english_course_quality($1) where week = 1 and phase = 'transfer'", [version]);
  assert.equal(Number(transfer.paired_baselines), 1);
  assert.equal(Number(transfer.reading_improved), 0);
  assert.equal(await calibrate(learner, baseline.receipt), 'not_found');
  assert.equal(await calibrate(reviewer, baseline.receipt, { ...marks, quote: 'This text is absent.' }), 'invalid_feedback');
  assert.equal(await calibrate(reviewer, baseline.receipt), 'rated');
  assert.equal(await calibrate(reviewer, baseline.receipt), 'already_rated');
  assert.equal(await one('select * from public.english_course_writing_feedback($1,$2)', [learner, version]), undefined);
  assert.equal(await calibrate(second, baseline.receipt, { ...marks, scores: { ...marks.scores, organization: 2 } }), 'rated');
  assert.equal((await one('select * from public.english_course_writing_feedback($1,$2)', [learner, version])).feedback.length, 2);
  assert.equal(await one('select * from public.english_course_writing_feedback($1,$2)', [other, version]), undefined);
  assert.equal(Number((await one("select agreed from public.english_course_calibration_summary($1) where criterion = 'organization'", [version])).agreed), 0);
  assert.equal(Number((await one("select agreed from public.english_course_calibration_summary($1) where criterion = 'register'", [version])).agreed), 1);
  await db.query('update public.english_course_attempts set share_for_review = false where id = $1', [baseline.receipt]);
  assert.equal(await rate(reviewer, baseline.receipt), 'not_found');
  assert.equal(await one('select * from public.english_course_samples($1, $2)', [reviewer, version]), undefined);
  assert.equal(await one('select * from public.english_course_calibration_samples($1, $2)', [reviewer, version]), undefined);
  assert.equal(await one('select * from public.english_course_writing_feedback($1,$2)', [learner, version]), undefined);

  await db.exec('reset role');
  await db.query("update public.english_course_attempts set submitted_at = now() - interval '29 days' where user_id = $1", [learner]);
  await db.exec('set role service_role');
  assert.ok((await submit({ week: 2 })).receipt);
  assert.equal((await submit({ phase: 'month' })).code, 'not_due');
  assert.ok((await submit({ phase: 'week' })).receipt);
  assert.ok((await submit({ phase: 'month' })).receipt);

  await db.exec('reset role');
  await db.query('update public.users set closed = true where id = $1', [other]);
  await db.exec('set role service_role');
  await assert.rejects(submit({ user: other, phase: 'revision' }), /account closed/);
  await db.exec('reset role');
  await db.query('delete from public.english_course_attempts where user_id = $1', [learner]);
  assert.equal(Number((await one('select count(*) from public.english_course_ratings')).count), 0);
  console.log('English course database checks passed.');
} finally {
  await db.close();
}
