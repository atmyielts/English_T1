import type { CoachFeature } from '../../../../packages/ai-core/src/catalog.ts';
import { manifest as career } from '../../../../packages/coach-packs/career/manifest.ts';
import { manifest as ielts } from '../../../../packages/coach-packs/ielts/manifest.ts';
import { manifest as maths } from '../../../../packages/coach-packs/maths/manifest.ts';
import { manifest as sales } from '../../../../packages/coach-packs/sales/manifest.ts';
import { manifest as speaking } from '../../../../packages/coach-packs/speaking/manifest.ts';
import { manifest as speech } from '../../../../packages/coach-packs/speech/manifest.ts';

// Coach names as the Telegram bots use them: one list, the packs' own manifests. Each name is
// read as a plain property, so the build keeps the names and drops the rest of the manifests.

type Name = Record<'en' | 'uz' | 'ru', string>;
const NAMES: Record<CoachFeature, Partial<Name>> = { B1: ielts.name, B2: speaking.name, B3: maths.name, B4: sales.name, B5: career.name, B6: speech.name };
export const coachName = (feature: CoachFeature, locale: keyof Name): string => NAMES[feature][locale] ?? NAMES[feature].en ?? feature;
