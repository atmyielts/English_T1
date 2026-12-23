import { api } from '../core/index.ts';

// The web's calls around Schood Coach: linking Telegram, and the certificates of the
// earlier subject coaches (kept: people have them, and shared links must keep working).
// The coach's own app calls one/api.ts.

export interface PublicCertificate {
  code: string; display_name: string; coach: Record<string, string>; level: string; title: Record<string, string> | null; rubric: Record<string, string> | null;
  results: { at: string; overall: number | null; label: string | null }[]; issued_at: string; revoked: boolean; accent: string | null;
}
export interface CertificateView { id: string; code: string; pack: string; milestone: string; level: number; level_label: string; display_name: string; issued_at: string; revoked: boolean; url: string; coach?: string }

export const coachApi = {
  certificates: () => api<{ certificates: CertificateView[] }>('coach/certificates'),
  /** The public check behind a certificate's share link: no sign-in, rate-limited per visitor. */
  verify: (code: string) => api<{ certificate: PublicCertificate }>('coach/verify', { anonymous: true, query: { code } }),
  revoke: (id: string) => api<{ revoked: boolean }>('coach/certificates', { method: 'DELETE', body: { id } }),
  link: () => api<{ linked: boolean; url: string; expires_at?: string | null }>('coach/link', { body: { pack: 'any' } }),
  confirmLink: (token: string) => api<{ linked: boolean }>('coach/link-confirm', { body: { token } }),
};
