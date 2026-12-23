import { agreedOnSite } from '../coach/notify.ts';
import { registerLearnerSeam } from '../coach/seam.ts';
import { consentGuard, PRACTICE_LINKS } from '../learner/common.ts';
import { onConsentDone } from '../learner/consent-done.ts';

// The one coach in Telegram asks for the same under-18 consent as the tutor on the web
// (one shared record), and may point only to Schood's real practice pages.

// Someone sent to the site from the chat hears from the bot as soon as they have agreed.
onConsentDone(agreedOnSite);

registerLearnerSeam({
  consent: (ctx, access) => consentGuard(ctx, { access }),
  links: PRACTICE_LINKS.map((link) => ({ id: link.id, label: link.label, url: link.url })),
});
