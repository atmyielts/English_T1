import { resolvePermissions } from '../_shared/admin-access.ts';

// deno-lint-ignore no-explicit-any
export type ServiceProductDb = { from: (table: string) => any; rpc: (name: string, args?: any) => any };
export type ServiceProductRefusal = { status: 403 | 503; error: string; error_code: string };

const unavailable: ServiceProductRefusal = { status: 503, error: 'Product verification is temporarily unavailable. Try again.', error_code: 'product_check_unavailable' };

type Product = { id: string; metadata?: { service?: unknown } | null };
const isSchoodAI = (product: Product | null | undefined) => product?.metadata?.service === 'schood-ai';

/** Schood admins with the right to grant access. A failed read throws. */
async function maySupportGrant(db: ServiceProductDb, userId: string): Promise<boolean> {
  const user = await db.from('users').select('role').eq('id', userId).maybeSingle();
  if (user.error) throw new Error('role unavailable');
  const permissions = await resolvePermissions(db, userId, String(user.data?.role ?? 'user'));
  return permissions.includes('admin.*') || permissions.includes('admin.users.manage');
}

/**
 * An academy gives access to its own learning products for free; Schood AI is sold by Schood and
 * every answer costs money, so an academy can neither grant it nor put it in an offer. Schood admins
 * with the right to grant access are not refused, but Schood AI itself counts Schood's own sales and
 * support grants only (schood-ai/repository.ts productsHeldBy), never an academy row.
 * Null when the grant may go on, for every other resource too.
 *
 * `db` is a plain service client: the office boundary's client reads academy tables only.
 */
export async function refuseServiceProduct(db: ServiceProductDb, userId: string, resourceType: string | null, resourceId: string | null): Promise<ServiceProductRefusal | null> {
  if (resourceType?.toLowerCase() !== 'product' || !resourceId) return null;
  try {
    const product = await db.from('products').select('metadata').eq('id', resourceId).maybeSingle();
    if (product.error?.code === '22P02') return null; // not an id, so no product
    if (product.error) return unavailable;
    if (!isSchoodAI(product.data) || await maySupportGrant(db, userId)) return null;
  } catch {
    return unavailable;
  }
  return { status: 403, error: 'Schood AI cannot be granted by an academy. It is sold at schood.online.', error_code: 'service_product_not_grantable' };
}

/**
 * The same rule when a payment is marked paid: apply_academy_payment copies every grant of the
 * offer, so an offer holding a Schood AI product (saved before the rule, or by a direct write) is
 * refused until that grant is changed. Null when the payment may be applied.
 */
export async function refuseServiceProductOffer(db: ServiceProductDb, userId: string, academyId: string, offerId: string | null): Promise<ServiceProductRefusal | null> {
  if (!offerId) return null;
  try {
    // Any grant with a resource, whatever its type says: the database function copies them all.
    const grants = await db.from('academy_offer_grants').select('resource_id').eq('academy_id', academyId).eq('offer_id', offerId).not('resource_id', 'is', null);
    if (grants.error) return unavailable;
    const ids = [...new Set((grants.data as { resource_id: string }[]).map((grant) => grant.resource_id))];
    if (!ids.length) return null;
    const products = await db.from('products').select('id,metadata').in('id', ids);
    if (products.error) return unavailable;
    if (!(products.data as Product[]).some(isSchoodAI) || await maySupportGrant(db, userId)) return null;
  } catch {
    return unavailable;
  }
  return { status: 403, error: 'This offer includes Schood AI, which an academy cannot sell. Change that grant in the offer, then mark the payment paid.', error_code: 'service_product_not_grantable' };
}
