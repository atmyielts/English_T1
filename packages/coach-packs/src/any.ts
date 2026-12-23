import { escapeHtml, fill } from './text.ts';
import type { Locale } from './types.ts';

// Schood Coach: the one coach that teaches anything the learner asks for. This file is what the Telegram worker, the setup script and
// the function share: its id, its public profile and every fixed text. The Uzbek and
// Russian are written from the meaning, not translated line by line.

export const ANY = 'any';
export const ANY_VERSION = '1.0.0';
/** The picture above the coach's first message (apps/schood-ai/public). */
export const ANY_WELCOME_PICTURE = '/telegram/coach-welcome.png';
export const ANY_LOCALES: readonly Locale[] = ['uz', 'ru', 'en'];
export const ANY_LANGUAGE_NAMES: Record<Locale, string> = { uz: 'O‘zbek', ru: 'Русский', en: 'English' };

type Text = Record<Locale, string>;
const c = (en: string, uz: string, ru: string): Text => ({ en, uz, ru });

/** What Telegram shows about the bot (setup-webhooks.ts). */
export const ANY_PROFILE = {
  name: c('Schood Coach', 'Schood Coach', 'Schood Coach'),
  tagline: c(
    'Learn anything you want, step by step. In Uzbek, Russian or English.',
    'Istagan narsangizni qadam-baqadam o‘rganing. O‘zbek, rus va ingliz tillarida.',
    'Учитесь чему угодно, шаг за шагом. На узбекском, русском или английском.',
  ),
  description: c(
    'Write what you want to learn: a school subject, a language, a skill for work or a hobby. The coach makes a short plan, explains one thing at a time and checks that you understood it.\n\nIt remembers where you stopped, so you can come back any time.',
    'Nimani o‘rganmoqchi ekaningizni yozing: maktab fani, chet tili, ishga kerakli ko‘nikma yoki qiziqqan mashg‘ulotingiz. Coach qisqa reja tuzadi, har safar bitta narsani tushuntiradi va tushunganingizni tekshiradi.\n\nQayerda to‘xtaganingizni eslab qoladi, istagan paytda davom ettirasiz.',
    'Напишите, чему хотите научиться: школьному предмету, языку, рабочему навыку или хобби. Коуч составит короткий план, будет объяснять по одной мысли за раз и проверит, что вы поняли.\n\nОн помнит, где вы остановились, поэтому вернуться можно в любой момент.',
  ),
  commands: [
    { command: 'start', description: c('Start or continue', 'Boshlash yoki davom ettirish', 'Начать или продолжить') },
    { command: 'new', description: c('Learn something new', 'Yangi mavzu boshlash', 'Начать новую тему') },
    { command: 'subjects', description: c('My subjects', 'Mavzularim', 'Мои темы') },
    { command: 'plan', description: c('My plan', 'Rejam', 'Мой план') },
    { command: 'practice', description: c('Ways to practise', 'Mashq qilish usullari', 'Способы потренироваться') },
    { command: 'review', description: c('Review my cards', 'Kartochkalarni takrorlash', 'Повторить карточки') },
    { command: 'reminder', description: c('Daily reminder', 'Kunlik eslatma', 'Ежедневное напоминание') },
    { command: 'stop', description: c('Stop for now', 'Hozircha to‘xtatish', 'Остановиться на сегодня') },
    { command: 'language', description: c('Change the language', 'Tilni o‘zgartirish', 'Сменить язык') },
    { command: 'forget', description: c('Delete everything saved', 'Saqlangan hamma narsani o‘chirish', 'Удалить всё сохранённое') },
    { command: 'help', description: c('How it works', 'Qanday ishlaydi', 'Как это работает') },
  ],
} as const;

const TEXTS = {
  // --- the first minute ---------------------------------------------------------------------------------
  start: c(
    'Hello! I’m Schood Coach. I can teach you anything: a school subject, a language, a skill for work or a hobby.\n\n<b>What do you want to learn?</b>\nWrite it in your own words. For example: “Excel for my job” or “chess from zero”.',
    'Assalomu alaykum! Men Schood Coach’man. Istagan narsangizni o‘rgataman: maktab fani, chet tili, ishga kerakli ko‘nikma yoki qiziqqan mashg‘ulotingiz.\n\n<b>Nimani o‘rganmoqchisiz?</b>\nO‘z so‘zingiz bilan yozing. Masalan: «ishim uchun Excel» yoki «shaxmatni noldan».',
    'Здравствуйте! Я Schood Coach. Научу чему угодно: школьному предмету, языку, рабочему навыку или хобби.\n\n<b>Чему хотите научиться?</b>\nНапишите своими словами. Например: «Excel для работы» или «шахматы с нуля».',
  ),
  new: c('What do you want to learn now? Write it in your own words.', 'Endi nimani o‘rganmoqchisiz? O‘z so‘zingiz bilan yozing.', 'Чему хотите научиться теперь? Напишите своими словами.'),
  new_kept: c('Your other subjects are saved: /subjects', 'Avvalgi mavzularingiz saqlangan: /subjects', 'Прежние темы сохранены: /subjects'),
  // --- coming back --------------------------------------------------------------------------------------
  resume: c('<b>{title}</b>\nYou are on step {n} of {total}: {step}', '<b>{title}</b>\nJami {total} qadam, hozir {n}-qadamdasiz: {step}', '<b>{title}</b>\nСейчас шаг {n} из {total}: {step}'),
  resume_notes: c('What I remember about you:', 'Siz haqingizda eslab qolganlarim:', 'Что я помню о вас:'),
  resume_last: c('My last message was:', 'Oxirgi yozganim:', 'Моё последнее сообщение:'),
  resume_next: c('Write your answer, or press “Continue”.', 'Javobingizni yozing yoki «Davom etish» tugmasini bosing.', 'Напишите ответ или нажмите «Продолжить».'),
  finished: c(
    'You have finished every step of <b>{title}</b>. You can ask more questions about it or start something new.',
    '<b>{title}</b>: hamma qadamni tugatdingiz! Shu mavzuda yana savol berishingiz yoki yangi mavzu boshlashingiz mumkin.',
    'Все шаги темы <b>{title}</b> пройдены! Можно спрашивать дальше или начать новую тему.',
  ),
  // --- the plan -----------------------------------------------------------------------------------------
  plan: c('<b>{title}</b>\nYour plan:', '<b>{title}</b>\nRejangiz:', '<b>{title}</b>\nВаш план:'),
  plan_none: c('There is no plan yet. Write what you want to learn and I will make one.', 'Hali reja yo‘q. Nimani o‘rganmoqchi ekaningizni yozing, reja tuzib beraman.', 'Плана пока нет. Напишите, чему хотите научиться, и я его составлю.'),
  plan_offer: c('Here is a new plan for the lessons that are left. Shall we use it?', 'Qolgan darslar uchun yangi reja. Shunga o‘tamizmi?', 'Вот новый план на оставшиеся уроки. Переходим на него?'),
  plan_changed: c('Done, your plan is updated.', 'Tayyor, reja yangilandi.', 'Готово, план обновлён.'),
  plan_kept: c('All right, the plan stays as it was.', 'Yaxshi, reja avvalgidek qoladi.', 'Хорошо, план остаётся прежним.'),
  step_done: c('✓ Step {n} of {total} is done', '✓ {total} qadamdan {n} tasi tugadi', '✓ Пройдено шагов: {n} из {total}'),
  // --- subjects -----------------------------------------------------------------------------------------
  subjects: c('Your subjects. Which one shall we continue?', 'Mavzularingiz. Qaysi birini davom ettiramiz?', 'Ваши темы. Какую продолжим?'),
  subjects_none: c('You have no subjects yet. Write what you want to learn.', 'Hali mavzu yo‘q. Nimani o‘rganmoqchi ekaningizni yozing.', 'Тем пока нет. Напишите, чему хотите научиться.'),
  subjects_full: c(
    'You already have {max} subjects, and I cannot keep more. To start a new one, remove one of these:',
    'Sizda {max} ta mavzu bor, bundan ko‘pini saqlay olmayman. Yangisini boshlash uchun bittasini olib tashlang:',
    'Больше тем я сохранить не могу, сейчас их {max}. Чтобы начать новую, удалите одну из этих:',
  ),
  remove_confirm: c('Remove <b>{title}</b>? Its plan, notes and saved messages will be deleted.', '<b>{title}</b> mavzusini olib tashlaymi? Rejasi, eslatmalari va saqlangan yozishmalari o‘chib ketadi.', 'Удалить тему <b>{title}</b>? Её план, заметки и сохранённая переписка пропадут.'),
  removed: c('Removed.', 'Olib tashlandi.', 'Тема удалена.'),
  // --- stop and forget ----------------------------------------------------------------------------------
  stopped: c('All right, we stop here. Your place is saved. When you want to continue, just write to me.', 'Yaxshi, shu yerda to‘xtaymiz. To‘xtagan joyingizni saqlab qo‘ydim. Davom etmoqchi bo‘lsangiz, yozavering.', 'Хорошо, остановимся здесь. Я сохраню это место. Захотите продолжить, просто напишите.'),
  stopped_none: c('There is no lesson to stop. When you want to learn something, just write to me.', 'Hozir boshlangan dars yo‘q. Biror narsa o‘rganmoqchi bo‘lsangiz, yozavering.', 'Сейчас нет начатого урока. Захотите чему-нибудь научиться, просто напишите.'),
  forget_confirm: c(
    'Delete all the subjects, plans and messages I have saved? This cannot be undone. The messages in this Telegram chat will stay; you can delete them yourself.',
    'Saqlangan hamma mavzu, reja va yozishmalarni o‘chiraymi? Keyin ularni tiklab bo‘lmaydi. Telegramdagi xabarlar esa joyida qoladi, ularni o‘zingiz o‘chirishingiz mumkin.',
    'Удалить все сохранённые темы, планы и переписку? Восстановить их будет нельзя. Сообщения в самом чате Telegram останутся, их можно удалить самостоятельно.',
  ),
  forgotten: c('Done, everything is deleted. To start again, write what you want to learn.', 'Tayyor, hammasi o‘chirildi. Qaytadan boshlash uchun nimani o‘rganmoqchi ekaningizni yozing.', 'Готово, всё удалено. Чтобы начать заново, напишите, чему хотите научиться.'),
  not_deleted: c('Nothing was deleted.', 'Hech narsa o‘chirilmadi.', 'Ничего не удалено.'),
  // --- reminders ----------------------------------------------------------------------------------------
  reminder_ask: c('When shall I remind you to learn? I write at most once a day, and only if you have not studied that day.', 'Dars vaqtini qachon eslatay? Kuniga ko‘pi bilan bir marta yozaman, o‘sha kuni shug‘ullangan bo‘lsangiz, yozmayman.', 'Когда напоминать об уроке? Пишу не чаще раза в день и только если в этот день вы ещё не занимались.'),
  reminder_now: c('Now it is set to {time}.', 'Hozir soat {time} ga qo‘yilgan.', 'Сейчас стоит {time}.'),
  reminder_set: c('Done. I will remind you at {time}. You can change it any time: /reminder', 'Tayyor. Soat {time} da eslataman. Istagan paytda o‘zgartirishingiz mumkin: /reminder', 'Готово. Напомню в {time}. Изменить можно в любой момент: /reminder'),
  reminder_off: c('Reminders are off.', 'Eslatma o‘chirildi.', 'Напоминания выключены.'),
  reminder: c('Time to learn. <b>{title}</b>, next: {step}', 'Dars vaqti bo‘ldi. <b>{title}</b>, navbatdagi qadam: {step}', 'Пора заниматься. <b>{title}</b>, дальше: {step}'),
  reminder_cards: c('Cards to review today: {count}', 'Bugun takrorlanadigan kartochkalar: {count} ta', 'Карточек на сегодня: {count}'),
  reminder_last: c('You have been away for a week, so I will stop reminding you. Your place is saved. To turn reminders on again: /reminder', 'Bir haftadan beri shug‘ullanmadingiz, shuning uchun boshqa eslatma yubormayman. To‘xtagan joyingiz saqlangan. Eslatmani qayta yoqish: /reminder', 'Вы не занимались неделю, поэтому больше напоминать не буду. Ваше место сохранено. Включить напоминания снова: /reminder'),
  // --- language and help --------------------------------------------------------------------------------
  language: c('Which language shall I write in?', 'Qaysi tilda yozay?', 'На каком языке писать?'),
  language_set: c('All right, I will write in English.', 'Yaxshi, endi o‘zbekcha yozaman.', 'Хорошо, буду писать по-русски.'),
  help: c(
    'Write what you want to learn. I will make a short plan and teach you step by step. If something is hard, ask for a hint. You can also send a text, a photo of a page or a link to a Wikipedia article. The “Open” button shows your topics, notes and cards.\n\n/new Learn something new\n/subjects Your subjects\n/plan Your plan\n/practice Role play, a quiz, explaining it back\n/review Your cards for today\n/reminder Daily reminder\n/stop Stop for now\n/language Change the language\n/forget Delete everything saved\n\nI can make mistakes, so check important facts. I can explain how health, law and money work, but I do not give personal advice about them.',
    'Nimani o‘rganmoqchi ekaningizni yozing. Qisqa reja tuzaman va qadam-baqadam o‘rgataman. Qiynalsangiz, yordam so‘rang. Matn, kitob sahifasining rasmi yoki Vikipediyadagi maqola havolasini ham yuborishingiz mumkin. «Open» tugmasida mavzularingiz, eslatmalar va kartochkalar ko‘rinadi.\n\n/new Yangi mavzu boshlash\n/subjects Mavzularingiz\n/plan Rejangiz\n/practice Rolli suhbat, test yoki o‘zingiz tushuntirib berish\n/review Bugungi kartochkalar\n/reminder Kunlik eslatma\n/stop Hozircha to‘xtatish\n/language Tilni o‘zgartirish\n/forget Saqlangan hamma narsani o‘chirish\n\nMen ham xato qilishim mumkin, shuning uchun muhim ma’lumotlarni tekshirib oling. Sog‘liq, qonun va pul haqida umumiy bilim beraman, ammo shaxsiy maslahat bermayman.',
    'Напишите, чему хотите научиться. Я составлю короткий план и буду учить шаг за шагом. Если трудно, попросите подсказку. Можно прислать текст, фото страницы или ссылку на статью в Википедии. По кнопке «Open» видны ваши темы, заметки и карточки.\n\n/new Начать новую тему\n/subjects Ваши темы\n/plan Ваш план\n/practice Ролевая игра, тест или рассказ своими словами\n/review Карточки на сегодня\n/reminder Ежедневное напоминание\n/stop Остановиться на сегодня\n/language Сменить язык\n/forget Удалить всё сохранённое\n\nЯ могу ошибаться, поэтому важные факты проверяйте. Я объясняю, как устроены здоровье, право и деньги, но личных советов по ним не даю.',
  ),
  // --- who may use it -----------------------------------------------------------------------------------
  private: c('Schood Coach is in private testing now. For the time being only invited people can use it.', 'Schood Coach hozir sinovdan o‘tyapti. Hozircha undan faqat taklif qilingan odamlar foydalana oladi.', 'Schood Coach сейчас проходит закрытую проверку. Пока им могут пользоваться только приглашённые.'),
  unlinked: c(
    'I’m Schood Coach. I can teach you anything you want, step by step.\n\nTo start, link your Schood account. Then I can remember your lessons.',
    'Men Schood Coach’man. Istagan narsangizni qadam-baqadam o‘rgataman.\n\nBoshlash uchun Schood akkauntingizni ulang. Shunda darslaringizni eslab qola olaman.',
    'Я Schood Coach. Научу чему угодно, шаг за шагом.\n\nЧтобы начать, привяжите аккаунт Schood. Тогда я смогу помнить ваши уроки.',
  ),
  no_plan: c('Schood Coach comes with a Schood AI plan. Your place is saved.', 'Schood Coach Schood AI obunasiga kiradi. To‘xtagan joyingiz saqlangan.', 'Schood Coach входит в подписку Schood AI. Ваше место сохранено.'),
  day_done: c('That was the last lesson message for today. Come back tomorrow, your place is saved.', 'Bugungi dars xabarlari tugadi. Ertaga keling, to‘xtagan joyingiz saqlangan.', 'На сегодня сообщения для уроков закончились. Возвращайтесь завтра, ваше место сохранено.'),
  linked: c('Your Schood account is linked.', 'Schood akkauntingiz ulandi.', 'Аккаунт Schood привязан.'),
  link_confirm: c('Your Schood account is linked to another Telegram. To move it here, open Schood in the browser and confirm.', 'Schood akkauntingiz boshqa Telegramga ulangan. Shu yerga ko‘chirish uchun Schood saytini ochib, tasdiqlang.', 'Ваш аккаунт Schood привязан к другому Telegram. Чтобы перенести его сюда, откройте Schood в браузере и подтвердите.'),
  link_failed: c('This link no longer works. Get a new one on the Schood site.', 'Bu havola endi ishlamaydi. Schood saytidan yangisini oling.', 'Эта ссылка больше не работает. Получите новую на сайте Schood.'),
  consent_required: c('Before we start, enter your age on the Schood site. You do this only once, and then I will write to you here.', 'Boshlashdan oldin Schood saytida yoshingizni ko‘rsating. Bu faqat bir marta so‘raladi. Keyin o‘zim shu yerga yozaman.', 'Перед началом укажите возраст на сайте Schood. Это нужно сделать один раз, потом я сам напишу вам здесь.'),
  ready: c(
    'All set! <b>What do you want to learn?</b>\nWrite it in your own words. For example: “Excel for my job” or “chess from zero”.',
    'Hammasi tayyor! <b>Nimani o‘rganmoqchisiz?</b>\nO‘z so‘zingiz bilan yozing. Masalan: «ishim uchun Excel» yoki «shaxmatni noldan».',
    'Всё готово! <b>Чему хотите научиться?</b>\nНапишите своими словами. Например: «Excel для работы» или «шахматы с нуля».',
  ),
  ready_topic: c('All set! You wrote: “{topic}”. Shall we start?', 'Hammasi tayyor! Siz «{topic}» deb yozgandingiz. Boshlaymizmi?', 'Всё готово! Вы написали: «{topic}». Начнём?'),
  consent_guardian: c('You are under 18, so a parent or guardian has to agree first. They can do it on the Schood site.', 'Siz hali 18 yoshga to‘lmagansiz. Avval ota-onangiz yoki vasiyingiz rozilik berishi kerak. Buni Schood saytida qilish mumkin.', 'Вам ещё нет 18 лет, поэтому сначала нужно согласие родителя или опекуна. Его можно дать на сайте Schood.'),
  consent_parent: c('You are under 13, so a parent has to connect your account to theirs on the Schood site first.', 'Siz hali 13 yoshga to‘lmagansiz. Avval ota-onangiz Schood saytida akkauntingizni o‘z akkauntiga ulashi kerak.', 'Вам ещё нет 13 лет. Сначала родитель должен привязать ваш аккаунт к своему на сайте Schood.'),
  // --- when a lesson cannot go on -----------------------------------------------------------------------
  no_credits: c('You do not have enough Schood AI credits for the next message. Your place is saved.', 'Keyingi xabar uchun Schood AI kreditlaringiz yetmaydi. To‘xtagan joyingiz saqlangan.', 'Для следующего сообщения не хватает кредитов Schood AI. Ваше место сохранено.'),
  capped: c('Schood AI has reached its limit for today. Please come back after {time}. Your place is saved.', 'Schood AI’ning bugungi limiti tugadi. Soat {time} dan keyin qaytib keling. To‘xtagan joyingiz saqlangan.', 'Лимит Schood AI на сегодня исчерпан. Возвращайтесь после {time}. Ваше место сохранено.'),
  paused: c('The coach is not working at the moment. Please try later. No credits were taken.', 'Coach hozir ishlamayapti. Keyinroq urinib ko‘ring. Kreditingiz sarflanmadi.', 'Коуч сейчас не работает. Попробуйте позже. Кредиты не списаны.'),
  failed: c('I could not answer this time. No credits were taken. Please send your message again.', 'Bu safar javob bera olmadim. Kreditingiz sarflanmadi. Xabaringizni yana bir marta yuboring.', 'В этот раз ответить не получилось. Кредиты не списаны. Отправьте сообщение ещё раз.'),
  too_long: c('That message is too long. Please keep it under {max} characters or send it in parts.', 'Xabar juda uzun. {max} belgidan oshirmang yoki bo‘lib-bo‘lib yuboring.', 'Сообщение слишком длинное. Уложитесь в {max} символов или отправьте его частями.'),
  // --- practice, quiz and cards -------------------------------------------------------------------------
  practice: c('How shall we practise <b>{title}</b>?', '<b>{title}</b>: qanday mashq qilamiz?', '<b>{title}</b>: как потренируемся?'),
  practice_none: c('First write what you want to learn. Then we can practise it.', 'Avval nimani o‘rganmoqchi ekaningizni yozing. Keyin shu bo‘yicha mashq qilamiz.', 'Сначала напишите, чему хотите научиться. Потом потренируемся.'),
  quiz_right: c('Right!', 'To‘g‘ri!', 'Верно!'),
  quiz_wrong: c('Not this time. The right answer is: {answer}', 'Bu safar bo‘lmadi. To‘g‘ri javob: {answer}', 'Не в этот раз. Правильный ответ: {answer}'),
  cards_added: c('New cards to review: {count}. They come back tomorrow: /review', 'Yangi kartochkalar: {count} ta. Ertaga takrorlaymiz: /review', 'Новых карточек: {count}. Повторим завтра: /review'),
  review_none: c('You have no cards yet. During lessons I make cards for words, terms and formulas worth remembering.', 'Hali kartochka yo‘q. Dars paytida yodda qolishi kerak bo‘lgan so‘z, atama va formulalardan kartochka tayyorlayman.', 'Карточек пока нет. На уроках я делаю их из слов, терминов и формул, которые стоит запомнить.'),
  review_done: c('Nothing left to review today. All your cards: {count}.', 'Bugunga takrorlash tugadi. Jami kartochkalaringiz: {count} ta.', 'На сегодня повторять больше нечего. Всего карточек: {count}.'),
  review_left: c('left: {count}', 'qoldi: {count} ta', 'осталось: {count}'),
  review_ask: c('How well did you remember it?', 'Qanchalik esladingiz?', 'Насколько хорошо вспомнили?'),
  days: c('{count} d', '{count} kun', '{count} дн.'),
  feedback_strong: c('What worked', 'Yaxshi chiqqan joylari', 'Что получилось'),
  feedback_improve: c('What to improve', 'Nimani yaxshilash kerak', 'Что улучшить'),
  source: c('Source:', 'Manba:', 'Источник:'),
  // --- what the learner sends ---------------------------------------------------------------------------
  heard: c('I heard: {text}', 'Eshitganim: {text}', 'Я услышал: {text}'),
  material_saved: c('I have your text “{title}”. What shall we do with it?', '«{title}» matnini oldim. Endi nima qilamiz?', 'Текст «{title}» у меня. Что с ним делаем?'),
  material_joined: c('I added this part to “{title}”. What shall we do with it?', 'Bu qismini ham «{title}» matniga qo‘shdim. Endi nima qilamiz?', 'Эта часть добавлена к тексту «{title}». Что с ним делаем?'),
  link_unread: c('I cannot open this link: I can only read Wikipedia articles. Copy the text you need and send it to me here.', 'Bu havolani ocholmayman, faqat Vikipediya maqolalarini o‘qiy olaman. Kerakli matnni nusxalab, shu yerga yuboring.', 'Эту ссылку открыть не получится: я читаю только статьи Википедии. Скопируйте нужный текст и пришлите сюда.'),
  file_unread: c('I cannot open this file in the chat. If it is a PDF, press the button below and choose it there. Otherwise copy the text you need, or send a photo of the page.', 'Bu faylni chatda ocholmayman. PDF bo‘lsa, pastdagi tugmani bosib, o‘sha yerda tanlang. Boshqa turdagi fayl bo‘lsa, kerakli matnni nusxalab yuboring yoki sahifani rasmga olib yuboring.', 'Открыть этот файл в чате не получится. Если это PDF, нажмите кнопку ниже и выберите его там. Если файл другого вида, скопируйте нужный текст или пришлите фото страницы.'),
  photo_unread: c('I cannot read photos at the moment. Please type the text. No credits were taken.', 'Hozir rasmlarni o‘qiy olmayapman. Matnini yozib yuboring. Kreditingiz sarflanmadi.', 'Сейчас прочитать фото не получается. Напишите текст, пожалуйста. Кредиты не списаны.'),
  voice_unread: c('I cannot listen to voice messages yet. Please type your message. No credits were taken.', 'Ovozli xabarlarni hozircha tinglay olmayman. Xabaringizni yozib yuboring. Kreditingiz sarflanmadi.', 'Голосовые сообщения я пока не слушаю. Напишите текстом, пожалуйста. Кредиты не списаны.'),
  voice_long: c('That recording is too long. Please keep it under {minutes} minutes.', 'Ovozli xabar juda uzun. {minutes} daqiqadan oshmasin.', 'Запись слишком длинная. Уложитесь в {minutes} минуты.'),
  voice_empty: c('I could not hear any words. Please try again or type. No credits were taken.', 'Hech qanday so‘z eshitilmadi. Qayta yuboring yoki yozing. Kreditingiz sarflanmadi.', 'Слов не слышно. Запишите ещё раз или напишите. Кредиты не списаны.'),
  too_big: c('This file is too big for me. Send a smaller one or paste the text.', 'Bu fayl men uchun juda katta. Kichikrog‘ini yuboring yoki matnini yozib yuboring.', 'Этот файл слишком большой. Пришлите поменьше или вставьте текст.'),
  old_button: c('This button no longer works.', 'Bu tugma endi ishlamaydi.', 'Эта кнопка больше не работает.'),
  // --- buttons ------------------------------------------------------------------------------------------
  btn_continue: c('Continue', 'Davom etish', 'Продолжить'),
  btn_hint: c('Give me a hint', 'Biroz yordam bering', 'Дайте подсказку'),
  btn_explain: c('Explain it', 'Tushuntirib bering', 'Объясните'),
  btn_quiz: c('Quiz me', 'Test bering', 'Проверьте меня'),
  btn_cards: c('Make cards', 'Kartochka tayyorlang', 'Сделайте карточки'),
  btn_check: c('Check my text', 'Matnimni tekshiring', 'Проверьте мой текст'),
  btn_role_play: c('Role play', 'Rolli suhbat', 'Ролевая игра'),
  btn_explain_back: c('I explain, you check', 'Men tushuntiraman, siz tekshiring', 'Я объясняю, вы проверяете'),
  btn_code: c('A coding exercise', 'Kod yozish mashqi', 'Задача на код'),
  btn_finish: c('Finish and give feedback', 'Tugatib, baho bering', 'Закончить и разобрать'),
  btn_review: c('Review cards', 'Kartochkalarni takrorlash', 'Повторить карточки'),
  btn_reminder: c('Remind me to learn', 'Darsni eslatib turing', 'Напоминать об уроках'),
  btn_reminder_off: c('Turn reminders off', 'Eslatmani o‘chirish', 'Выключить напоминания'),
  btn_show: c('Show the answer', 'Javobni ko‘rsatish', 'Показать ответ'),
  btn_again: c('Forgot', 'Esimda yo‘q', 'Не помню'),
  btn_hard: c('Hard', 'Qiyin', 'Трудно'),
  btn_good: c('Good', 'Yaxshi', 'Хорошо'),
  btn_easy: c('Easy', 'Oson', 'Легко'),
  btn_new: c('New subject', 'Yangi mavzu', 'Новая тема'),
  btn_subjects: c('My subjects', 'Mavzularim', 'Мои темы'),
  btn_remove: c('Remove', 'Olib tashlash', 'Удалить'),
  btn_delete_yes: c('Yes, delete', 'Ha, o‘chirilsin', 'Да, удалить'),
  btn_delete_no: c('No, keep it', 'Yo‘q, qolsin', 'Нет, оставить'),
  btn_plan_yes: c('Use the new plan', 'Yangi rejaga o‘tish', 'Перейти на новый'),
  btn_plan_no: c('Keep my plan', 'Avvalgisi qolsin', 'Оставить прежний'),
  btn_pdf: c('Add a PDF', 'PDF qo‘shish', 'Добавить PDF'),
  btn_begin: c('Start', 'Boshlash', 'Начать'),
  btn_site: c('Open the Schood site', 'Schood saytini ochish', 'Открыть сайт Schood'),
  btn_link: c('Link my Schood account', 'Schood akkauntimni ulash', 'Привязать аккаунт Schood'),
  btn_plans: c('See the plans', 'Obunalarni ko‘rish', 'Посмотреть подписки'),
  btn_practice: c('Practise on Schood: {name}', 'Schood’da mashq qilish: {name}', 'Практика на Schood: {name}'),
  /** What the “Continue” button says for the learner. */
  say_continue: c('Let’s continue.', 'Davom etamiz.', 'Давайте продолжим.'),
  say_hint: c('Give me a hint, please.', 'Biroz yordam bering.', 'Дайте подсказку, пожалуйста.'),
  say_explain: c('Please explain why.', 'Nega shunday ekanini tushuntirib bering.', 'Объясните, пожалуйста, почему так.'),
  say_explain_text: c('Please explain this text to me.', 'Shu matnni menga tushuntirib bering.', 'Объясните мне этот текст.'),
  say_quiz: c('Quiz me.', 'Menga test bering.', 'Проверьте меня.'),
  say_cards: c('Make cards for me.', 'Menga kartochka tayyorlang.', 'Сделайте мне карточки.'),
  say_check: c('Check my text, please.', 'Matnimni tekshirib bering.', 'Проверьте мой текст, пожалуйста.'),
  say_role_play: c('Let’s do a role play.', 'Rollarga bo‘linib suhbatlashamiz.', 'Давайте разыграем ситуацию.'),
  say_explain_back: c('I will explain it to you, and you check me.', 'Men sizga tushuntirib beraman, siz tekshiring.', 'Я объясню вам, а вы проверьте.'),
  say_code: c('Give me a coding exercise.', 'Menga kod yozish mashqini bering.', 'Дайте мне задачу на код.'),
  say_finish: c('Let’s finish. How did I do?', 'Shu yerda tugatamiz. Qanday chiqdi?', 'Давайте закончим. Как у меня получилось?'),
  say_photo: c('Please help me with what is in this photo.', 'Shu rasmdagi narsani tushunishimga yordam bering.', 'Помогите разобраться с тем, что на этом фото.'),
} satisfies Record<string, Text>;
export type AnyText = keyof typeof TEXTS;
export const ANY_TEXTS: Readonly<Record<AnyText, Text>> = TEXTS;

/** A fixed text as Telegram HTML; the values are escaped. */
export function anySay(locale: Locale, key: AnyText, values: Record<string, string | number> = {}): string {
  return fill(TEXTS[key][locale], Object.fromEntries(Object.entries(values).map(([name, value]) => [name, typeof value === 'string' ? escapeHtml(value) : value])));
}
/** A fixed text for a button or a toast (plain text). */
export const anyPlain = (locale: Locale, key: AnyText, values: Record<string, string | number> = {}): string => fill(TEXTS[key][locale], values);
