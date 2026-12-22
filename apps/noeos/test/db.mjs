// An in-memory PostgreSQL (PGlite) with the parts of Schood that Noeos stands on. Used by db.test.mjs and two-devices.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { NOEOS_PRODUCTS } from '../src/plans.ts';

export const migration = (name) => readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8');
export const noeos = migration('20261222090000_noeos.sql'), plans = migration('20261222090100_noeos_plans.sql'), subscription = migration('20261223090000_noeos_subscription.sql');
// The counter is Schood's own, taken from its migration so this test notices if it changes.
export const counter = migration('20261030160000_schood_ai_system_and_public_routes.sql').match(/create table if not exists public\.ai_rate_limits[\s\S]*?grant execute on function public\.ai_rate_take[^;]*;/)[0];

export const db = new PGlite();
export const [ann, ben, cy, dee, eve] = ['1', '2', '3', '4', '5'].map((n) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`);
export const home = (user) => user.replace(/^./, 'a');
export const FUNCTIONS = ['noeos_me', 'noeos_save', 'noeos_put_source', 'noeos_drop_source', 'noeos_drop_space', 'noeos_list', 'noeos_get', 'noeos_share', 'noeos_unshare', 'noeos_open', 'noeos_forget', 'noeos_circle_link', 'noeos_circle_join', 'noeos_circle_leave'];
export const PRIVATE = ['noeos_held', 'noeos_ai_day', 'noeos_plan', 'noeos_limits', 'noeos_full', 'noeos_turn'];

/** Runs a query as somebody: a person's id, or null for a visitor without an account. */
export const as = (who, sql, params = []) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [who ?? '']);
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
  return (await tx.query(sql, params)).rows;
});
/** Calls a function by its argument names, as supabase-js does. */
export const rpc = async (who, name, args = {}) => {
  const keys = Object.keys(args), cast = { p_body: 'jsonb', p_ids: 'text[]', p_since: 'timestamptz', p_id: name === 'noeos_circle_leave' ? 'uuid' : undefined };
  const rows = await as(who, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}${cast[k] ? `::${cast[k]}` : ''}`).join(', ')}) as value`,
    keys.map((k) => (cast[k] === 'jsonb' && args[k] !== null ? JSON.stringify(args[k]) : args[k])));
  return rows[0].value;
};
export const refused = (promise, what) => assert.rejects(promise, (error) => { assert.match(error.message, what); return true; });
export const space = (title, more = {}) => ({ title, pages: [], ideas: [], questions: [], attempts: [], ...more });
export const save = (who, p_id, p_rev, p_body) => rpc(who, 'noeos_save', { p_id, p_rev, p_body });
export const book = (who, p_id, p_space, p_body, p_kind = 'text') => rpc(who, 'noeos_put_source', { p_id, p_space, p_title: 'A book', p_kind, p_body: { id: p_id, text: p_body } });
/** How many bytes the account counts for a book with this text. */
export const weight = (p_id, text) => Buffer.byteLength(`{"id": "${p_id}", "text": "${text}"}`);
/** Gives or changes a plan the way the checkout does: one entitlement for the buyer's own workspace. */
export const plus = (who, ends, { source = 'click', active = true, tier = 'plus' } = {}) => db.query(`insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, is_active, starts_at, ends_at, source)
  values ($1, $2, 'product', $3, $4, now() - interval '40 days', now() + $5::interval, $6)
  on conflict (tenant_id, resource_type, resource_id) do update set is_active = excluded.is_active, ends_at = excluded.ends_at, source = excluded.source`, [who, home(who), NOEOS_PRODUCTS[tier], active, ends, source]);
/** Lets the minute pass. */
export const later = () => db.exec('delete from public.ai_rate_limits');

await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  -- Supabase opens everything new in public by default, so the migration has to close it.
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.users(id uuid primary key);
  create table public.tenants(id uuid primary key);
  create table public.tenant_memberships(tenant_id uuid not null references public.tenants(id), user_id uuid not null references public.users(id) on delete cascade, status text not null default 'active', created_at timestamptz not null default now());
  create table public.products(id uuid primary key, name text not null, type text not null check (type in ('exam', 'practice', 'tool', 'course')), status text not null default 'active', description text, metadata jsonb default '{}'::jsonb);
  create table public.plans(id uuid primary key, product_id uuid not null references public.products(id), name text not null, amount integer not null, currency text not null default 'UZS', duration_days integer, is_active boolean not null default true, metadata jsonb default '{}'::jsonb);
  create table public.entitlements(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade, tenant_id uuid not null references public.tenants(id), resource_type text not null, resource_id uuid, is_active boolean not null default true, starts_at timestamptz default now(), ends_at timestamptz, source text not null default 'system', value jsonb default '{}'::jsonb, unique (tenant_id, resource_type, resource_id));
  create table public.academy_entitlements(user_id uuid references public.users(id) on delete set null, grant_type text not null, resource_type text, resource_id uuid, starts_at timestamptz not null default now(), expires_at timestamptz, status text not null default 'active');
  -- Stand-ins for the account-closure helpers the migration registers with.
  create function public.account_personal_erasure_tables() returns text[] language sql immutable as $$ select array['user_profiles']::text[] $$;
  create function public.guard_closed_personal_record() returns trigger language plpgsql as $$ begin return new; end $$;
`);
for (const who of [ann, ben, cy, dee, eve]) {
  await db.query('insert into public.users values ($1)', [who]);
  await db.query('insert into public.tenants values ($1)', [home(who)]);
  await db.query('insert into public.tenant_memberships (tenant_id, user_id) values ($1, $2)', [home(who), who]);
}
await db.exec(counter);
