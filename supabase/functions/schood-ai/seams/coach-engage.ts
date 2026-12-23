import { OLD_COACHES } from '../coach/old-coaches.ts';
import { runtimeOf } from '../coach/runtime.ts';
import { registerPassportSource } from '../engage/seams.ts';

// The certificates people earned with the subject coaches (retired, coach/old-coaches.ts)
// stay in their Skill Passport.

registerPassportSource('coach', async (ctx, userId) => {
  const rt = runtimeOf((handle) => ctx.store(handle));
  const certificates = await rt.store.certificates(userId);
  return certificates.filter((cert) => !cert.revokedAt).map((cert) => {
    const coach = OLD_COACHES[cert.pack]?.name[ctx.locale] ?? cert.pack;
    return {
      kind: 'certificate' as const,
      ref: cert.id,
      title: `${coach}: ${cert.levelLabel}`.slice(0, 120),
      data: { pack: cert.pack, milestone: cert.milestone, level: cert.level, level_label: cert.levelLabel, code: cert.code },
      verifyUrl: `${rt.config.appUrl}/coach/verify/${cert.code}`,
      verified: true,
      issuedAt: cert.issuedAt,
    };
  });
});
