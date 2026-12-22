// What search engines and shared links say about each public page.
import { address, LOCALES, SITE, type PublicPage } from '../address';
import { NOEOS_PLANS } from '../plans';
import { ways } from '../app/ways';
import { packList } from '../packs';
import { t, type Locale } from '../say';
import { briefNow, briefsNow, templateNow } from '../templates';

const says: Record<string, [title: string, text: string]> = {
  '/': ['Noeos by Schood: a quiet place to learn anything', 'Bring what you want to learn. Noeos gives you the page, the tools and problems that never run out, and shows what you really know.'],
  '/templates': ['Study plan templates for any subject | Noeos', 'Fifty ready plans: an exam by a date, a language from zero, a big book, a skill, a speech. Each has its stages, its pages and an ordinary day.'],
  '/ways': ['Ways of learning, step by step | Noeos', 'An exam by a date, a language from zero, problems of one kind, a piece of music: each has its own stages and its own ordinary day.'],
  '/subjects': ['Ready subjects with endless problems | Noeos', 'Algebra, calculus, chance, motion, chemistry, Turkish, Korean, German, English and JavaScript: a map, explanations and fresh problems.'],
  '/tools': ['Learning tools: graphs, dictation, timelines, proofs | Noeos', 'Vanishing steps, dictation, timelines, spot the mistake, chemical balancing, coding exercises and more, all on your own page.'],
  '/prices': ['Prices | Noeos', 'Plus, Pro and Together: all templates, tools and ready subjects in every plan. They differ in room for books, AI, and places for five people.'],
  '/questions': ['Questions and answers | Noeos', 'How Noeos works, where the problems come from, what happens without a connection and how to take your work with you.'],
  '/privacy': ['Privacy | Noeos', 'What Noeos keeps, where it is, and how to remove it.'],
};
export const subjectOf = (p: string) => packList.find((x) => p === `/subjects/${x.id}`), wayAt = (p: string) => ways.find((x) => !x.hidden && p === `/ways/${x.id}`);
export const planAt = (p: string) => (p.startsWith('/templates/') ? p.slice(11) : undefined);
const cut = (s: string) => (s.length <= 160 ? s : `${s.slice(0, 157).replace(/\s+\S*$/, '').replace(/[.,;:]$/, '')}…`);
const sayOf = (p: PublicPage): [string, string] => { const s = subjectOf(p), w = wayAt(p), b = planAt(p) && briefNow(planAt(p)!); return b ? [t('{name}: a study plan, step by step | Noeos', { name: b.name }), cut(`${b.what} ${b.when}`)] : s ? [t('{name}: explanations and endless problems | Noeos', { name: t(s.name) }), cut(t(s.what))] : w ? [t('{name}, step by step | Noeos', { name: t(w.name) }), cut(`${t(w.what)} ${t(w.when)}`)] : [t((says[p] ?? says['/'])[0]), t((says[p] ?? says['/'])[1])]; };
export const titleOf = (p: PublicPage) => sayOf(p)[0];
export function headOf(p: PublicPage, l: Locale) { const [title, text] = sayOf(p); return { title, text, url: SITE + address(p, l), others: [...LOCALES.map((x) => [x, SITE + address(p, x)] as const), ['x-default', SITE + address(p, 'en')] as const] }; }
/** A subject or a way: what it is, and where it stands on the site. */
function inside(p: PublicPage, l: Locale, by: string) {
  const plan = planAt(p) ? templateNow(planAt(p)!) : undefined; if (plan) { const { url, text } = headOf(p, l); return [{ '@type': 'BreadcrumbList', itemListElement: [['Noeos', SITE + address('/', l)], [t('Templates'), SITE + address('/templates', l)], [plan.name, url]].map(([n, item], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item })) }, { '@type': 'HowTo', '@id': `${url}#plan`, name: plan.name, description: text, inLanguage: l, step: plan.stages.map((g, i) => ({ '@type': 'HowToStep', position: i + 1, name: g.name, text: g.do })) }]; }
  const s = subjectOf(p), w = wayAt(p); if (!s && !w) return []; const { url, text } = headOf(p, l), up = s ? '/subjects' : '/ways', name = t((s ?? w)!.name);
  return [{ '@type': 'BreadcrumbList', itemListElement: [['Noeos', SITE + address('/', l)], [s ? t('Subjects') : t('Ways'), SITE + address(up, l)], [name, url]].map(([n, item], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item })) },
    s ? { '@type': 'LearningResource', '@id': `${url}#subject`, url, name, description: t(s.what), inLanguage: l, learningResourceType: 'Course material', timeRequired: `PT${s.hours}H`, provider: { '@id': by } }
      : { '@type': 'HowTo', '@id': `${url}#way`, name, description: text, inLanguage: l, step: w!.stages.map((g, i) => ({ '@type': 'HowToStep', position: i + 1, name: t(g.name), text: t(g.do) })) }];
}
export function factsOf(p: PublicPage, l: Locale, asked: [string, string][]) {
  const { title, text, url } = headOf(p, l), org = { '@type': 'Organization', '@id': 'https://schood.online/#organization', name: 'Schood', url: 'https://schood.online' };
  const app = { '@type': 'WebApplication', '@id': `${SITE}/#app`, name: 'Noeos', url: SITE, applicationCategory: 'EducationalApplication', operatingSystem: 'Web', publisher: { '@id': org['@id'] }, inLanguage: [...LOCALES], offers: NOEOS_PLANS.map((x) => ({ '@type': 'Offer', name: x.name, price: x.amount, priceCurrency: 'UZS' })) };
  return [org, app, { '@type': 'WebPage', '@id': url, url, name: title, description: text, inLanguage: l, isPartOf: { '@id': app['@id'] } },
    ...(p === '/questions' ? [{ '@type': 'FAQPage', mainEntity: asked.map(([q, a]) => ({ '@type': 'Question', name: t(q), acceptedAnswer: { '@type': 'Answer', text: t(a) } })) }] : []),
    ...(p === '/subjects' ? [{ '@type': 'ItemList', itemListElement: packList.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + address(`/subjects/${x.id}`, l), item: { '@type': 'LearningResource', url: SITE + address(`/subjects/${x.id}`, l), name: t(x.name), description: t(x.what), provider: { '@id': org['@id'] } } })) }] : []),
    ...(p === '/templates' ? [{ '@type': 'ItemList', itemListElement: briefsNow().map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: SITE + address(`/templates/${x.id}`, l) })) }] : []),
    ...inside(p, l, org['@id'])];
}
