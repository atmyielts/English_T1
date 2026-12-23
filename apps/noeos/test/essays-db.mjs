// The part of Schood English that “Take to Noeos” reads, cut from its own migration, so that the rule about who may read an
// essay is the real one. Used by essays.test.mjs.
import { ann, as, ben, db, eve, migration } from './db.mjs';

const sql = migration('20260420123000_english_listening_writing_phase2.sql').replaceAll('\r\n', '\n'), a = sql.indexOf('create table if not exists public.writing_drafts ('), b = sql.indexOf('\ndo $$', a);
if (a < 0 || b < 0) throw new Error('the writing tables are not where they were');
await db.exec(`
  create table if not exists public.languages(id uuid primary key); create table if not exists public.learning_attempts(id uuid primary key);
  create table public.writing_prompts(id uuid primary key, title text not null, slug text not null);
  create or replace function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
  -- Eve looks after the service.
  create or replace function public.is_admin() returns boolean language sql stable as $$ select auth.uid() = '${eve}'::uuid $$;
  grant select on public.writing_prompts to authenticated;`);
await db.exec(sql.slice(a, b));
const LANGUAGE = '00000000-0000-4000-8000-000000000001', PRODUCT = '00000000-0000-4000-8000-000000000002', PROMPT = '00000000-0000-4000-8000-000000000003';
await db.query('insert into public.languages values ($1)', [LANGUAGE]); await db.query("insert into public.products(id, name, type) values ($1, 'Writing', 'practice')", [PRODUCT]); await db.query("insert into public.writing_prompts values ($1, 'A day out', 'a-day-out')", [PROMPT]);
/** A checked essay, as writing-workbench leaves it. */
export async function essay(who, ref, text, targets, at = '2026-12-01T10:00:00Z') {
  await db.query('insert into public.learning_attempts values ($1)', [ref]);
  const d = (await db.query("insert into public.writing_drafts(user_id, language_id, product_id, prompt_id, metadata) values ($1, $2, $3, $4, '{}') returning id", [who, LANGUAGE, PRODUCT, PROMPT])).rows[0].id;
  await db.query('insert into public.writing_revision_cycles(draft_id, user_id, revision_index, submitted_text, correction_targets, attempt_id, created_at) values ($1, $2, 1, $3, $4, $5, $6)', [d, who, text, JSON.stringify(targets), ref, at]);
}
/** What the account answers to src/app/essays.ts, as this person: the same columns and the same two conditions. */
export const read = (who, ref, user) => as(who, `select c.attempt_id, c.user_id, c.submitted_text, c.correction_targets, c.issues, c.created_at, (select jsonb_build_object('metadata', d.metadata, 'writing_prompts', (select jsonb_build_object('title', p.title, 'slug', p.slug) from public.writing_prompts p where p.id = d.prompt_id)) from public.writing_drafts d where d.id = c.draft_id) as writing_drafts
  from public.writing_revision_cycles c where c.attempt_id = $1${user ? ' and c.user_id = $2' : ''} order by c.created_at desc limit 1`, user ? [ref, user] : [ref]);
export { ann, ben, eve };
