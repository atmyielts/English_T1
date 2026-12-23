import { registerLearnerSeam } from '../coach/seam.ts';
import { consentGuard, PRACTICE_LINKS } from '../learner/common.ts';

// The one coach in Telegram asks for the same under-18 consent as the tutor on the web
// (one shared record), and may point only to Schood's real practice pages.

registerLearnerSeam({
  consent: (ctx, access) => consentGuard(ctx, { access }),
  links: PRACTICE_LINKS.map((link) => ({ id: link.id, label: link.label, url: link.url })),
});
