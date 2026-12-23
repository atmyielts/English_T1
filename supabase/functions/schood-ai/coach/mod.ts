import { ANY } from '../../../../packages/coach-packs/src/mod.ts';
import { registerContextProvider } from '../context.ts';
import { registerNotifyKind } from '../registries.ts';
import type { FeatureModule } from '../types.ts';
import { readState } from './one/state.ts';
import { coachRoutes } from './routes.ts';
import { runtimeOf } from './runtime.ts';

// Schood Coach: one coach that teaches anything, in Telegram and in its Mini App
// (/coach/any). The chat's routes are called by the trusted worker
// (workers/schood-coach-bots, `service: true`). See ../CONTRACT.md and
// packages/coach-packs/README.md.

registerNotifyKind(`coach.${ANY}`, { area: 'coach', label: { en: 'Schood Coach: lesson reminders', uz: 'Schood Coach: dars eslatmalari', ru: 'Schood Coach: напоминания об уроках' } });

// The tutor (L1) and other assistants may see what the caller is learning with the coach.
registerContextProvider('coach_progress', async (ctx) => {
  const enrollment = await runtimeOf((handle) => ctx.store(handle)).store.enrollment(ctx.user.id, ANY);
  const subjects = enrollment ? readState(enrollment.state).subjects : [];
  if (!subjects.length) return null;
  return { kind: 'coach_progress', title: 'Learning with Schood Coach', data: { subjects: subjects.map((subject) => ({ title: subject.title, level: subject.level, steps_done: subject.step, steps: subject.steps.length, now: subject.steps[subject.step]?.title ?? null })) } };
}, { selfView: true, allowCustom: false, maxChars: 4000, label: { en: 'What you are learning with Schood Coach', uz: 'Schood Coach bilan nimani o‘rganayotganingiz', ru: 'Чему вы учитесь со Schood Coach' } });

export const coachModule: FeatureModule = { area: 'coach', routes: coachRoutes() };
export { coachServices, coachStore } from './runtime.ts';
