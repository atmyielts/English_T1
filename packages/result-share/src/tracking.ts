// Share measurement on the existing journey intake (platform-events).
// Shares: result_card_shared. A friend's arrival: result_card_opened.
// Sign-ups from shares need no new event: the share link's utm_* attribution
// rides into the platform's signup_started / authenticated_return_completed.

import { createJourneyTracker, type JourneySurface } from '../../journey-analytics/src/index.ts';
import { encodeResult, type ResultShareInput } from './content.ts';
import type { ShareChannel } from './ShareResultCard.tsx';
import type { ShareCardFormat } from './content.ts';

type Config = {
  supabaseUrl: string | undefined;
  anonKey: string | undefined;
  surface: JourneySurface;
  releaseSha?: string;
  cookieDomain?: string;
};

export const createResultShareTracker = (config: Config) => {
  const base = String(config.supabaseUrl ?? '').replace(/\/+$/, '');
  const tracker = base && config.anonKey
    ? createJourneyTracker({
      endpoint: `${base}/functions/v1/platform-events`,
      anonKey: config.anonKey,
      surface: config.surface,
      releaseSha: config.releaseSha,
      cookieDomain: config.cookieDomain,
    })
    : null;

  return {
    shared: (result: ResultShareInput, channel: ShareChannel, format: ShareCardFormat, accessToken?: string | null) =>
      tracker?.track('result_card_shared', {
        target: result.kind,
        accessToken: accessToken ?? null,
        metadata: { channel, format, result: encodeResult(result) },
      }),
    opened: (result: ResultShareInput) =>
      tracker?.track('result_card_opened', {
        target: result.kind,
        accessToken: null,
        once: true,
        metadata: { result: encodeResult(result) },
      }),
  };
};
