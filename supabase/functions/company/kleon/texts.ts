// The messages Kleon writes for a company, in the applicant's language. A company may
// rewrite any of them in Settings; these are what it starts with.
// {name} {company} {vacancy} {link} {when} {place} {until} {start} {course}
import type { Locale } from './model.ts';

export const MESSAGE_KINDS = ['applied', 'step_reminder', 'interview_invite', 'interview_moved', 'interview_cancelled', 'interview_reminder', 'update', 'rejected', 'offer', 'offer_reminder', 'contract', 'first_day', 'course', 'answer', 'welcome', 'check', 'invited'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];
interface Text { subject: string; body: string }

export const TEXTS: Record<MessageKind, Record<Locale, Text>> = {
  applied: {
    en: { subject: 'Your application: {vacancy}', body: 'Hello, {name}! {company} has received your application for {vacancy}. Your personal page, with the next step and the status: {link}' },
    ru: { subject: 'Ваша заявка: {vacancy}', body: 'Здравствуйте, {name}! {company} получила вашу заявку на вакансию «{vacancy}». Ваша личная страница со следующим шагом и статусом: {link}' },
    uz: { subject: 'Arizangiz: {vacancy}', body: 'Assalomu alaykum, {name}! {company} “{vacancy}” lavozimiga arizangizni oldi. Keyingi qadam va ariza holati ko‘rsatilgan shaxsiy sahifangiz: {link}' },
  },
  step_reminder: {
    en: { subject: 'A step is waiting: {vacancy}', body: 'Hello, {name}! Your application to {company} for {vacancy} has a step left to finish. You can continue here: {link}' },
    ru: { subject: 'Остался шаг: {vacancy}', body: 'Здравствуйте, {name}! В вашей заявке в {company} на вакансию «{vacancy}» остался незавершённый шаг. Продолжить можно здесь: {link}' },
    uz: { subject: 'Qadam qoldi: {vacancy}', body: 'Assalomu alaykum, {name}! {company} kompaniyasidagi “{vacancy}” arizangizda tugallanmagan qadam bor. Shu yerda davom ettirishingiz mumkin: {link}' },
  },
  interview_invite: {
    en: { subject: 'Interview: {vacancy}', body: 'Hello, {name}! {company} invites you to an interview for {vacancy}: {when}. {place}\nConfirm or choose another time: {link}' },
    ru: { subject: 'Собеседование: {vacancy}', body: 'Здравствуйте, {name}! {company} приглашает вас на собеседование на вакансию «{vacancy}»: {when}. {place}\nПодтвердить или выбрать другое время: {link}' },
    uz: { subject: 'Suhbat: {vacancy}', body: 'Assalomu alaykum, {name}! {company} sizni “{vacancy}” lavozimi bo‘yicha suhbatga taklif qiladi: {when}. {place}\nTasdiqlash yoki boshqa vaqt tanlash: {link}' },
  },
  interview_moved: {
    en: { subject: 'New interview time: {vacancy}', body: 'Hello, {name}! Your interview at {company} now takes place {when}. {place}\nConfirm or choose another time: {link}' },
    ru: { subject: 'Новое время собеседования: {vacancy}', body: 'Здравствуйте, {name}! Ваше собеседование в {company} теперь состоится {when}. {place}\nПодтвердить или выбрать другое время: {link}' },
    uz: { subject: 'Suhbatning yangi vaqti: {vacancy}', body: 'Assalomu alaykum, {name}! {company} kompaniyasidagi suhbatingizning yangi vaqti: {when}. {place}\nTasdiqlash yoki boshqa vaqt tanlash: {link}' },
  },
  interview_cancelled: {
    en: { subject: 'Interview cancelled: {vacancy}', body: 'Hello, {name}! The interview at {company} planned for {when} is cancelled. Your application stays open and you will hear about the next step. Status: {link}' },
    ru: { subject: 'Собеседование отменено: {vacancy}', body: 'Здравствуйте, {name}! Собеседование в {company}, назначенное на {when}, отменено. Ваша заявка остаётся в работе, о следующем шаге мы сообщим. Статус: {link}' },
    uz: { subject: 'Suhbat bekor qilindi: {vacancy}', body: 'Assalomu alaykum, {name}! {company} kompaniyasida {when} ga belgilangan suhbat bekor qilindi. Arizangiz ko‘rib chiqishda qoladi, keyingi qadam haqida xabar beramiz. Holati: {link}' },
  },
  interview_reminder: {
    en: { subject: 'Reminder: interview {when}', body: 'Hello, {name}! A reminder about your interview at {company}: {when}. {place}\nDetails: {link}' },
    ru: { subject: 'Напоминание: собеседование {when}', body: 'Здравствуйте, {name}! Напоминаем о собеседовании в {company}: {when}. {place}\nПодробности: {link}' },
    uz: { subject: 'Eslatma: suhbat {when}', body: 'Assalomu alaykum, {name}! {company} kompaniyasidagi suhbatingizni eslatamiz: {when}. {place}\nBatafsil: {link}' },
  },
  update: {
    en: { subject: 'News about your application: {vacancy}', body: 'Hello, {name}! Your application to {company} for {vacancy} has moved on. See what happens next: {link}' },
    ru: { subject: 'Новости по вашей заявке: {vacancy}', body: 'Здравствуйте, {name}! Ваша заявка в {company} на вакансию «{vacancy}» перешла на следующий этап. Что будет дальше: {link}' },
    uz: { subject: 'Arizangiz bo‘yicha yangilik: {vacancy}', body: 'Assalomu alaykum, {name}! {company} kompaniyasidagi “{vacancy}” arizangiz keyingi bosqichga o‘tdi. Endi nima bo‘ladi: {link}' },
  },
  rejected: {
    en: { subject: 'Decision on your application: {vacancy}', body: 'Hello, {name}! {company} has decided not to continue with your application for {vacancy}. A person made this decision. The reasons, and how to question them, are on your page: {link}' },
    ru: { subject: 'Решение по вашей заявке: {vacancy}', body: 'Здравствуйте, {name}! {company} решила не продолжать рассмотрение вашей заявки на вакансию «{vacancy}». Решение принял человек. Причины и порядок их обжалования — на вашей странице: {link}' },
    uz: { subject: 'Arizangiz bo‘yicha qaror: {vacancy}', body: 'Assalomu alaykum, {name}! {company} “{vacancy}” lavozimiga arizangizni davom ettirmaslikka qaror qildi. Qarorni inson qabul qilgan. Sabablari va e’tiroz bildirish tartibi sahifangizda: {link}' },
  },
  offer: {
    en: { subject: 'Job offer: {vacancy}', body: 'Hello, {name}! {company} is pleased to offer you the job: {vacancy}. Read the offer and answer by {until}: {link}' },
    ru: { subject: 'Предложение о работе: {vacancy}', body: 'Здравствуйте, {name}! {company} рада предложить вам работу: {vacancy}. Прочитайте предложение и ответьте до {until}: {link}' },
    uz: { subject: 'Ish taklifi: {vacancy}', body: 'Assalomu alaykum, {name}! {company} sizga ish taklif qilishdan mamnun: {vacancy}. Taklifni o‘qing va {until} gacha javob bering: {link}' },
  },
  offer_reminder: {
    en: { subject: 'Your offer is waiting: {vacancy}', body: 'Hello, {name}! The offer from {company} is open until {until}. Read it and answer here: {link}' },
    ru: { subject: 'Предложение ждёт ответа: {vacancy}', body: 'Здравствуйте, {name}! Предложение от {company} действует до {until}. Прочитать и ответить можно здесь: {link}' },
    uz: { subject: 'Taklif javob kutmoqda: {vacancy}', body: 'Assalomu alaykum, {name}! {company} taklifi {until} gacha amal qiladi. Shu yerda o‘qib, javob berishingiz mumkin: {link}' },
  },
  contract: {
    en: { subject: 'Your contract: {vacancy}', body: 'Hello, {name}! Your employment contract with {company} is the next step. What to bring and what happens is on your page: {link}' },
    ru: { subject: 'Ваш договор: {vacancy}', body: 'Здравствуйте, {name}! Следующий шаг — трудовой договор с {company}. Что взять с собой и как всё пройдёт — на вашей странице: {link}' },
    uz: { subject: 'Shartnomangiz: {vacancy}', body: 'Assalomu alaykum, {name}! Keyingi qadam — {company} bilan mehnat shartnomasi. Nimalarni olib kelish va jarayon sahifangizda: {link}' },
  },
  first_day: {
    en: { subject: 'Your first day at {company}', body: 'Welcome to {company}, {name}! Your first day is {start}. Your plan, day by day: {link}' },
    ru: { subject: 'Ваш первый день в {company}', body: 'Добро пожаловать в {company}, {name}! Ваш первый день — {start}. Ваш план по дням: {link}' },
    uz: { subject: '{company}dagi birinchi kuningiz', body: '{company} jamoasiga xush kelibsiz, {name}! Birinchi ish kuningiz — {start}. Kunma-kun rejangiz: {link}' },
  },
  course: {
    en: { subject: 'A course for you: {course}', body: 'Hello, {name}! {company} has given you a course: {course}. Take it at your own pace and continue where you stopped: {link}' },
    ru: { subject: 'Курс для вас: {course}', body: 'Здравствуйте, {name}! {company} назначила вам курс «{course}». Проходите в своём темпе и продолжайте с того же места: {link}' },
    uz: { subject: 'Siz uchun kurs: {course}', body: 'Assalomu alaykum, {name}! {company} sizga “{course}” kursini tayinladi. O‘z sur’atingizda o‘rganing, to‘xtagan joyingizdan davom eting: {link}' },
  },
  answer: {
    en: { subject: 'An answer to your request: {vacancy}', body: 'Hello, {name}! {company} has answered your request. Read the answer on your page: {link}' },
    ru: { subject: 'Ответ на ваше обращение: {vacancy}', body: 'Здравствуйте, {name}! {company} ответила на ваше обращение. Ответ — на вашей странице: {link}' },
    uz: { subject: 'Murojaatingizga javob: {vacancy}', body: 'Assalomu alaykum, {name}! {company} murojaatingizga javob berdi. Javob sahifangizda: {link}' },
  },
  invited: {
    en: { subject: 'An invitation to apply: {vacancy}', body: 'Hello, {name}! {company} is looking for people for {vacancy} and invites you to apply. What the job is and the first step are on your page: {link} If it is not for you, you need not do anything.' },
    ru: { subject: 'Приглашение на вакансию: {vacancy}', body: 'Здравствуйте, {name}! {company} ищет людей на вакансию «{vacancy}» и приглашает вас откликнуться. Что это за работа и с чего начать, написано на вашей странице: {link} Если это вам не подходит, ничего делать не нужно.' },
    uz: { subject: 'Ishga taklif: {vacancy}', body: 'Assalomu alaykum, {name}! {company} “{vacancy}” lavozimiga odam izlayapti va sizni ariza berishga taklif qiladi. Ish haqida va birinchi qadam sahifangizda: {link} Agar bu sizga mos kelmasa, hech narsa qilish shart emas.' },
  },
  welcome: {
    en: { subject: 'Your page at {company}', body: 'Hello, {name}! {company} has made a personal page for you. Your courses, certificates and skills are there, and it opens without a password: {link}' },
    ru: { subject: 'Ваша страница в {company}', body: 'Здравствуйте, {name}! {company} создала для вас личную страницу. Там ваши курсы, сертификаты и навыки, пароль не нужен: {link}' },
    uz: { subject: '{company} kompaniyasidagi sahifangiz', body: 'Assalomu alaykum, {name}! {company} siz uchun shaxsiy sahifa ochdi. Unda kurslaringiz, sertifikatlaringiz va ko‘nikmalaringiz bor, parol kerak emas: {link}' },
  },
  check: {
    en: { subject: 'Questions about your work: {company}', body: 'Hello, {name}! {company} asks you to answer some questions about your work. Your page says how many there are and how much time you have: {link}' },
    ru: { subject: 'Вопросы о вашей работе: {company}', body: 'Здравствуйте, {name}! {company} просит ответить на вопросы о вашей работе. Сколько их и сколько есть времени, написано на вашей странице: {link}' },
    uz: { subject: 'Ishingiz haqida savollar: {company}', body: 'Assalomu alaykum, {name}! {company} ishingiz haqidagi savollarga javob berishingizni so‘raydi. Nechta savol va qancha vaqt borligi sahifangizda yozilgan: {link}' },
  },
};

const MONTHS: Record<Locale, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
};
/** "5 January" / "5 января" / "5-yanvar". Written out here because server locales differ in Uzbek. */
export function dayText(day: string, locale: Locale): string {
  const [, month, date] = day.slice(0, 10).split('-').map(Number), name = MONTHS[locale][month - 1];
  return locale === 'uz' ? `${date}-${name}` : `${date} ${name}`;
}
/** A moment in Tashkent time. */
export function momentText(at: string, locale: Locale): string {
  const local = new Date(Date.parse(at) + 5 * 3_600_000).toISOString();
  return `${dayText(local, locale)}, ${local.slice(11, 16)}`;
}

export const fill = (text: string, values: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (whole, key) => values[key] ?? whole).replace(/[ \t]+\n/g, '\n').trim();
