import { createResultShareTracker, isResultShareEnabled, type CardArt } from '../../../../packages/result-share/src/index.ts';
import { supabaseAnonKey, supabaseUrl } from './supabase';

/** VITE_RESULT_SHARE_CARDS: the one switch for result cards in every app. Off unless "true". */
export const resultShareEnabled = isResultShareEnabled(import.meta.env.VITE_RESULT_SHARE_CARDS);

export const resultShareTracker = createResultShareTracker({
  supabaseUrl,
  anonKey: supabaseAnonKey,
  surface: 'english_hub',
  releaseSha: import.meta.env.VITE_RELEASE_SHA as string | undefined,
  cookieDomain: import.meta.env.VITE_AUTH_COOKIE_DOMAIN as string | undefined,
});

/** Brand kit art (brand-materials/01-identity/services, 04-graphic-assets), served from public/brand. */
export const ENGLISH_CARD_ART: CardArt = { signatureSrc: '/brand/english-white.png', ribbonSrc: '/brand/ribbon-colour.png' };
