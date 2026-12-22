// Kleon (kleon.schood.online): hiring and onboarding for any industry, on the same
// workspaces, members and roles as Company English. See docs/product/48_KLEON.md.
import type { Route } from './types.ts';
import { routes as candidates } from './kleon/candidates.ts';
import { routes as courses } from './kleon/courses.ts';
import { routes as insights } from './kleon/insights.ts';
import { routes as interviews } from './kleon/interviews.ts';
import { routes as library } from './kleon/library.ts';
import { routes as messages } from './kleon/messages.ts';
import { routes as offers } from './kleon/offers.ts';
import { routes as onboarding } from './kleon/onboarding.ts';
import { routes as plan } from './kleon/plan.ts';
import { routes as pool } from './kleon/pool.ts';
import { routes as applicants } from './kleon/public.ts';
import { routes as results } from './kleon/results.ts';
import { routes as staff } from './kleon/staff.ts';
import { routes as vacancies } from './kleon/vacancies.ts';

export const routes: Route[] = [...insights, ...vacancies, ...candidates, ...messages, ...interviews, ...offers, ...onboarding, ...staff, ...library, ...courses, ...results, ...plan, ...pool, ...applicants];
