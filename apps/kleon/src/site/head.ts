// What a search result and a shared link show for each public page, in the words people search
// with. Written into the pages when they are built (server.tsx) and kept right while someone
// moves between them (Shell). Only what Kleon does.
import { KLEON_PLANS } from '../../../../packages/company-core/src/kleon-plans.ts';
import type { Locale } from '../../../../packages/service-i18n/src/format.ts';
import { address, LOCALES, type PublicPage, SITE } from '../address.ts';
import { pages } from '../i18n/pages.ts';
import { prices } from '../i18n/prices.ts';

type Three = readonly [en: string, ru: string, uz: string];
export const HEADS: Record<PublicPage, { title: Three; text: Three }> = {
  '/': {
    title: ['Kleon: hiring and onboarding software for any industry', 'Kleon: система подбора и адаптации персонала', 'Kleon: xodim tanlash va ishga moslashtirish tizimi'],
    text: ['Teach applicants your job, test what they learned, interview, send the offer and run the first days. Hiring software in English, Russian and Uzbek, by Schood.', 'Обучите кандидатов, проверьте тестом, проведите собеседование, отправьте предложение и ведите первые дни. Подбор персонала на русском, узбекском и английском. Сервис Schood.', 'Nomzodlarga ishni o‘rgating, test qiling, suhbat o‘tkazing, taklif yuboring va birinchi kunlarini olib boring. O‘zbek, rus va ingliz tillarida. Schood xizmati.'],
  },
  '/how': {
    title: ['How Kleon works: from application to the first shift', 'Как работает Kleon: от отклика до первой смены', 'Kleon qanday ishlaydi: arizadan birinchi smenagacha'],
    text: ['Six steps on one link: lessons, a test, an interview, a decision with reasons, an offer and a day-by-day onboarding plan. What you do, what they see, what you set.', 'Шесть шагов по одной ссылке: уроки, тест, собеседование, решение с причинами, предложение и план адаптации по дням. Что делаете вы, что видят они, что настраивается.', 'Bitta havolada olti bosqich: darslar, test, suhbat, sababi yozilgan qaror, ish taklifi va kunma-kun moslashuv rejasi.'],
  },
  '/team': {
    title: ['After the hire: a skills map, training and a staff handbook', 'После найма: карта навыков, обучение и справочник сотрудника', 'Ishga olgach: ko‘nikmalar xaritasi, o‘qitish va xodim qo‘llanmasi'],
    text: ['See which skills each job needs and who has them, close gaps with short courses, check again months later and answer staff questions from your own handbook.', 'Какие навыки нужны работе и у кого они есть, короткие курсы для пробелов, повторная проверка через месяцы и ответы сотрудникам из вашего справочника.', 'Har bir ishga qaysi ko‘nikma kerak va kimda bor, qisqa kurslar, oylar o‘tib qayta tekshiruv va xodim savollariga o‘z qo‘llanmangizdan javob.'],
  },
  '/packs': {
    title: ['Ready hiring packs: lessons, tests and interview questions', 'Готовые наборы для найма: уроки, тесты, вопросы собеседования', 'Ishga olish uchun tayyor to‘plamlar: dars, test, suhbat savollari'],
    text: ['Everything one job needs: lessons, a skills test, an interview guide, an offer letter and a plan for the first days. For shops, cafés, hotels, warehouses and more.', 'Всё для одной работы: уроки, тест на навыки, план собеседования, письмо с предложением и план первых дней. Для магазина, кафе, отеля, склада и не только.', 'Bitta ish uchun hammasi: darslar, ko‘nikma testi, suhbat rejasi, taklif xati va birinchi kunlar rejasi. Do‘kon, kafe, mehmonxona, ombor va boshqalar uchun.'],
  },
  '/packs/warehouse': {
    title: ['Warehouse picker: hiring test, training and interview questions', 'Комплектовщик склада: тест, обучение и вопросы для собеседования', 'Ombor yig‘uvchisi: test, o‘qitish va suhbat savollari'],
    text: ['A ready pack for hiring warehouse staff: safety lessons, a test on counting and real situations, interview questions and a plan for the first days.', 'Готовый набор для найма на склад: уроки по безопасности, тест на счёт и рабочие ситуации, вопросы для собеседования и план первых дней.', 'Omborga xodim olish uchun tayyor to‘plam: xavfsizlik darslari, sanash va ish vaziyatlari testi, suhbat savollari va birinchi kunlar rejasi.'],
  },
  '/packs/bank': {
    title: ['Bank branch staff: hiring test, training and interview questions', 'Сотрудник банка: тест при приёме, обучение и вопросы собеседования', 'Bank xodimi: ishga olish testi, o‘qitish va suhbat savollari'],
    text: ['A ready pack for hiring bank branch staff: lessons on client data and fraud, a test on numbers and work situations, interview questions and a first-days plan.', 'Готовый набор для найма в отделение банка: уроки о данных клиентов и мошенничестве, тест на числа и рабочие ситуации, вопросы и план первых дней.', 'Bank filialiga xodim olish uchun tayyor to‘plam: mijoz ma’lumotlari va firibgarlik darslari, sonlar va ish vaziyatlari testi, suhbat savollari, birinchi kunlar rejasi.'],
  },
  '/packs/shop': {
    title: ['Shop assistant and cashier: hiring test, training, interview questions', 'Продавец и кассир: тест при приёме, обучение, вопросы собеседования', 'Sotuvchi va kassir: ishga olish testi, o‘qitish, suhbat savollari'],
    text: ['A ready pack for hiring shop staff: lessons on customers and shelf dates, a test on change and real situations, interview questions and a first-days plan.', 'Готовый набор для найма в магазин: уроки о покупателях и сроках годности, тест на сдачу и рабочие ситуации, вопросы для собеседования и план первых дней.', 'Do‘konga xodim olish uchun tayyor to‘plam: xaridor bilan ishlash va muddat darslari, qaytim va ish vaziyatlari testi, suhbat savollari, birinchi kunlar rejasi.'],
  },
  '/packs/cafe': {
    title: ['Waiter and café staff: hiring test, training, interview questions', 'Официант и персонал кафе: тест, обучение, вопросы собеседования', 'Ofitsiant va kafe xodimi: test, o‘qitish, suhbat savollari'],
    text: ['A ready pack for hiring café staff: lessons on guests and safe food, a wrong-order conversation to practise, a test, interview questions and first days.', 'Готовый набор для найма в кафе: уроки о гостях и безопасной еде, учебный разговор о неверном заказе, тест, вопросы собеседования и план первых дней.', 'Kafega xodim olish uchun tayyor to‘plam: mehmon va xavfsiz taom darslari, noto‘g‘ri buyurtma haqida mashq suhbati, test, suhbat savollari va birinchi kunlar.'],
  },
  '/packs/hotel': {
    title: ['Hotel receptionist: hiring test, training, interview questions', 'Администратор отеля: тест, обучение, вопросы собеседования', 'Mehmonxona administratori: test, o‘qitish, suhbat savollari'],
    text: ['A ready pack for a hotel front desk: lessons on arrivals and guest privacy, a test on bills and hard moments, interview questions and a first-days plan.', 'Готовый набор для стойки отеля: уроки о заселении и личных данных гостей, тест на счета и трудные ситуации, вопросы собеседования и план первых дней.', 'Mehmonxona qabulxonasi uchun tayyor to‘plam: joylashtirish va mehmon siri darslari, hisob va qiyin vaziyatlar testi, suhbat savollari, birinchi kunlar rejasi.'],
  },
  '/packs/courier': {
    title: ['Courier: hiring test, road safety training, interview questions', 'Курьер: тест при приёме, безопасность в пути, вопросы', 'Kuryer: ishga olish testi, yo‘l xavfsizligi, suhbat savollari'],
    text: ['A ready pack for hiring couriers: lessons on safe riding and handing over a parcel, a test on change and real situations, interview questions and first days.', 'Готовый набор для найма курьеров: уроки о безопасной езде и передаче посылки, тест на сдачу и рабочие ситуации, вопросы собеседования и план первых дней.', 'Kuryer olish uchun tayyor to‘plam: xavfsiz yurish va posilka topshirish darslari, qaytim va ish vaziyatlari testi, suhbat savollari va birinchi kunlar rejasi.'],
  },
  '/packs/calls': {
    title: ['Call centre operator: hiring test, training, interview questions', 'Оператор колл-центра: тест, обучение, вопросы собеседования', 'Koll-markaz operatori: test, o‘qitish, suhbat savollari'],
    text: ['A ready pack for hiring call centre staff: lessons on leading a call and protecting data, an angry caller to practise with, a test and interview questions.', 'Готовый набор для колл-центра: уроки о ведении звонка и защите данных, учебный разговор с рассерженным клиентом, тест и вопросы для собеседования.', 'Koll-markazga xodim olish uchun tayyor to‘plam: qo‘ng‘iroq va ma’lumot himoyasi darslari, jahldor mijoz bilan mashq, test va suhbat savollari.'],
  },
  '/packs/factory': {
    title: ['Production line operator: hiring test, safety training, questions', 'Оператор линии: тест при приёме, безопасность, вопросы', 'Liniya operatori: ishga olish testi, xavfsizlik, suhbat savollari'],
    text: ['A ready pack for hiring production staff: lessons on machine safety and quality, a test on counting and real situations, interview questions and first days.', 'Готовый набор для производства: уроки о безопасности у станка и качестве, тест на счёт и рабочие ситуации, вопросы собеседования и план первых дней.', 'Ishlab chiqarishga xodim olish uchun tayyor to‘plam: stanok xavfsizligi va sifat darslari, sanash va ish vaziyatlari testi, suhbat savollari, birinchi kunlar.'],
  },
  '/english': {
    title: ['English test for hiring: 30 minutes, level A1 to C1', 'Тест английского для кандидатов: 30 минут, уровень от A1 до C1', 'Ishga olish uchun ingliz tili testi: 30 daqiqa, A1 dan C1 gacha'],
    text: ['Check an applicant’s English before the interview: grammar, vocabulary and reading in 30 minutes. The test adapts to each answer and gives a level from A1 to C1.', 'Проверьте английский кандидата до собеседования: грамматика, лексика и чтение за 30 минут. Тест подстраивается под ответы и даёт уровень от A1 до C1.', 'Nomzodning ingliz tilini suhbatdan oldin tekshiring: 30 daqiqada grammatika, lug‘at va o‘qish. Test javoblarga moslashadi va A1 dan C1 gacha daraja beradi.'],
  },
  '/prices': {
    title: ['Kleon prices: hiring software from 490,000 UZS a month', 'Цены Kleon: подбор персонала от 490 000 сум в месяц', 'Kleon narxlari: oyiga 490 000 so‘mdan'],
    text: ['Pay by the number of open vacancies. Applicants, colleagues, lessons and tests are not counted, and setting everything up needs no plan.', 'Платите за число открытых вакансий. Кандидаты, коллеги, уроки и тесты не считаются, а настроить всё можно без тарифа.', 'Ochiq vakansiyalar soniga qarab to‘lang. Nomzodlar, hamkasblar, dars va testlar hisoblanmaydi, sozlash uchun esa tarif kerak emas.'],
  },
  '/fairness': {
    title: ['Fair hiring: people decide, with written reasons', 'Честный подбор: решают люди и объясняют почему', 'Adolatli tanlov: odam qaror qiladi va sababini yozadi'],
    text: ['No automatic refusals. No scoring of faces, voices or personality. Applicants see where they stand, can ask why and can have their data erased.', 'Никаких автоматических отказов. Никаких оценок лица, голоса или характера. Кандидат видит свой этап, может спросить почему и удалить свои данные.', 'Avtomatik rad javobi yo‘q. Yuz, ovoz yoki xarakter baholanmaydi. Nomzod bosqichini ko‘radi, sababini so‘raydi va ma’lumotini o‘chirtira oladi.'],
  },
  '/questions': {
    title: ['Start with one vacancy: questions about Kleon', 'Начните с одной вакансии: вопросы о Kleon', 'Bitta vakansiyadan boshlang: Kleon haqida savollar'],
    text: ['How to open a workspace, add a ready pack and share one link. How messages reach applicants, where AI is used and where the contract is signed.', 'Как открыть пространство, добавить готовый набор и отправить одну ссылку. Как доходят сообщения, где используется ИИ и где подписывают договор.', 'Ish maydonini ochish, tayyor to‘plam qo‘shish va bitta havola ulashish. Xabarlar qanday yetadi, sun’iy intellekt qayerda, shartnoma qayerda imzolanadi.'],
  },
  '/applicants': {
    title: ['An employer sent you a Kleon link: what to know', 'Работодатель прислал ссылку Kleon: что нужно знать', 'Ish beruvchi Kleon havolasini yubordi: nimani bilish kerak'],
    text: ['No account and no payment, ever. How long it takes, who decides, and what happens to your data when you apply for a job through Kleon.', 'Без регистрации и без оплаты. Сколько времени займёт, кто принимает решение и что будет с вашими данными при отклике через Kleon.', 'Ro‘yxatdan o‘tish ham, to‘lov ham yo‘q. Qancha vaqt oladi, kim qaror qiladi va ma’lumotlaringiz nima bo‘ladi.'],
  },
};
const at = (locale: Locale) => LOCALES.indexOf(locale) as 0 | 1 | 2;
export interface HeadLine { title: string; text: string; url: string; image: string; others: readonly (readonly [lang: string, url: string])[] }
export const urlOf = (path: PublicPage, locale: Locale) => { const to = address(path, locale); return to === '/' ? `${SITE}/` : `${SITE}${to}`; };
export function headOf(path: PublicPage, locale: Locale): HeadLine {
  const { title, text } = HEADS[path];
  return { title: title[at(locale)], text: text[at(locale)], url: urlOf(path, locale), image: `${SITE}/share-${locale}.png`, others: [...LOCALES.map((one) => [one, urlOf(path, one)] as const), ['x-default', urlOf(path, 'en')]] };
}

/** Facts for search engines, each one also written on the page itself. */
export function factsOf(path: PublicPage, locale: Locale): object[] {
  const index = at(locale), { title, text, url } = headOf(path, locale), schood = { '@type': 'Organization', '@id': 'https://schood.online/#organization', name: 'Schood', url: 'https://schood.online/', logo: 'https://schood.online/schood-logo.png' };
  const all = { ...pages, ...prices } as Record<string, Three>, asked = (group: string, count: number) => ({ '@type': 'FAQPage', '@id': `${url}#questions`, inLanguage: locale, mainEntity: Array.from({ length: count }, (_, n) => ({ '@type': 'Question', name: all[`${group}${n + 1}`][index], acceptedAnswer: { '@type': 'Answer', text: all[`${group}${n + 1}.a`][index] } })) });
  const amounts = KLEON_PLANS.map((plan) => plan.amount), out: object[] = [{ '@type': 'WebPage', '@id': url, url, name: title, description: text, inLanguage: locale, isPartOf: { '@id': `${SITE}/#website` } }];
  if (path === '/') out.push(schood, { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Kleon', alternateName: 'Kleon by Schood', url: `${SITE}/`, inLanguage: [...LOCALES], publisher: { '@id': schood['@id'] } });
  if (path === '/' || path === '/prices') out.push({ '@type': 'SoftwareApplication', '@id': `${SITE}/#kleon`, name: 'Kleon', url: `${SITE}/`, description: HEADS['/'].text[index], applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: [...LOCALES], provider: { '@type': 'Organization', name: 'Schood', url: 'https://schood.online/' }, offers: { '@type': 'AggregateOffer', priceCurrency: 'UZS', lowPrice: Math.min(...amounts), highPrice: Math.max(...amounts), offerCount: amounts.length, url: urlOf('/prices', locale) } });
  if (path !== '/') out.push({ '@type': 'BreadcrumbList', itemListElement: [['Kleon', urlOf('/', locale)], ...(path.startsWith('/packs/') ? [[pages['nav.packs'][index], urlOf('/packs', locale)]] : []), [title, url]].map(([name, item], n) => ({ '@type': 'ListItem', position: n + 1, name, item })) });
  if (path === '/questions') out.push(asked('ask.q', 4));
  if (path === '/applicants') out.push(asked('people.', 5));
  if (path === '/prices') out.push(asked('price.q', 4));
  return out;
}

const link = (rel: string, href: string, hreflang?: string) => Object.assign(document.createElement('link'), { rel, href, ...(hreflang ? { hreflang } : {}) });
/** The same lines for someone who came here from another page. Undone when they leave the site's pages. */
export function wear(path: PublicPage, locale: Locale): () => void {
  const { title, text, url, others } = headOf(path, locale);
  document.title = title;
  document.querySelector('meta[name=description]')?.setAttribute('content', text);
  const clear = () => document.head.querySelectorAll('link[rel=canonical], link[rel=alternate][hreflang]').forEach((one) => one.remove());
  clear();
  document.head.append(link('canonical', url), ...others.map(([lang, href]) => link('alternate', href, lang)));
  return () => { clear(); document.title = 'Kleon'; };
}
