import type { CoachFeature, GiftTerms, SaleChannel, SaleKind } from '../../../../packages/ai-core/src/catalog.ts';
import type { CreditTermsView } from '../core/terms.ts';

// What the pricing routes answer (supabase/functions/schood-ai/pricing/routes.ts).

export interface CatalogPlanView {
  slug: string; id: string; product: string; product_id: string; kind: SaleKind; channel: SaleChannel;
  plan: string | null; coach: CoachFeature | null; pack: string | null; amount: number; currency: string; days: number | null;
  /** Credits every 30 days: a plan's, a pass's, or a team seat's for each coach of the team. */
  monthly_credits: number | null; credits: number | null; gift: GiftTerms | null; seats: number | null;
  add_on: { teacherSeats?: number; students?: number } | null; order: number; recommended: boolean; on_sale: boolean;
}
export interface CatalogView { launched: boolean; plans: CatalogPlanView[]; gift_valid_days: number; sitting_valid_days: number }
export interface GiftView {
  id: string; plan: string; kind: 'plus' | 'credits'; days: number | null; credits: number | null; status: 'issued' | 'redeemed' | 'revoked' | 'expired';
  expires_at: string; redeemed_at: string | null; bought_at: string; code: string | null; link: string | null;
}
export interface PurchaseView { payment_id: string; plan: string | null; kind: 'credits' | 'gift' | 'certificate' | 'coach_team'; /** refused: paid, but it could not be added; only support can put it right. refunded: what it gave has ended. */ state: 'refunded' | 'done' | 'awaiting_setup' | 'refused'; credits: number | null; seats: number | null; team_id: string | null; created_at: string }
/** The exact result of adding a paid order to a team the buyer already manages. */
export interface TeamOption { team_id: string; name: string; mode: 'extend' | 'add_seats'; seats: number; valid_until: string }
export interface TeamOrderView extends PurchaseView { options?: TeamOption[] }
export interface MineView extends CreditTermsView {
  launched: boolean;
  plan: { plans: string[]; features: string[]; beta: boolean; grant: number };
  arrived: { payment_id: string; kind: PurchaseView['kind']; state: PurchaseView['state'] }[];
  purchases: PurchaseView[];
  /** The payment asked for (`?payment=`), only when it is this person's own. */
  payment?: { id: string; plan: string | null; status: string } | null;
  gifts: GiftView[];
  gift_codes_available: boolean;
  teams_to_set_up: TeamOrderView[];
}
export interface RedeemView { gift: { kind: 'plus' | 'credits'; days?: number; credits?: number; ends_at?: string | null }; replayed: boolean; consent_step: boolean }
