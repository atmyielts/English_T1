import { equal, fixture, ok } from '../fixture.test.ts';
import { MODULES } from '../handler.ts';
import { coachStore } from '../coach/runtime.ts';
import { createMemoryCoachStore } from '../coach/store-memory.ts';
import { passportSourceEntries } from '../engage/seams.ts';
import type { FeatureModule } from '../types.ts';
import './coach-engage.ts';

// The seams wired at integration: certificates of the retired coaches in engage's
// Skill Passport.

const probe: FeatureModule = {
  area: 'coach',
  routes: {
    'zz-passport': { async GET(ctx) { const [, source] = passportSourceEntries().find(([name]) => name === 'coach')!; return { items: await source(ctx, ctx.user.id) }; } },
  },
};

Deno.test('coach certificates appear in the Skill Passport, never revoked ones', async () => {
  const f = fixture({ modules: [...MODULES.filter((module) => module.area !== 'coach'), probe] });
  const base = { userId: '00000000-0000-4000-8000-000000000002', pack: 'ielts', packVersion: '1', rubric: 'ielts.speaking', displayName: 'Dilnoza', evidence: [], issuedAt: '2026-10-30T00:00:00Z' };
  const kept = { ...base, id: '00000000-0000-4000-8000-00000000c001', code: 'SCH-AAAA-BBBB', milestone: 'band_6', level: 6, levelLabel: 'Band 6', revokedAt: null };
  const revoked = { ...base, id: '00000000-0000-4000-8000-00000000c002', code: 'SCH-CCCC-DDDD', milestone: 'band_5', level: 5, levelLabel: 'Band 5', revokedAt: '2026-11-01T00:00:00Z' };
  f.stores.use(coachStore, createMemoryCoachStore({ certificates: [kept, revoked] }).store);
  const items = (await f.json('GET', 'coach/zz-passport', { token: 'tok-plus' })).body.items;
  equal(items.map((item: { kind: string; ref: string; verified: boolean }) => [item.kind, item.ref, item.verified]), [['certificate', kept.id, true]]);
  ok(String(items[0].verifyUrl).endsWith('/coach/verify/SCH-AAAA-BBBB') && String(items[0].title).includes('Band 6'), 'title and verify link');
});
