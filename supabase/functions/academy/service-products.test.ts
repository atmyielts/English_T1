import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { refuseServiceProduct, type ServiceProductDb } from './service-products.ts';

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

Deno.test('both grant actions ask before they write, with a client that can read products', async () => {
  const source = (await Deno.readTextFile(new URL('./index.ts', import.meta.url))).replaceAll('\r\n', '\n');
  for (const [action, table] of [['upsert_offer_grant', 'academy_offer_grants'], ['grant_contact', 'academy_entitlements']]) {
    const body = source.slice(source.indexOf(`if (actionBody === "${action}")`));
    const check = body.indexOf('await refuseServiceProduct(makeOfficeClient({}), userId, resourceType, resourceId)');
    assert(check > 0 && check < body.indexOf(`.from("${table}")`), action);
  }
});
