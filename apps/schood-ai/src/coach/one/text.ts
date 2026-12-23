import { useCallback } from 'react';
import { format, type Catalogs, type Locale, type Params } from '../../../../../packages/service-i18n/src/format.ts';
import { useI18n } from '../../core/index.ts';

// Every text of the Schood Coach app, the three languages side by side. Loaded with the
// app, not with the rest of Schood AI. The Uzbek and Russian are written from the meaning.

const c = (en: string, uz: string, ru: string): Record<Locale, string> => ({ en, uz, ru });
const TEXT = {
  loading: c('Loading', 'Yuklanmoqda', 'Загружается'),
  back: c('Back', 'Orqaga', 'Назад'),
  settings: c('Settings', 'Sozlamalar', 'Настройки'),
  retry: c('Try again', 'Qayta urinish', 'Попробовать ещё раз'),
  failed: c('This did not load. Check your connection and try again.', 'Ochilmadi. Internetni tekshirib, qayta urinib ko‘ring.', 'Не загрузилось. Проверьте интернет и попробуйте ещё раз.'),
  not_saved: c('This was not saved. Please try again.', 'Saqlanmadi. Qayta urinib ko‘ring.', 'Не сохранилось. Попробуйте ещё раз.'),
  // --- home ---
  empty_title: c('What do you want to learn?', 'Nimani o‘rganmoqchisiz?', 'Чему хотите научиться?'),
  empty_lead: c('Write it to the coach in the chat. Your plan, notes and cards will then appear here.', 'Buni chatda yozing. Keyin rejangiz, eslatmalaringiz va kartochkalaringiz shu yerda ko‘rinadi.', 'Напишите об этом коучу в чате. Потом здесь появятся ваш план, заметки и карточки.'),
  open_chat: c('Open the chat', 'Chatni ochish', 'Открыть чат'),
  continue_chat: c('Continue in the chat', 'Chatda davom etish', 'Продолжить в чате'),
  step_of: c('Step {n} of {total}', '{n}-qadam, jami {total} ta', 'Шаг {n} из {total}'),
  all_done: c('All {total} steps done', 'Hamma {total} qadam tugadi', 'Пройдены все шаги: {total}'),
  no_steps: c('No plan yet', 'Hali reja yo‘q', 'Плана пока нет'),
  cards_due: c('{count|one:# card|other:# cards} to review today', 'Bugun {count} ta kartochkani takrorlash kerak', 'Сегодня повторить: {count|one:# карточку|few:# карточки|other:# карточек}'),
  cards_none_due: c('No cards to review today', 'Bugun takrorlanadigan kartochka yo‘q', 'Сегодня повторять нечего'),
  cards_none: c('Cards from your lessons will appear here', 'Darslarda tayyorlangan kartochkalar shu yerda chiqadi', 'Здесь появятся карточки с уроков'),
  review: c('Review', 'Takrorlash', 'Повторить'),
  topics: c('All topics', 'Hamma mavzular', 'Все темы'),
  other_topics: c('Other topics', 'Boshqa mavzular', 'Другие темы'),
  add_text: c('Learn from a text or PDF', 'Matn yoki PDF asosida o‘rganish', 'Учиться по тексту или PDF'),
  allowance: c('Lesson messages today: {used} of {total}', 'Bugungi dars xabarlari: {total} tadan {used} tasi ishlatildi', 'Сообщения для уроков сегодня: {used} из {total}'),
  private: c('Schood Coach is in private testing now. For the time being only invited people can learn with it.', 'Schood Coach hozir sinovdan o‘tyapti. Hozircha undan faqat taklif qilinganlar foydalana oladi.', 'Schood Coach сейчас проходит закрытую проверку. Пока заниматься могут только приглашённые.'),
  no_plan: c('Lessons with Schood Coach come with a Schood AI plan.', 'Schood Coach darslari Schood AI obunasiga kiradi.', 'Уроки со Schood Coach входят в подписку Schood AI.'),
  day_done: c('You have used today’s lesson messages. Your cards and notes are still open.', 'Bugungi dars xabarlari tugadi. Kartochka va eslatmalaringiz ochiq.', 'Сообщения для уроков на сегодня закончились. Карточки и заметки открыты.'),
  // --- a topic ---
  path: c('Your path', 'O‘quv yo‘lingiz', 'Ваш путь'),
  here: c('You are here', 'Hozir shu yerdasiz', 'Вы здесь'),
  done_on: c('Done on {date}', '{date} kuni tugatdingiz', 'Пройдено {date}'),
  shown: c('What you have shown', 'Natijalaringiz', 'Ваши результаты'),
  shown_answers: c('Right answers: {right} of {asked}', '{asked} ta savoldan {right} tasiga to‘g‘ri javob berdingiz', 'Верных ответов: {right} из {asked}'),
  shown_none: c('Nothing yet. This fills in as you answer questions in the lessons.', 'Hozircha natija yo‘q. Darslarda savollarga javob berganingizdan keyin chiqadi.', 'Пока пусто. Результаты появятся, когда вы ответите на вопросы в уроках.'),
  shown_cards: c('Cards: {total}, for today: {due}', 'Kartochkalar: {total} ta, bugunga: {due} ta', 'Карточек: {total}, на сегодня: {due}'),
  remembers: c('What the coach remembers about you', 'Coach siz haqingizda nimani eslab qolgan', 'Что коуч помнит о вас'),
  source: c('Your text', 'Siz qo‘shgan matn', 'Ваш текст'),
  source_add: c('Add a text or PDF to this topic', 'Bu mavzuga matn yoki PDF qo‘shish', 'Добавить к теме текст или PDF'),
  source_replace: c('Replace it', 'Boshqasiga almashtirish', 'Заменить'),
  remove: c('Delete this topic', 'Mavzuni o‘chirish', 'Удалить тему'),
  remove_ask: c('Its plan, notes, cards and saved messages will be deleted. This cannot be undone.', 'Rejasi, eslatmalari, kartochkalari va saqlangan yozishmalari o‘chib ketadi. Ularni tiklab bo‘lmaydi.', 'Пропадут план, заметки, карточки и сохранённая переписка. Вернуть их будет нельзя.'),
  gone: c('This topic is no longer here.', 'Bu mavzu endi yo‘q.', 'Этой темы больше нет.'),
  // --- cards ---
  left: c('{count} left', '{count} ta qoldi', 'Осталось: {count}'),
  show: c('Show the answer', 'Javobni ko‘rsatish', 'Показать ответ'),
  how_well: c('How well did you remember it?', 'Qanchalik esladingiz?', 'Насколько хорошо вспомнили?'),
  again: c('Forgot', 'Esimda yo‘q', 'Не помню'),
  hard: c('Hard', 'Qiyin', 'Трудно'),
  good: c('Good', 'Yaxshi', 'Хорошо'),
  easy: c('Easy', 'Oson', 'Легко'),
  soon: c('again today', 'bugun yana', 'сегодня ещё раз'),
  tomorrow: c('tomorrow', 'ertaga', 'завтра'),
  in_days: c('in {count|one:# day|other:# days}', '{count} kundan keyin', 'через {count|one:# день|few:# дня|other:# дней}'),
  card_wrong: c('Delete this card', 'Kartochkani o‘chirish', 'Удалить карточку'),
  cards_finished: c('That is all for today', 'Bugunga shu yetarli', 'На сегодня всё'),
  cards_finished_lead: c('Cards you find hard come back sooner, easy ones later.', 'Qiyin kartochkalar tezroq qaytadi, osonlari keyinroq.', 'Трудные карточки вернутся раньше, лёгкие позже.'),
  to_topics: c('Back to my topics', 'Mavzularimga qaytish', 'К моим темам'),
  // --- a text ---
  add_title: c('Learn from your own text', 'O‘z matningiz asosida o‘rganing', 'Учитесь по своему тексту'),
  add_lead: c('The coach will explain it, ask you questions and make cards from it.', 'Coach uni tushuntirib beradi, savol beradi va kartochka tayyorlaydi.', 'Коуч объяснит его, задаст вопросы и сделает карточки.'),
  choose_pdf: c('Choose a PDF or text file', 'PDF yoki matnli fayl tanlash', 'Выбрать PDF или текстовый файл'),
  file_private: c('The file is read on your phone. Only its text is saved.', 'Fayl telefoningizning o‘zida o‘qiladi. Faqat matni saqlanadi.', 'Файл читается прямо на вашем телефоне. Сохраняется только текст.'),
  reading: c('Reading the file', 'Fayl o‘qilmoqda', 'Читаю файл'),
  or_paste: c('Or paste the text', 'Yoki matnni shu yerga qo‘ying', 'Или вставьте текст'),
  text_title: c('Name', 'Nomi', 'Название'),
  text_for: c('For which topic?', 'Qaysi mavzu uchun?', 'Для какой темы?'),
  new_topic: c('A new topic', 'Yangi mavzu', 'Новая тема'),
  chars: c('{count} of {max} characters', '{max} belgidan {count} tasi', '{count} из {max} символов'),
  cut: c('This file is long. The coach will use the first {max} characters; you can shorten the text yourself.', 'Fayl uzun ekan. Coach dastlabki {max} belgini oladi; matnni o‘zingiz qisqartirishingiz ham mumkin.', 'Файл длинный. Коуч возьмёт первые {max} символов; текст можно сократить и самостоятельно.'),
  no_text: c('There is no text in this file: its pages are pictures. Send photos of the pages to the chat.', 'Bu faylda matn yo‘q, sahifalari rasm ekan. Kerakli sahifalarni rasmga olib, chatga yuboring.', 'В этом файле нет текста, только изображения страниц. Пришлите фото нужных страниц в чат.'),
  bad_file: c('This file could not be read. Try another one or paste the text.', 'Bu faylni o‘qib bo‘lmadi. Boshqasini tanlang yoki matnni qo‘ying.', 'Этот файл не прочитался. Выберите другой или вставьте текст.'),
  save_text: c('Give it to the coach', 'Coachga yuborish', 'Отдать коучу'),
  saving: c('Saving', 'Saqlanmoqda', 'Сохраняется'),
  text_saved: c('The coach has your text', 'Matningiz coachda', 'Текст у коуча'),
  text_saved_lead: c('Open the chat and choose what to do with it.', 'Chatni ochib, u bilan nima qilishni tanlang.', 'Откройте чат и выберите, что с ним делать.'),
  topics_full: c('You have {max} topics, and more cannot be saved. Choose one of them or delete one first.', 'Sizda {max} ta mavzu bor, bundan ko‘pi saqlanmaydi. Shulardan birini tanlang yoki avval bittasini o‘chiring.', 'Сохранить больше тем нельзя, сейчас их {max}. Выберите одну из них или сначала удалите лишнюю.'),
  consent: c('First enter your age on the Schood site. You do this only once.', 'Avval Schood saytida yoshingizni ko‘rsating. Bu faqat bir marta so‘raladi.', 'Сначала укажите возраст на сайте Schood. Это нужно сделать один раз.'),
  consent_open: c('Open the Schood site', 'Schood saytini ochish', 'Открыть сайт Schood'),
  // --- settings ---
  language: c('Language', 'Til', 'Язык'),
  saved: c('Saved', 'Saqlandi', 'Сохранено'),
  reminder: c('Remind me to learn', 'Darsni eslatib turish', 'Напоминать об уроке'),
  reminder_off: c('Do not remind me', 'Eslatmasin', 'Не напоминать'),
  reminder_hint: c('At most one message a day, only when you have not studied that day. Your time zone: {zone}.', 'Kuniga ko‘pi bilan bitta xabar keladi. O‘sha kuni shug‘ullangan bo‘lsangiz, kelmaydi. Vaqt mintaqangiz: {zone}.', 'Не больше одного сообщения в день и только если вы ещё не занимались. Ваш часовой пояс: {zone}.'),
  data: c('Your data', 'Ma’lumotlaringiz', 'Ваши данные'),
  data_lead: c('The coach keeps your topics, notes, cards and the last 30 days of lesson messages.', 'Coach mavzularingiz, eslatmalaringiz, kartochkalaringiz va oxirgi 30 kundagi dars yozishmalarini saqlaydi.', 'Коуч хранит ваши темы, заметки, карточки и переписку на уроках за последние 30 дней.'),
  erase: c('Delete everything', 'Hammasini o‘chirish', 'Удалить всё'),
  erase_ask: c('All topics, notes, cards and saved messages will be deleted. This cannot be undone. The Telegram chat itself stays.', 'Hamma mavzu, eslatma, kartochka va saqlangan yozishmalar o‘chib ketadi, ularni tiklab bo‘lmaydi. Telegramdagi chatning o‘zi joyida qoladi.', 'Пропадут все темы, заметки, карточки и сохранённая переписка, вернуть их будет нельзя. Сам чат в Telegram останется.'),
  erased: c('Everything is deleted', 'Hammasi o‘chirildi', 'Всё удалено'),
  yes_delete: c('Yes, delete', 'Ha, o‘chirilsin', 'Да, удалить'),
  keep: c('No, keep it', 'Yo‘q, qolsin', 'Нет, оставить'),
  mistakes: c('The coach can make mistakes. Check important facts.', 'Coach xato qilishi mumkin. Muhim ma’lumotlarni tekshirib oling.', 'Коуч может ошибаться. Важные факты проверяйте.'),
  // --- signing in ---
  link_title: c('Link your Schood account', 'Schood akkauntingizni ulang', 'Привяжите аккаунт Schood'),
  link_lead: c('Then the coach can remember your lessons, and they are the same here and in the chat.', 'Shunda coach darslaringizni eslab qoladi. Bu yerda ham, chatda ham bir xil ko‘rinadi.', 'Тогда коуч запомнит ваши уроки, и здесь будет то же, что в чате.'),
  link_button: c('Link the account', 'Akkauntni ulash', 'Привязать аккаунт'),
  signin_title: c('Sign in to see your topics', 'Mavzularingizni ko‘rish uchun kiring', 'Войдите, чтобы увидеть свои темы'),
  signin_button: c('Sign in', 'Kirish', 'Войти'),
  staff_title: c('Open it in your browser', 'Brauzerda oching', 'Откройте в браузере'),
  staff_lead: c('This is a Schood staff account. To keep it safe, it opens only where you have signed in yourself. The chat with the coach works here as usual.', 'Bu Schood xodimining akkaunti. Xavfsizlik uchun u faqat o‘zingiz kirgan brauzerda ochiladi. Coach bilan yozishma shu yerda odatdagidek ishlayveradi.', 'Это аккаунт сотрудника Schood. Ради безопасности он открывается только там, где вы вошли сами. Переписка с коучем здесь работает как обычно.'),
  staff_button: c('Open in browser', 'Brauzerda ochish', 'Открыть в браузере'),
  signin_failed: c('Telegram could not confirm this window. Close it and open it again from the chat.', 'Telegram bu oynani tasdiqlay olmadi. Uni yopib, chatdan qaytadan oching.', 'Telegram не подтвердил это окно. Закройте его и откройте снова из чата.'),
} satisfies Record<string, Record<Locale, string>>;
export type OneText = keyof typeof TEXT;

const pick = (locale: Locale) => Object.fromEntries(Object.entries(TEXT).map(([key, text]) => [key, text[locale]]));
const CATALOGS: Catalogs<string> = { en: pick('en'), uz: pick('uz'), ru: pick('ru') };

export function useOneT() {
  const { locale } = useI18n();
  return useCallback((key: OneText, params?: Params) => format(CATALOGS, locale, key, params), [locale]);
}
