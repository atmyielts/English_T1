// Runs the real Noeos migrations in an in-memory PostgreSQL (PGlite) and uses them the way a browser does:
// as `authenticated` with a person's id, or as `anon`. No hosted database is touched.
// Run: node apps/noeos/test/db.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { checkoutUrl, EACH, FREE, NOEOS_PLANS, NOEOS_PRODUCT_ID, PLUS } from '../src/plans.ts';

const migration = (name) => readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8');
const noeos = migration('20261222090000_noeos.sql'), plans = migration('20261222090100_noeos_plans.sql');
// The counter is Schood's own, taken from its migration so this test notices if it changes.
const counter = migration('20261030160000_schood_ai_system_and_public_routes.sql').match(/create table if not exists public\.ai_rate_limits[\s\S]*?grant execute on function public\.ai_rate_take[^;]*;/)[0];

const db = new PGlite();
const [ann, ben, cy, dee, eve] = ['1', '2', '3', '4', '5'].map((n) => `${n.repeat(8)}-${n.repeat(4)}-4${n.repeat(3)}-8${n.repeat(3)}-${n.repeat(12)}`);
const home = (user) => user.replace(/^./, 'a');
const FUNCTIONS = ['noeos_me', 'noeos_save', 'noeos_put_source', 'noeos_drop_source', 'noeos_drop_space', 'noeos_list', 'noeos_get', 'noeos_share', 'noeos_unshare', 'noeos_open', 'noeos_forget'];
const PRIVATE = ['noeos_plan', 'noeos_limits', 'noeos_full', 'noeos_turn'];

/** Runs a query as somebody: a person's id, or null for a visitor without an account. */
const as = (who, sql, params = []) => db.transaction(async (tx) => {
  await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [who ?? '']);
  await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
  return (await tx.query(sql, params)).rows;
});
/** Calls a function by its argument names, as supabase-js does. */
const rpc = async (who, name, args = {}) => {
  const keys = Object.keys(args), cast = { p_body: 'jsonb', p_ids: 'text[]', p_since: 'timestamptz' };
  const rows = await as(who, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}${cast[k] ? `::${cast[k]}` : ''}`).join(', ')}) as value`,
    keys.map((k) => (cast[k] === 'jsonb' && args[k] !== null ? JSON.stringify(args[k]) : args[k])));
  return rows[0].value;
};
const refused = (promise, what) => assert.rejects(promise, (error) => { assert.match(error.message, what); return true; });
const space = (title, more = {}) => ({ title, pages: [], ideas: [], questions: [], attempts: [], ...more });
const save = (who, p_id, p_rev, p_body) => rpc(who, 'noeos_save', { p_id, p_rev, p_body });
const book = (who, p_id, p_space, p_body, p_kind = 'text') => rpc(who, 'noeos_put_source', { p_id, p_space, p_title: 'A book', p_kind, p_body: { id: p_id, text: p_body } });
/** How many bytes the account counts for a book with this text. */
const weight = (p_id, text) => Buffer.byteLength(`{"id": "${p_id}", "text": "${text}"}`);
/** Gives or changes Plus the way the checkout does: one entitlement for the buyer's own workspace. */
const plus = (who, ends, { source = 'click', active = true } = {}) => db.query(`insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, is_active, starts_at, ends_at, source)
  values ($1, $2, 'product', $3, $4, now() - interval '40 days', now() + $5::interval, $6)
  on conflict (tenant_id, resource_type, resource_id) do update set is_active = excluded.is_active, ends_at = excluded.ends_at, source = excluded.source`, [who, home(who), NOEOS_PRODUCT_ID, active, ends, source]);
/** Lets the minute pass. */
const later = () => db.exec('delete from public.ai_rate_limits');
let passed = 0;
const check = async (name, run) => { await later(); await run(); passed += 1; console.log(`PASS: ${name}`); };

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

try {
  await check('both migrations run, and a second run changes nothing', async () => {
    for (const sql of [noeos, plans]) await db.exec(sql);
    await db.query('update public.plans set amount = 40000 where id = $1', [NOEOS_PLANS[0].id]);
    await db.exec('update public.noeos_settings set room_bytes = 200000000');
    for (const sql of [noeos, plans]) await db.exec(sql);
    assert.equal((await db.query('select amount from public.plans where id = $1', [NOEOS_PLANS[0].id])).rows[0].amount, 40000, 'a price edited later stays');
    assert.equal(Number((await db.query('select room_bytes from public.noeos_settings')).rows[0].room_bytes), 200000000);
    await db.query('update public.plans set amount = $2 where id = $1', [NOEOS_PLANS[0].id, NOEOS_PLANS[0].amount]);
    assert.deepEqual((await db.query('select public.account_personal_erasure_tables() as t')).rows[0].t, ['user_profiles', 'noeos_shares', 'noeos_sources', 'noeos_spaces']);
  });

  await check('the catalogue and src/plans.ts say the same', async () => {
    const id = (s) => createHash('md5').update(s).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
    assert.equal(NOEOS_PRODUCT_ID, id('schood-product:noeos'));
    const { rows } = await db.query("select id, metadata->>'slug' as slug, name, amount, duration_days as days from public.plans where product_id = $1 order by amount", [NOEOS_PRODUCT_ID]);
    assert.deepEqual(rows, NOEOS_PLANS.map((p) => ({ id: p.id, slug: p.slug, name: p.name, amount: p.amount, days: p.days })));
    for (const p of NOEOS_PLANS) assert.equal(p.id, id(`schood-plan:${p.slug}`));
    assert.equal(NOEOS_PLANS[1].amount, NOEOS_PLANS[0].amount * 10);
    for (const [on, want] of [[false, FREE], [true, PLUS]]) {
      const said = (await db.query('select public.noeos_limits($1) as l', [on])).rows[0].l;
      assert.deepEqual(said, { ...want, ...EACH });
    }
    const url = new URL(checkoutUrl(NOEOS_PLANS[0].id, 'https://noeos.schood.online/desk?a=1'));
    assert.deepEqual([url.origin + url.pathname, url.searchParams.get('returnTo'), url.searchParams.get('product')], ['https://schood.online/checkout', 'https://noeos.schood.online/desk?a=1', 'noeos']);
  });

  await check('a new person is free, with nothing used', async () => {
    assert.deepEqual(await rpc(ann, 'noeos_me'), { plan: 'free', until: null, ended: null, spaces: 0, bytes: 0, shares: 0, limits: { ...FREE, ...EACH } });
    assert.deepEqual(await rpc(ann, 'noeos_list'), []);
    assert.deepEqual(await rpc(ann, 'noeos_get', { p_ids: ['nothing1'] }), []);
  });

  await check('a space is saved, changed and read back', async () => {
    const first = await save(ann, 'algebra1', 0, space('Algebra'));
    assert.deepEqual([first.ok, first.rev], [true, 1]);
    const second = await save(ann, 'algebra1', 1, space('Algebra', { ideas: [{ id: 'i1', name: 'Roots' }] }));
    assert.deepEqual([second.ok, second.rev], [true, 2]);
    const [got] = await rpc(ann, 'noeos_get', { p_ids: ['algebra1'] });
    assert.deepEqual([got.rev, got.body.ideas[0].name, got.deleted_at, got.sources], [2, 'Roots', null, []]);
    // The same save again, as after a lost answer: no conflict, no new version.
    assert.equal((await save(ann, 'algebra1', 1, got.body)).rev, 2);
  });

  await check('two devices never overwrite each other', async () => {
    const phone = await save(ann, 'algebra1', 2, space('Algebra from the phone'));
    assert.equal(phone.rev, 3);
    const laptop = await save(ann, 'algebra1', 2, space('Algebra from the laptop'));
    assert.deepEqual([laptop.ok, laptop.reason, laptop.rev, laptop.body.title, laptop.deleted], [false, 'conflict', 3, 'Algebra from the phone', false]);
    assert.equal((await save(ann, 'algebra1', laptop.rev, space('Both'))).rev, 4);
    // A device that made a space with the same id without knowing is told too.
    assert.equal((await save(ann, 'algebra1', 0, space('Unaware'))).reason, 'conflict');
  });

  await check('wrong shapes and sizes are turned away', async () => {
    await refused(save(ann, "x'; drop", 0, space('a')), /bad_id/);
    await refused(save(ann, 'abc', 0, space('a')), /bad_id/);
    for (const bad of [null, [], 'text', {}, { ...space('a'), pages: {} }, { ...space('a'), title: 5 }]) await refused(save(ann, 'shape001', 0, bad), /bad_body/);
    const big = await save(ann, 'big00001', 0, space('a', { pages: [{ id: 'p', text: 'x'.repeat(EACH.space) }] }));
    assert.deepEqual(big, { ok: false, reason: 'size', limit: EACH.space });
    await refused(book(ann, 'book0001', 'algebra1', 'text', 'program'), /bad_source/);
    assert.equal((await book(ann, 'book0001', 'algebra1', 'x'.repeat(EACH.source + 1))).reason, 'size');
    assert.equal((await rpc(ann, 'noeos_me')).spaces, 1);
  });

  await check('changes are found by asking what is new', async () => {
    const all = await rpc(ann, 'noeos_list');
    assert.deepEqual(all.map((s) => [s.id, s.rev, s.deleted, s.deleted_at]), [['algebra1', 4, false, null]]);
    assert.deepEqual(await rpc(ann, 'noeos_list', { p_since: all[0].updated_at }), []);
    await save(ann, 'biology1', 0, space('Biology'));
    const fresh = await rpc(ann, 'noeos_list', { p_since: all[0].updated_at });
    assert.deepEqual(fresh.map((s) => s.id), ['biology1']);
    await refused(rpc(ann, 'noeos_get', { p_ids: Array.from({ length: 51 }, (_, i) => `space${i}00`) }), /too_many/);
  });

  await check('a book is stored once, listed, read by its owner and counted', async () => {
    const bytes = weight('book0001', 'Йўқ');
    assert.deepEqual(await book(ann, 'book0001', 'algebra1', 'Йўқ'), { ok: true, bytes }, 'bytes, not letters');
    assert.deepEqual(await book(ann, 'book0001', 'algebra1', 'Йўқ'), { ok: true, bytes }, 'sending it again is fine');
    assert.equal((await book(ann, 'book0001', 'algebra1', 'other')).reason, 'taken');
    assert.equal((await book(ann, 'book0002', 'nowhere1', 'text')).reason, 'no_space');
    const [got] = await rpc(ann, 'noeos_get', { p_ids: ['algebra1'] });
    assert.deepEqual(got.sources.map(({ id, title, kind, bytes }) => ({ id, title, kind, bytes })), [{ id: 'book0001', title: 'A book', kind: 'text', bytes }]);
    assert.equal((await as(ann, 'select body from public.noeos_sources where id = $1', ['book0001']))[0].body.text, 'Йўқ');
    assert.equal((await rpc(ann, 'noeos_me')).bytes, bytes);
  });

  await check('the free plan holds 3 spaces and 20 MB, and still saves what is there', async () => {
    assert.equal((await save(ann, 'chemist1', 0, space('Chemistry'))).ok, true);
    assert.deepEqual(await save(ann, 'drawing1', 0, space('Drawing')), { ok: false, reason: 'limit', limit: 3, used: 3 });
    assert.equal((await save(ann, 'chemist1', 1, space('Chemistry again'))).rev, 2);
    const chunk = 'x'.repeat(EACH.source - 100);
    assert.equal((await book(ann, 'book0011', 'algebra1', chunk)).ok, true);
    assert.equal((await book(ann, 'book0012', 'algebra1', chunk)).ok, true);
    assert.deepEqual(await book(ann, 'book0013', 'algebra1', chunk), { ok: false, reason: 'limit', limit: FREE.bytes, used: 2 * weight('book0011', chunk) + weight('book0001', 'Йўқ') });
    assert.deepEqual(await rpc(ann, 'noeos_drop_source', { p_id: 'book0012' }), { ok: true });
    assert.equal((await rpc(ann, 'noeos_drop_source', { p_id: 'book0012' })).reason, 'none');
    assert.equal((await book(ann, 'book0013', 'algebra1', chunk)).ok, true, 'a removed book gives its room back');
  });

  await check('Plus opens more room, and when it ends everything stays', async () => {
    await plus(ann, '20 days');
    const me = await rpc(ann, 'noeos_me');
    assert.deepEqual([me.plan, me.limits.spaces, me.limits.bytes, me.ended], ['plus', null, PLUS.bytes, null]);
    assert.ok(Date.parse(me.until) > Date.now());
    for (const id of ['drawing1', 'english1']) assert.equal((await save(ann, id, 0, space(id))).ok, true);
    assert.equal((await book(ann, 'book0014', 'algebra1', 'x'.repeat(EACH.source - 100))).ok, true);

    await plus(ann, '-1 day');
    const after = await rpc(ann, 'noeos_me');
    assert.deepEqual([after.plan, after.until, after.limits.spaces, after.spaces], ['free', null, 3, 5]);
    assert.ok(Date.parse(after.ended) < Date.now());
    assert.equal((await save(ann, 'english1', 1, space('Still mine to change'))).rev, 2);
    assert.equal((await rpc(ann, 'noeos_get', { p_ids: ['english1'] }))[0].body.title, 'Still mine to change');
    assert.deepEqual(await save(ann, 'french01', 0, space('French')), { ok: false, reason: 'limit', limit: 3, used: 5 });
    assert.equal((await book(ann, 'book0015', 'algebra1', 'more')).reason, 'limit');
  });

  await check('only a real plan in date counts', async () => {
    const plan = async () => (await rpc(cy, 'noeos_me')).plan;
    await plus(cy, '3 days', { source: 'trial' });
    assert.equal(await plan(), 'free', 'Noeos has no trial');
    await plus(cy, '30 days', { active: false });
    assert.equal(await plan(), 'free', 'taken back after a refund');
    await db.query("insert into public.academy_entitlements (user_id, grant_type, resource_type, resource_id, expires_at) values ($1, 'product_access', 'product', $2, now() + interval '5 days')", [cy, NOEOS_PRODUCT_ID]);
    assert.equal(await plan(), 'plus', 'given by a teacher or a centre');
    await db.query("update public.academy_entitlements set status = 'revoked'");
    assert.equal(await plan(), 'free');
    await db.query('insert into public.entitlements (user_id, tenant_id, resource_type, resource_id) values ($1, $2, $3, $4)', [cy, home(cy), 'product', '99999999-9999-4999-8999-999999999999']);
    assert.equal(await plan(), 'free', 'another product');
    await db.query('update public.entitlements set is_active = true, ends_at = null where user_id = $1 and resource_id = $2', [cy, NOEOS_PRODUCT_ID]);
    const me = await rpc(cy, 'noeos_me');
    assert.deepEqual([me.plan, me.until], ['plus', null], 'without an end');
  });

  await check('a deleted space frees its place, takes its books and links along, and other devices hear of it', async () => {
    const before = await rpc(ann, 'noeos_list'), rev = before.find((s) => s.id === 'algebra1').rev;
    const { slug } = await rpc(ann, 'noeos_share', { p_space: 'algebra1', p_body: space('Algebra') });
    assert.deepEqual(await rpc(ann, 'noeos_drop_space', { p_id: 'algebra1' }), { ok: true, rev: rev + 1 });
    assert.deepEqual(await rpc(ann, 'noeos_drop_space', { p_id: 'algebra1' }), { ok: true, rev: rev + 1 }, 'twice is the same as once');
    assert.equal((await rpc(ann, 'noeos_drop_space', { p_id: 'unknown1' })).reason, 'none');
    const me = await rpc(ann, 'noeos_me');
    assert.deepEqual([me.spaces, me.bytes, me.shares], [4, 0, 0]);
    assert.equal(await rpc(null, 'noeos_open', { p_slug: slug }), null);
    const news = await rpc(ann, 'noeos_list', { p_since: before.at(-1).updated_at });
    assert.equal(news.length, 1); assert.ok(news[0].deleted && news[0].deleted_at);
    assert.equal((await rpc(ann, 'noeos_get', { p_ids: ['algebra1'] }))[0].body, null);
    // A device that was away and still has it is told, and may bring it back while there is a place.
    const late = await save(ann, 'algebra1', rev, space('From a phone in a drawer'));
    assert.deepEqual(late, { ok: false, reason: 'conflict', rev: rev + 1, body: null, deleted: true });
    assert.equal((await save(ann, 'algebra1', late.rev, space('Back'))).reason, 'limit');
    for (const id of ['drawing1', 'english1']) await rpc(ann, 'noeos_drop_space', { p_id: id });
    assert.equal((await save(ann, 'algebra1', late.rev, space('Back'))).rev, rev + 2);
  });

  let slug = '';
  await check('a course is shared by a link nobody can guess, without the answers', async () => {
    const made = await rpc(ann, 'noeos_share', { p_space: 'algebra1', p_body: space('  Algebra for friends ', { attempts: [{ id: 'a', right: false }], runs: [{ id: 'r', right: 3, of: 10 }], placed: 5, pages: [{ id: 'p1', title: 'Roots' }] }) });
    slug = made.slug;
    assert.match(slug, /^[A-Za-z0-9_-]{22}$/);
    const seen = await rpc(null, 'noeos_open', { p_slug: slug });
    assert.deepEqual(Object.keys(seen).sort(), ['body', 'title']);
    assert.deepEqual([seen.title, seen.body.pages[0].title, Object.keys(seen.body).sort().join(' ')], ['Algebra for friends', 'Roots', 'ideas pages questions title']);
    assert.equal((await rpc(ben, 'noeos_open', { p_slug: slug })).title, 'Algebra for friends');
    await rpc(ann, 'noeos_open', { p_slug: slug });
    assert.deepEqual(await as(ann, 'select opened, closed_at from public.noeos_shares where slug = $1', [slug]), [{ opened: 2, closed_at: null }], 'the owner is not counted');
    // It is a copy: changing the space changes nothing in it.
    const spaces = await rpc(ann, 'noeos_list');
    await save(ann, 'algebra1', spaces.find((s) => s.id === 'algebra1').rev, space('Renamed'));
    assert.equal((await rpc(null, 'noeos_open', { p_slug: slug })).title, 'Algebra for friends');
    for (const wrong of ['', 'x', slug.slice(0, 21), `${slug}a`, null]) assert.equal(await rpc(null, 'noeos_open', { p_slug: wrong }), null);
    await refused(rpc(ann, 'noeos_share', { p_space: 'algebra1', p_body: space(' ') }), /title_needed/);
    assert.equal((await rpc(ann, 'noeos_share', { p_space: 'nowhere1', p_body: space('a') })).reason, 'no_space');
    assert.equal((await rpc(ann, 'noeos_share', { p_space: 'algebra1', p_body: space('a', { pages: [{ text: 'x'.repeat(EACH.share) }] }) })).reason, 'size');
  });

  await check('nobody reads or changes what is not theirs', async () => {
    await book(ann, 'secret01', 'algebra1', 'private');
    for (const table of ['noeos_spaces', 'noeos_sources', 'noeos_shares']) {
      assert.ok((await as(ann, `select 1 from public.${table}`)).length > 0, `${table}: own rows`);
      assert.deepEqual(await as(ben, `select * from public.${table}`), [], `${table}: someone else's`);
      await refused(as(null, `select * from public.${table}`), /permission denied/);
      for (const who of [ann, ben, null]) {
        await refused(as(who, `delete from public.${table}`), /permission denied/);
        await refused(as(who, `update public.${table} set user_id = user_id`), /permission denied/);
        await refused(as(who, `insert into public.${table} (user_id) values ($1)`, [ann]), /permission denied/);
      }
    }
    for (const who of [ann, null]) await refused(as(who, 'select * from public.noeos_settings'), /permission denied/);
    assert.deepEqual(await rpc(ben, 'noeos_list'), []);
    assert.deepEqual(await rpc(ben, 'noeos_get', { p_ids: ['algebra1'] }), []);
    assert.equal((await rpc(ben, 'noeos_me')).bytes, 0);
    assert.equal((await rpc(ben, 'noeos_drop_space', { p_id: 'algebra1' })).reason, 'none');
    assert.equal((await rpc(ben, 'noeos_drop_source', { p_id: 'secret01' })).reason, 'none');
    assert.equal((await rpc(ben, 'noeos_unshare', { p_slug: slug })).reason, 'none');
    assert.equal((await rpc(ben, 'noeos_share', { p_space: 'algebra1', p_body: space('Stolen') })).reason, 'no_space');
    assert.equal((await book(ben, 'book0001', 'algebra1', 'x')).reason, 'no_space');
    // The same ids in two accounts are two different things.
    assert.equal((await save(ben, 'algebra1', 0, space("Ben's"))).rev, 1);
    assert.equal((await book(ben, 'secret01', 'algebra1', 'mine')).ok, true);
    assert.equal((await rpc(ann, 'noeos_get', { p_ids: ['algebra1'] }))[0].body.title, 'Renamed');
    assert.equal((await as(ann, 'select body from public.noeos_sources where id = $1', ['secret01']))[0].body.text, 'private');
    await rpc(ben, 'noeos_forget');
    assert.equal((await rpc(ann, 'noeos_me')).spaces, 3);
  });

  await check('without an account only a shared course opens, and nobody calls the inner functions', async () => {
    const { rows } = await db.query("select p.proname as name, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as person, p.prosecdef as definer, p.proconfig as config from pg_proc p where p.proname like 'noeos%' order by 1");
    assert.deepEqual(rows.map((r) => r.name).sort(), [...FUNCTIONS, ...PRIVATE].sort());
    for (const r of rows) {
      assert.equal(r.anon, r.name === 'noeos_open', `${r.name} for a visitor`);
      assert.equal(r.person, FUNCTIONS.includes(r.name), `${r.name} for a person`);
      assert.deepEqual(r.config, ['search_path=""'], `${r.name} looks nothing up by chance`);
    }
    await refused(rpc(null, 'noeos_save', { p_id: 'algebra1', p_rev: 0, p_body: space('a') }), /permission denied/);
    // A token without a person in it.
    const nobody = db.transaction(async (tx) => { await tx.exec('set local role authenticated'); await tx.query('select public.noeos_save($1, 0, $2)', ['algebra1', JSON.stringify(space('a'))]); });
    await refused(nobody, /sign_in_needed/);
  });

  await check('a link is closed by its owner, and what it showed is removed', async () => {
    assert.deepEqual(await rpc(ann, 'noeos_unshare', { p_slug: slug }), { ok: true });
    assert.equal(await rpc(null, 'noeos_open', { p_slug: slug }), null);
    const [row] = await as(ann, 'select body, closed_at from public.noeos_shares where slug = $1', [slug]);
    assert.deepEqual(row.body, {}); assert.ok(row.closed_at);
  });

  await check('too much at once is slowed down', async () => {
    await save(dee, 'space001', 0, space('0'));
    let last;
    for (let i = 1; i <= 120; i++) last = await save(dee, 'space001', i, space(String(i)));
    assert.deepEqual([last.ok, last.reason], [false, 'slow']); assert.ok(Date.parse(last.retry_at) > Date.now() - 1000);
    assert.equal((await rpc(dee, 'noeos_drop_space', { p_id: 'space001' })).ok, true, 'removing always works');
    assert.equal((await save(eve, 'space001', 0, space('someone else'))).ok, true);
    await later();
    let links = 0;
    for (let i = 0; i < 25; i++) { const made = await rpc(eve, 'noeos_share', { p_space: 'space001', p_body: space('a') }); if (made.ok) links++; else last = made; }
    assert.deepEqual([links, last.reason], [20, 'slow']);
    await later();
    assert.deepEqual(await rpc(eve, 'noeos_share', { p_space: 'space001', p_body: space('a') }), { ok: false, reason: 'limit', limit: 20, used: 20 });
  });

  await check('Noeos never fills the database it shares with the rest of Schood', async () => {
    await db.exec('update public.noeos_settings set room_bytes = 0');
    assert.deepEqual(await save(cy, 'newspace', 0, space('a')), { ok: false, reason: 'full' });
    assert.equal((await book(eve, 'book0001', 'space001', 'x')).reason, 'full');
    assert.equal((await save(eve, 'space001', 1, space('still saved'))).ok, true);
    await db.exec('update public.noeos_settings set room_bytes = 104857600');
    assert.equal((await save(cy, 'newspace', 0, space('a'))).ok, true);
  });

  await check('forgetting removes everything of one person, and so does closing the account', async () => {
    assert.deepEqual(await rpc(ann, 'noeos_forget'), { ok: true });
    for (const table of ['noeos_spaces', 'noeos_sources', 'noeos_shares']) assert.equal((await db.query(`select 1 from public.${table} where user_id = $1`, [ann])).rows.length, 0);
    const other = await save(ann, 'algebra1', 7, space('On another phone'));
    assert.deepEqual([other.reason, other.rev, other.deleted], ['conflict', 0, true]);
    assert.ok((await rpc(eve, 'noeos_me')).spaces > 0);
    await db.query('delete from public.entitlements where user_id = $1', [eve]);
    await db.query('delete from public.users where id = $1', [eve]);
    assert.equal((await db.query('select 1 from public.noeos_spaces where user_id = $1 union all select 1 from public.noeos_shares where user_id = $1', [eve])).rows.length, 0);
  });

  console.log(`${passed} checks passed`);
} finally {
  await db.close();
}
