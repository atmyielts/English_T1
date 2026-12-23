import { lazy, type ComponentType } from 'react';
import type { AreaNavItem, AreaRoute, HomeCard } from '../core/areas.ts';
import type { Me } from '../core/types.ts';
import './telegram.ts';

// Schood Coach: one coach for anything a person wants to learn. The lessons are in
// Telegram; /coach/any is its app there (a Mini App) and on the web. Importing
// telegram.ts registers the Mini App session source before render. Every page loads on
// demand. The routes are public so a person opening the Mini App before linking sees the
// link step, not the web landing page; each page shows sign-in or linking itself.

type PageName = keyof typeof import('./pages/index.ts');
const pages = () => import('./pages/index.ts');
const page = (name: PageName) => lazy(async () => ({ default: (await pages())[name] as ComponentType<{ params: Record<string, string> }> }));

// One component for every screen of the app, so what it loaded stays while the learner moves around.
const One = page('CoachOne');
const one: AreaRoute[] = ['/coach', '/coach/any', '/coach/any/topic/:id', '/coach/any/cards', '/coach/any/add', '/coach/any/add/:id', '/coach/any/settings'].map((path) => ({ path, component: One, title: 'coach.one.title', public: true, bare: true }));

export const routes: AreaRoute[] = [...one,
  { path: '/coach/any/link', component: page('CoachLink'), title: 'coach.link.title', public: true },
  { path: '/coach/certificates', component: page('CoachCertificates'), title: 'coach.cert.title', public: true },
  { path: '/coach/verify/:code', component: page('CoachVerify'), title: 'coach.verify.title', public: true },
];

// The menu and the home show the coach to those it is open to (core/me `coach_open`).
const open = (me: Me) => me.coach_open === true;
export const nav: AreaNavItem[] = [
  { id: 'coach', path: '/coach/any', label: 'coach.nav', icon: 'GraduationCap', audiences: ['learner'], group: 'learner', when: open },
];
export const icons = () => import('./icons.ts');

export const homeCards: HomeCard[] = [
  { id: 'coach', audiences: ['learner'], when: open, component: () => import('./HomeCard.tsx') },
];
