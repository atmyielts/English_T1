import { createResultShareTracker, isResultShareEnabled, type CardArt } from '../../../../packages/result-share/src/index.ts';

/** VITE_RESULT_SHARE_CARDS: the one switch for result cards in every app. Off unless "true". */
export const resultShareEnabled = isResultShareEnabled(import.meta.env.VITE_RESULT_SHARE_CARDS);

export const resultShareTracker = createResultShareTracker({
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  surface: 'ielts_practice',
  releaseSha: import.meta.env.VITE_RELEASE_SHA as string | undefined,
  cookieDomain: import.meta.env.VITE_AUTH_COOKIE_DOMAIN as string | undefined,
});

/** Brand kit art (brand-materials/01-identity/services, 04-graphic-assets), served from public/brand. */
export const IELTS_CARD_ART: CardArt = { signatureSrc: '/brand/ielts-white.png', ribbonSrc: '/brand/ribbon-colour.png' };
