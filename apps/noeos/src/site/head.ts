// What search engines and shared links say about each public page.
import { address, LOCALES, SITE, type PublicPage } from '../address';
import { NOEOS_PLANS } from '../plans';
import { packList } from '../packs';
import { t, type Locale } from '../say';

const says: Record<PublicPage, [title: string, text: string]> = {
  '/': ['Noeos by Schood: a quiet place to learn anything', 'Bring what you want to learn. Noeos gives you the page, the tools and problems that never run out, and shows what you really know.'],
  '/ways': ['Ways of learning, step by step | Noeos', 'An exam by a date, a language from zero, problems of one kind, a piece of music: each has its own stages and its own ordinary day.'],
  '/subjects': ['Ready subjects with endless problems | Noeos', 'Algebra, calculus, chance, motion, chemistry, Turkish, Korean, German, English and JavaScript: a map, explanations and fresh problems, free.'],
  '/tools': ['Learning tools: graphs, dictation, timelines, proofs | Noeos', 'Vanishing steps, dictation, timelines, spot the mistake, chemical balancing, coding exercises and more, all on your own page.'],
  '/prices': ['Prices | Noeos', 'Every way of learning is free. Plus, Pro and Together give more room for books, more AI, and places for five people.'],
  '/questions': ['Questions and answers | Noeos', 'How Noeos works, where the problems come from, what happens without a connection and how to take your work with you.'],
  '/privacy': ['Privacy | Noeos', 'What Noeos keeps, where it is, and how to remove it.'],
};
export const titleOf = (p: PublicPage) => t(says[p]?.[0] ?? says['/'][0]);
export function headOf(p: PublicPage, l: Locale) { return { title: titleOf(p), text: t(says[p][1]), url: SITE + address(p, l), others: [...LOCALES.map((x) => [x, SITE + address(p, x)] as const), ['x-default', SITE + address(p, 'en')] as const] }; }
export function factsOf(p: PublicPage, l: Locale, asked: [string, string][]) {
  const { title, text, url } = headOf(p, l), org = { '@type': 'Organization', '@id': 'https://schood.online/#organization', name: 'Schood', url: 'https://schood.online' };
  const app = { '@type': 'WebApplication', '@id': `${SITE}/#app`, name: 'Noeos', url: SITE, applicationCategory: 'EducationalApplication', operatingSystem: 'Web', publisher: { '@id': org['@id'] }, inLanguage: [...LOCALES], offers: [{ '@type': 'Offer', name: t('Free'), price: 0, priceCurrency: 'UZS' }, ...NOEOS_PLANS.map((x) => ({ '@type': 'Offer', name: x.name, price: x.amount, priceCurrency: 'UZS' }))] };
  return [org, app, { '@type': 'WebPage', '@id': url, url, name: title, description: text, inLanguage: l, isPartOf: { '@id': app['@id'] } },
    ...(p === '/questions' ? [{ '@type': 'FAQPage', mainEntity: asked.map(([q, a]) => ({ '@type': 'Question', name: t(q), acceptedAnswer: { '@type': 'Answer', text: t(a) } })) }] : []),
    ...(p === '/subjects' ? [{ '@type': 'ItemList', itemListElement: packList.map((x, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'LearningResource', name: t(x.name), description: t(x.what), isAccessibleForFree: true, provider: { '@id': org['@id'] } } })) }] : [])];
}
