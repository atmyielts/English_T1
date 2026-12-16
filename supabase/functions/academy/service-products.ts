import { resolvePermissions } from '../_shared/admin-access.ts';

// deno-lint-ignore no-explicit-any
export type ServiceProductDb = { from: (table: string) => any; rpc: (name: string, args?: any) => any };
export type ServiceProductRefusal = { status: 403 | 503; error: string; error_code: string };

const unavailable: ServiceProductRefusal = { status: 503, error: 'Product verification is temporarily unavailable. Try again.', error_code: 'product_check_unavailable' };

/**
 * An academy gives access to its own learning products for free; Schood AI is sold by Schood and
 * every answer costs money, so an academy can neither grant it nor put it in an offer. Schood admins
 * with the right to grant access can. Null when the grant may go on, for every other resource too.
 *
 * `db` is a plain service client: the office boundary's client reads academy tables only.
 */
export async function refuseServiceProduct(db: ServiceProductDb, userId: string, resourceType: string | null, resourceId: string | null): Promise<ServiceProductRefusal | null> {
  if (resourceType?.toLowerCase() !== 'product' || !resourceId) return null;
  try {
    const product = await db.from('products').select('metadata').eq('id', resourceId).maybeSingle();
    if (product.error?.code === '22P02') return null; // not an id, so no product
    if (product.error) return unavailable;
    if ((product.data?.metadata as { service?: unknown } | null | undefined)?.service !== 'schood-ai') return null;
    const user = await db.from('users').select('role').eq('id', userId).maybeSingle();
    if (user.error) return unavailable;
    const permissions = await resolvePermissions(db, userId, String(user.data?.role ?? 'user'));
    if (permissions.includes('admin.*') || permissions.includes('admin.users.manage')) return null;
  } catch {
    return unavailable;
  }
  return { status: 403, error: 'Schood AI cannot be granted by an academy. It is sold at schood.online.', error_code: 'service_product_not_grantable' };
}
