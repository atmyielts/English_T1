import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { refuseServiceProduct, refuseServiceProductOffer, type ServiceProductDb } from './service-products.ts';

const AI = '6b7cb4f9-c615-1976-3183-2f6d030f6e1c', IELTS = '00000000-0000-4000-8000-000000000001';
const roles: Record<string, string> = { owner: 'user', boss: 'admin', ops: 'admin_ops', reader: 'admin_readonly' };
const permissions: Record<string, string[]> = { ops: ['admin.portal.access', 'admin.users.manage'], reader: ['admin.portal.access'] };
function db(options: { productError?: string; userError?: string; rpcError?: boolean } = {}) {
  const reads: string[] = [];
  const client: ServiceProductDb = {
    from: (table) => ({ select: () => ({ eq: (_column: string, value: string) => ({ maybeSingle: () => {
      reads.push(table);
      const code = table === 'products' ? options.productError : options.userError;
      if (code) return Promise.resolve({ data: null, error: { code } });
      if (table === 'users') return Promise.resolve({ data: { role: roles[value] }, error: null });
      return Promise.resolve({ data: value.toLowerCase() === AI ? { metadata: { service: 'schood-ai' } } : value === IELTS ? { metadata: null } : null, error: null });
    } }) }) }),
    rpc: (_name, args) => Promise.resolve(options.rpcError ? { data: null, error: { code: 'x' } } : { data: permissions[String(args?.p_user_id)] ?? [], error: null }),
  };
  return { client, reads };
}
const status = async (user: string, type: string | null, id: string | null, options = {}) => (await refuseServiceProduct(db(options).client, user, type, id))?.status ?? null;

Deno.test('an academy cannot give Schood AI away; Schood admins who grant access can', async () => {
  for (const type of ['product', 'Product']) for (const id of [AI, AI.toUpperCase()]) assertEquals(await status('owner', type, id), 403, `${type} ${id}`);
  assertEquals((await refuseServiceProduct(db().client, 'owner', 'product', AI))?.error_code, 'service_product_not_grantable');
  assertEquals(await status('reader', 'product', AI), 403, 'reading the admin portal is not granting');
  assertEquals(await status('boss', 'product', AI), null);
  assertEquals(await status('ops', 'product', AI), null);
});

Deno.test('every other grant goes on as before', async () => {
  assertEquals(await status('owner', 'product', IELTS), null);
  assertEquals(await status('owner', 'product', crypto.randomUUID()), null, 'an unknown product');
  assertEquals(await status('owner', 'product', 'book', { productError: '22P02' }), null, 'not an id');
  const other = db({ productError: '57014' });
  for (const [type, id] of [['classroom', AI], [null, AI], ['product', null], ['course', IELTS]] as const) assertEquals(await refuseServiceProduct(other.client, 'owner', type, id), null);
  assertEquals(other.reads, [], 'without a lookup');
});

Deno.test('a failed lookup refuses', async () => {
  assertEquals(await status('owner', 'product', AI, { productError: '57014' }), 503);
  assertEquals(await status('boss', 'product', AI, { userError: '57014' }), 503);
  assertEquals(await status('ops', 'product', AI, { rpcError: true }), 503);
});

/** Offers of one academy with the products in their grants. */
function offers(grants: Record<string, string[]>, options: { grantsError?: boolean; productError?: boolean } = {}) {
  const base = db().client;
  const client: ServiceProductDb = { rpc: base.rpc, from: (table) => {
    if (table === 'users') return base.from(table);
    const eqs: Record<string, string> = {};
    const query = {
      select: () => query,
      eq: (column: string, value: string) => { eqs[column] = value; return query; },
      not: () => { const rows = eqs.academy_id === 'a1' ? (grants[eqs.offer_id] ?? []).map((resource_id) => ({ resource_id })) : []; return Promise.resolve(options.grantsError ? { data: null, error: { code: '57014' } } : { data: rows, error: null }); },
      in: (_column: string, ids: string[]) => Promise.resolve(options.productError ? { data: null, error: { code: '57014' } } : { data: ids.filter((id) => id === AI || id === IELTS).map((id) => ({ id, metadata: id === AI ? { service: 'schood-ai' } : null })), error: null }),
    };
    return query;
  } };
  return client;
}

Deno.test('an offer that holds Schood AI cannot be marked paid by the academy', async () => {
  const held = { plain: [IELTS, crypto.randomUUID()], empty: [], mixed: [IELTS, AI] };
  const offer = async (user: string, id: string | null, options = {}) => (await refuseServiceProductOffer(offers(held, options), user, 'a1', id))?.status ?? null;
  assertEquals(await offer('owner', 'mixed'), 403);
  assertEquals((await refuseServiceProductOffer(offers(held), 'owner', 'a1', 'mixed'))?.error_code, 'service_product_not_grantable');
  assertEquals(await offer('reader', 'mixed'), 403);
  for (const admin of ['boss', 'ops']) assertEquals(await offer(admin, 'mixed'), null, admin);
  for (const id of ['plain', 'empty', null]) assertEquals(await offer('owner', id), null, String(id));
  assertEquals([await offer('owner', 'plain', { grantsError: true }), await offer('owner', 'plain', { productError: true })], [503, 503], 'a failed lookup refuses');
});

Deno.test('every path that writes academy grants or entitlements asks first', async () => {
  const source = (await Deno.readTextFile(new URL('./index.ts', import.meta.url))).replaceAll('\r\n', '\n');
  const paid = source.slice(source.indexOf('if (actionBody === "mark_payment_paid")'));
  const check = paid.indexOf('await refuseServiceProductOffer(makeOfficeClient({}), userId, academyId, paymentRow.offer_id');
  assert(check > 0 && check < paid.indexOf('sb.rpc("apply_academy_payment"'));
  // The writes known today: a new one must be looked at here, and added above if it can carry a product.
  const writes = [...source.matchAll(/from\("(academy_offer_grants|academy_entitlements)"\)\s*\.(insert|update|upsert)\(([^;]{0,60})/g)].map((match) => `${match[1]}.${match[2]}`);
  assertEquals(writes.sort(), ['academy_entitlements.insert', 'academy_offer_grants.insert', 'academy_offer_grants.insert', 'academy_offer_grants.update']);
  assertEquals(source.split('"apply_academy_payment"').length - 1, 1, 'one place marks a payment paid');
  assert(/from\("academy_offer_grants"\)\.insert\(\{[^}]*grant_type: "classroom_access",\s*resource_type: "classroom"/.test(source), 'the grant made with an offer is its classroom');
});

Deno.test('both grant actions ask before they write, with a client that can read products', async () => {
  const source = (await Deno.readTextFile(new URL('./index.ts', import.meta.url))).replaceAll('\r\n', '\n');
  for (const [action, table] of [['upsert_offer_grant', 'academy_offer_grants'], ['grant_contact', 'academy_entitlements']]) {
    const body = source.slice(source.indexOf(`if (actionBody === "${action}")`));
    const check = body.indexOf('await refuseServiceProduct(makeOfficeClient({}), userId, resourceType, resourceId)');
    assert(check > 0 && check < body.indexOf(`.from("${table}")`), action);
  }
});
