import type { LearningEventKind } from '../../types.ts';
import type { L } from './text.ts';

// E1 Journeys: multi-month programmes with weekly chapters and a graduation,
// authored here and built over the learner tools and Schood practice.
//
// A task counts only verified learning events (a scored turn, a passed check, a
// finished drill or mock) that match its feature, kinds and skill prefix, or a
// then-vs-now sample. Skill ids follow `<domain>.<skill>[.<node>]`, the convention
// documented in docs/product/ai-requests/engage.md. Tasks
// without `match` are recommendations (Schood practice apps) and never block a
// chapter.

export interface TaskMatch {
  features: string[];
  kinds?: LearningEventKind[];
  /** Prefix of the event's skill, for example `ielts.speaking`. */
  skill?: string;
  /** A story arc: events whose ref starts with `story:<arc>:`. */
  arc?: string;
  /** A then-vs-now sample of this kind recorded in the window. */
  sample?: 'voice' | 'writing';
}
export interface JourneyTask {
  id: string;
  title: L;
  match?: TaskMatch;
  count: number;
  /** In-app path (`/speak`, `/stories/...`) or an https link to a Schood practice app. */
  link: string;
}
export interface Chapter { week: number; title: L; focus: L; tasks: JourneyTask[] }
export interface Journey {
  key: string;
  title: L;
  lead: L;
  weeks: number;
  /** The lifetime-path goal this journey completes. */
  goalKey: string;
  level: string;
  chapters: Chapter[];
  graduation: { title: L; lead: L; certificate: string | null };
}

const IELTS_PRACTICE = 'https://practice.ielts.schood.online';
const IELTS_SIMULATOR = 'https://ielts.schood.online';

// What counts, by the tool that reports it (learner/speaking.ts, writing.ts, texts.ts, pronunciation.ts, brief.ts).
const SPEAKING: TaskMatch = { features: ['L4'], kinds: ['drill_finished'], skill: 'speaking.' };
const ROLEPLAY: TaskMatch = { features: ['L4'], kinds: ['drill_finished'], skill: 'speaking.roleplay' };
const IELTS_MOCK: TaskMatch = { features: ['L4'], kinds: ['mock_finished'], skill: 'ielts.speaking' };
const TASK_1: TaskMatch = { features: ['L3'], kinds: ['drill_finished'], skill: 'writing.ielts_task1' };
const TASK_2: TaskMatch = { features: ['L3'], kinds: ['drill_finished'], skill: 'writing.ielts_task2' };
const READING: TaskMatch = { features: ['L10'], kinds: ['drill_finished'], skill: 'reading.' };
const PRONUNCIATION: TaskMatch = { features: ['L13'], kinds: ['drill_finished'], skill: 'pronunciation.' };
const DAILY: TaskMatch = { features: ['L14'], kinds: ['drill_finished'], skill: 'daily.brief' };
const ANY_PRACTICE: TaskMatch = { features: ['L3', 'L4', 'L10', 'L13', 'L14'], kinds: ['drill_finished', 'mock_finished'] };
const VOICE: TaskMatch = { features: [], sample: 'voice' };
const TASHKENT_LIGHTS: TaskMatch = { features: ['E8'], kinds: ['check_passed'], arc: 'tashkent_lights' };

const TASK_1_LINK = '/write?exam=ielts_task1', TASK_2_LINK = '/write?exam=ielts_task2';

export const JOURNEYS: Journey[] = [
  {
    key: 'ielts_55_70',
    title: { en: 'Towards IELTS 7.0: a 16-week programme', uz: 'IELTS 7.0 sari: 16 haftalik dastur', ru: 'К IELTS 7.0: программа на 16 недель' },
    lead: {
      en: 'For learners at about band 5.5 aiming for 7.0: sixteen weekly chapters of speaking, writing and reading with feedback, listening in Schood IELTS Practice, and speaking mocks on the way.',
      uz: 'Hozir taxminan 5.5 ball olib, 7.0 ballni maqsad qilganlar uchun o‘n olti haftalik dastur: gapirish, yozish va o‘qish bo‘yicha izohli mashqlar, Schood IELTS Practice’da tinglash va yo‘l-yo‘lakay speaking sinovlari.',
      ru: 'Для тех, у кого сейчас около 5.5 и цель — 7.0: шестнадцать недель разговорной практики, письма и чтения с разбором, аудирование в Schood IELTS Practice и пробные экзамены по Speaking.',
    },
    weeks: 16, goalKey: 'ielts', level: 'B1',
    chapters: [
      { week: 1, title: { en: 'Where you start', uz: 'Qayerdan boshlaysiz', ru: 'С чего вы начинаете' }, focus: { en: 'A speaking mock and your day-1 voice, so you have something to compare with later.', uz: 'Speaking sinovi va birinchi kundagi ovozingiz: keyin solishtirish uchun.', ru: 'Пробный экзамен по Speaking и ваш голос в первый день, чтобы потом было с чем сравнить.' }, tasks: [
        { id: 'mock', title: { en: 'Your first IELTS speaking mock', uz: 'Birinchi IELTS speaking sinovingiz', ru: 'Первый пробный экзамен IELTS Speaking' }, match: IELTS_MOCK, count: 1, link: '/speak' },
        { id: 'voice', title: { en: 'Record your day-1 speaking sample', uz: 'Birinchi kundagi nutq namunangizni yozib oling', ru: 'Запишите образец речи первого дня' }, match: VOICE, count: 1, link: '/then-vs-now' },
      ] },
      { week: 2, title: { en: 'Listening, Parts 1 and 2', uz: 'Listening: 1- va 2-qismlar', ru: 'Listening: части 1 и 2' }, focus: { en: 'Forms, numbers and spelling: the marks people lose for no reason.', uz: 'Anketalar, raqamlar va imlo: bekorga yo‘qotiladigan ballar.', ru: 'Анкеты, числа и орфография: баллы, которые теряют зря.' }, tasks: [
        { id: 'story', title: { en: 'Two Tashkent Lights episodes (listening)', uz: 'Tashkent Lights’dan ikkita qism (tinglash)', ru: 'Два эпизода Tashkent Lights (аудирование)' }, match: TASHKENT_LIGHTS, count: 2, link: '/stories/tashkent_lights' },
        { id: 'practice', title: { en: 'A Listening test in Schood IELTS Practice', uz: 'Schood IELTS Practice’da Listening testi', ru: 'Тест Listening в Schood IELTS Practice' }, count: 1, link: IELTS_PRACTICE },
      ] },
      { week: 3, title: { en: 'Reading: True, False, Not Given', uz: 'Reading: True, False, Not Given', ru: 'Reading: True, False, Not Given' }, focus: { en: 'What the text says, what it does not say, and the difference.', uz: 'Matn nima deydi, nima demaydi va ularning farqi.', ru: 'Что сказано в тексте, чего в нём нет, и в чём разница.' }, tasks: [
        { id: 'reading', title: { en: 'Three texts with questions', uz: 'Savollari bilan uchta matn', ru: 'Три текста с вопросами' }, match: READING, count: 3, link: '/reading' },
        { id: 'practice', title: { en: 'A Reading test in Schood IELTS Practice', uz: 'Schood IELTS Practice’da Reading testi', ru: 'Тест Reading в Schood IELTS Practice' }, count: 1, link: IELTS_PRACTICE },
      ] },
      { week: 4, title: { en: 'Mock 1', uz: '1-sinov imtihoni', ru: 'Пробный экзамен 1' }, focus: { en: 'A speaking mock with an estimated band to improve on.', uz: 'Speaking sinovi: keyin oshirib boradigan taxminiy ballingiz.', ru: 'Пробный экзамен по Speaking: примерный балл, который вы будете улучшать.' }, tasks: [
        { id: 'mock', title: { en: 'An IELTS speaking mock', uz: 'IELTS speaking sinovi', ru: 'Пробный экзамен IELTS Speaking' }, match: IELTS_MOCK, count: 1, link: '/speak' },
        { id: 'sim', title: { en: 'A full test in the Schood IELTS simulator', uz: 'Schood IELTS simulyatorida to‘liq test', ru: 'Полный тест в симуляторе Schood IELTS' }, count: 1, link: IELTS_SIMULATOR },
      ] },
      { week: 5, title: { en: 'Writing Task 1', uz: 'Writing Task 1', ru: 'Writing Task 1' }, focus: { en: 'An overview sentence and the right comparisons.', uz: 'Umumiy tavsif (overview) jumlasi va to‘g‘ri taqqoslashlar.', ru: 'Обзорное предложение и правильные сравнения.' }, tasks: [
        { id: 'task1', title: { en: 'Two Task 1 reports with a band per criterion', uz: 'Har bir mezon bo‘yicha balli ikkita Task 1 hisoboti', ru: 'Два отчёта Task 1 с баллом по каждому критерию' }, match: TASK_1, count: 2, link: TASK_1_LINK },
        { id: 'writing', title: { en: 'Save your first piece of writing as a then-vs-now sample', uz: 'Birinchi yozma ishingizni «oldin va hozir» namunasi sifatida saqlang', ru: 'Сохраните первую письменную работу как образец «тогда и сейчас»' }, match: { features: [], sample: 'writing' }, count: 1, link: '/then-vs-now' },
      ] },
      { week: 6, title: { en: 'Writing Task 2: structure', uz: 'Writing Task 2: tuzilma', ru: 'Writing Task 2: структура' }, focus: { en: 'A clear position, two developed ideas, a real conclusion.', uz: 'Aniq pozitsiya, ikkita to‘liq ochilgan g‘oya va to‘laqonli xulosa.', ru: 'Чёткая позиция, две развёрнутые идеи и полноценный вывод.' }, tasks: [
        { id: 'task2', title: { en: 'Two Task 2 essays, scored', uz: 'Ikkita baholangan Task 2 inshosi', ru: 'Два оценённых эссе Task 2' }, match: TASK_2, count: 2, link: TASK_2_LINK },
      ] },
      { week: 7, title: { en: 'Speaking Part 2: the cue card', uz: 'Speaking Part 2: mavzu kartochkasi', ru: 'Speaking Part 2: карточка с темой' }, focus: { en: 'One minute to plan, two minutes to talk, without running dry.', uz: 'Rejalash uchun bir daqiqa, gapirish uchun ikki daqiqa, to‘xtab qolmasdan.', ru: 'Минута на план, две минуты на речь, не замолкая.' }, tasks: [
        { id: 'p2', title: { en: 'Four speaking sessions with a report', uz: 'Hisoboti bilan to‘rtta speaking mashg‘uloti', ru: 'Четыре разговорных занятия с отчётом' }, match: SPEAKING, count: 4, link: '/speak' },
      ] },
      { week: 8, title: { en: 'Mock 2', uz: '2-sinov imtihoni', ru: 'Пробный экзамен 2' }, focus: { en: 'Halfway: compare with mock 1.', uz: 'Yarim yo‘l: 1-sinov bilan solishtiring.', ru: 'Половина пути: сравните с первым пробным экзаменом.' }, tasks: [
        { id: 'mock', title: { en: 'An IELTS speaking mock', uz: 'IELTS speaking sinovi', ru: 'Пробный экзамен IELTS Speaking' }, match: IELTS_MOCK, count: 1, link: '/speak' },
        { id: 'daily', title: { en: 'Three daily practice sets', uz: 'Uchta kunlik mashq', ru: 'Три ежедневные разминки' }, match: DAILY, count: 3, link: '/brief' },
      ] },
      { week: 9, title: { en: 'Listening, Parts 3 and 4', uz: 'Listening: 3- va 4-qismlar', ru: 'Listening: части 3 и 4' }, focus: { en: 'Discussions and lectures: follow the argument, not every word.', uz: 'Muhokama va ma’ruzalar: har bir so‘zni emas, fikrni kuzating.', ru: 'Дискуссии и лекции: следите за мыслью, а не за каждым словом.' }, tasks: [
        { id: 'story', title: { en: 'Two Tashkent Lights episodes at B1 or above', uz: 'Tashkent Lights’dan B1 va undan yuqori darajadagi ikkita qism', ru: 'Два эпизода Tashkent Lights уровня B1 и выше' }, match: TASHKENT_LIGHTS, count: 2, link: '/stories/tashkent_lights' },
        { id: 'practice', title: { en: 'A Listening test in Schood IELTS Practice', uz: 'Schood IELTS Practice’da Listening testi', ru: 'Тест Listening в Schood IELTS Practice' }, count: 1, link: IELTS_PRACTICE },
      ] },
      { week: 10, title: { en: 'Reading: matching and completion', uz: 'Reading: moslashtirish va to‘ldirish', ru: 'Reading: сопоставление и заполнение' }, focus: { en: 'Headings, features and summaries under time.', uz: 'Sarlavhalar va xususiyatlarni moslashtirish, qisqacha mazmunni to‘ldirish, vaqt cheklangan holda.', ru: 'Заголовки, сопоставление признаков и заполнение краткого содержания на время.' }, tasks: [
        { id: 'reading', title: { en: 'Three texts with questions', uz: 'Savollari bilan uchta matn', ru: 'Три текста с вопросами' }, match: READING, count: 3, link: '/reading' },
        { id: 'practice', title: { en: 'A Reading test in Schood IELTS Practice', uz: 'Schood IELTS Practice’da Reading testi', ru: 'Тест Reading в Schood IELTS Practice' }, count: 1, link: IELTS_PRACTICE },
      ] },
      { week: 11, title: { en: 'Speaking Part 3: discussion', uz: 'Speaking Part 3: muhokama', ru: 'Speaking Part 3: обсуждение' }, focus: { en: 'Opinions with reasons and examples, at length.', uz: 'Sabab va misollar bilan keng ochilgan fikrlar.', ru: 'Развёрнутые мнения с причинами и примерами.' }, tasks: [
        { id: 'p3', title: { en: 'Four speaking sessions with a report', uz: 'Hisoboti bilan to‘rtta speaking mashg‘uloti', ru: 'Четыре разговорных занятия с отчётом' }, match: SPEAKING, count: 4, link: '/speak' },
      ] },
      { week: 12, title: { en: 'Mock 3', uz: '3-sinov imtihoni', ru: 'Пробный экзамен 3' }, focus: { en: 'Your estimated band, checked again.', uz: 'Taxminiy ballingiz yana tekshiriladi.', ru: 'Ваш примерный балл, проверенный ещё раз.' }, tasks: [
        { id: 'mock', title: { en: 'An IELTS speaking mock', uz: 'IELTS speaking sinovi', ru: 'Пробный экзамен IELTS Speaking' }, match: IELTS_MOCK, count: 1, link: '/speak' },
        { id: 'ladder', title: { en: 'One essay ladder (bands 6, 7 and 8 side by side)', uz: 'Bitta insho zinapoyasi (6, 7, 8 ball yonma-yon)', ru: 'Одна «лестница» эссе (баллы 6, 7 и 8 рядом)' }, count: 1, link: '/write' },
      ] },
      { week: 13, title: { en: 'Writing under time', uz: 'Vaqt cheklangan holda yozish', ru: 'Письмо на время' }, focus: { en: 'Forty minutes, one essay, no panic.', uz: 'Qirq daqiqa, bitta insho, vahimasiz.', ru: 'Сорок минут, одно эссе, без паники.' }, tasks: [
        { id: 'task2', title: { en: 'Two Task 2 essays, each in forty minutes', uz: 'Ikkita Task 2 inshosi, har biri qirq daqiqada', ru: 'Два эссе Task 2, каждое за сорок минут' }, match: TASK_2, count: 2, link: TASK_2_LINK },
      ] },
      { week: 14, title: { en: 'Your weak spots', uz: 'Zaif joylaringiz', ru: 'Ваши слабые места' }, focus: { en: 'Go back to whatever cost you marks in the mocks.', uz: 'Sinovlarda ball yo‘qotgan joylaringizga qayting.', ru: 'Вернитесь к тому, на чём теряли баллы в пробных экзаменах.' }, tasks: [
        { id: 'mixed', title: { en: 'Six pieces of practice in any skill', uz: 'Istalgan ko‘nikma bo‘yicha oltita mashq', ru: 'Шесть любых упражнений' }, match: ANY_PRACTICE, count: 6, link: '/learn' },
      ] },
      { week: 15, title: { en: 'Full speaking mocks', uz: 'To‘liq speaking sinovlari', ru: 'Полные пробные экзамены по Speaking' }, focus: { en: 'Parts 1 to 3 in one sitting, twice.', uz: '1–3-qismlar bir o‘tirishda, ikki marta.', ru: 'Части 1–3 за один раз, дважды.' }, tasks: [
        { id: 'speaking_mock', title: { en: 'Two full speaking mocks', uz: 'Ikkita to‘liq speaking sinovi', ru: 'Два полных пробных экзамена по Speaking' }, match: IELTS_MOCK, count: 2, link: '/speak' },
      ] },
      { week: 16, title: { en: 'Final mock and then vs now', uz: 'Yakuniy sinov va «oldin va hozir»', ru: 'Финальный пробный экзамен и «тогда и сейчас»' }, focus: { en: 'The final mock, and your voice today next to day 1.', uz: 'Yakuniy sinov va bugungi ovozingiz birinchi kundagisi bilan yonma-yon.', ru: 'Финальный пробный экзамен и ваш сегодняшний голос рядом с голосом первого дня.' }, tasks: [
        { id: 'final', title: { en: 'Final speaking mock', uz: 'Yakuniy speaking sinovi', ru: 'Финальный пробный экзамен по Speaking' }, match: IELTS_MOCK, count: 1, link: '/speak' },
        { id: 'voice', title: { en: 'Record today’s speaking sample', uz: 'Bugungi nutq namunangizni yozib oling', ru: 'Запишите сегодняшний образец речи' }, match: VOICE, count: 1, link: '/then-vs-now' },
      ] },
    ],
    graduation: {
      title: { en: 'IELTS journey complete', uz: 'IELTS dasturi yakunlandi', ru: 'Программа IELTS пройдена' },
      lead: { en: 'Sixteen chapters of verified practice. Book the official exam, add its date to "What the coach remembers", then aim for the next goal.', uz: 'O‘n olti bob davomida tasdiqlangan mashqlar. Rasmiy imtihonga yoziling, uning sanasini «Murabbiy nimani eslab qoladi» bo‘limiga kiriting va keyingi maqsadga o‘ting.', ru: 'Шестнадцать глав подтверждённой практики. Запишитесь на официальный экзамен, добавьте его дату в раздел «Что помнит коуч» и переходите к следующей цели.' },
      certificate: 'speaking_b2',
    },
  },
  {
    key: 'speaking_60',
    title: { en: 'Speaking confidence: a 60-day programme', uz: 'Gapirishga ishonch: 60 kunlik dastur', ru: 'Уверенная речь: программа на 60 дней' },
    lead: {
      en: 'Nine weekly chapters: role-plays, pronunciation, conversations on your own topics, and your voice on day 1 and day 60.',
      uz: 'To‘qqiz haftalik dastur: rolli o‘yinlar, talaffuz, o‘zingiz tanlagan mavzuda suhbatlar va 1- hamda 60-kundagi ovozingiz.',
      ru: 'Девять недель: ролевые игры, произношение, разговоры на ваши темы и ваш голос в 1-й и 60-й день.',
    },
    weeks: 9, goalKey: 'speaking_confidence', level: 'A2',
    chapters: [
      { week: 1, title: { en: 'Day 1', uz: '1-kun', ru: 'День 1' }, focus: { en: 'Record your voice today. In 60 days you will play it next to the new one.', uz: 'Bugun ovozingizni yozib oling. 60 kundan keyin uni yangi yozuv bilan solishtirasiz.', ru: 'Запишите голос сегодня. Через 60 дней вы сравните его с новым.' }, tasks: [
        { id: 'voice', title: { en: 'Record your day-1 voice', uz: 'Birinchi kundagi ovozingizni yozib oling', ru: 'Запишите голос первого дня' }, match: VOICE, count: 1, link: '/then-vs-now' },
        { id: 'roleplay', title: { en: 'Your first two role-plays', uz: 'Dastlabki ikkita rolli o‘yin', ru: 'Две первые ролевые игры' }, match: ROLEPLAY, count: 2, link: '/speak' },
      ] },
      { week: 2, title: { en: 'Small talk', uz: 'Yengil suhbat', ru: 'Светская беседа' }, focus: { en: 'Greetings, weather, weekends: easy conversations that open doors.', uz: 'Salomlashish, ob-havo, dam olish kunlari: eshik ochadigan oson suhbatlar.', ru: 'Приветствия, погода, выходные: лёгкие разговоры, открывающие двери.' }, tasks: [
        { id: 'small', title: { en: 'Four conversations', uz: 'To‘rtta suhbat', ru: 'Четыре разговора' }, match: SPEAKING, count: 4, link: '/speak' },
        { id: 'story', title: { en: 'Two Tashkent Lights episodes', uz: 'Tashkent Lights’dan ikkita qism', ru: 'Два эпизода Tashkent Lights' }, match: TASHKENT_LIGHTS, count: 2, link: '/stories/tashkent_lights' },
      ] },
      { week: 3, title: { en: 'Pronunciation', uz: 'Talaffuz', ru: 'Произношение' }, focus: { en: 'Copy the rhythm of natural English, sentence by sentence.', uz: 'Tabiiy ingliz nutqining ritmini gapma-gap takrorlang.', ru: 'Повторяйте ритм естественной речи, фраза за фразой.' }, tasks: [
        { id: 'pronounce', title: { en: 'Pronunciation practice on five days', uz: 'Besh kun talaffuz mashqi', ru: 'Пять дней упражнений на произношение' }, match: PRONUNCIATION, count: 5, link: '/pronounce' },
      ] },
      { week: 4, title: { en: 'Travel and shops', uz: 'Sayohat va do‘konlar', ru: 'Путешествия и магазины' }, focus: { en: 'Hotels, taxis, returns and complaints.', uz: 'Mehmonxona, taksi, tovarni qaytarish va shikoyatlar.', ru: 'Отели, такси, возвраты и жалобы.' }, tasks: [
        { id: 'travel', title: { en: 'Four role-plays', uz: 'To‘rtta rolli o‘yin', ru: 'Четыре ролевые игры' }, match: ROLEPLAY, count: 4, link: '/speak' },
      ] },
      { week: 5, title: { en: 'Your own topic', uz: 'O‘zingiz tanlagan mavzu', ru: 'Ваша тема' }, focus: { en: 'Choose a topic you know well and keep talking about it.', uz: 'Yaxshi biladigan mavzuni tanlang va u haqda to‘xtamay gapiring.', ru: 'Выберите тему, которую хорошо знаете, и говорите о ней, не останавливаясь.' }, tasks: [
        { id: 'topic', title: { en: 'Four conversations on your topics', uz: 'O‘z mavzularingizda to‘rtta suhbat', ru: 'Четыре разговора на ваши темы' }, match: SPEAKING, count: 4, link: '/speak' },
      ] },
      { week: 6, title: { en: 'At work', uz: 'Ishda', ru: 'На работе' }, focus: { en: 'Meetings, updates and asking for help.', uz: 'Yig‘ilishlar, hisobotlar va yordam so‘rash.', ru: 'Совещания, отчёты и просьбы о помощи.' }, tasks: [
        { id: 'work', title: { en: 'Four role-plays', uz: 'To‘rtta rolli o‘yin', ru: 'Четыре ролевые игры' }, match: ROLEPLAY, count: 4, link: '/speak' },
      ] },
      { week: 7, title: { en: 'Tell a story', uz: 'Hikoya aytib bering', ru: 'Расскажите историю' }, focus: { en: 'A beginning, a problem, an ending: people remember stories.', uz: 'Boshlanish, muammo, yakun: odamlar hikoyalarni eslab qoladi.', ru: 'Начало, проблема, развязка: люди запоминают истории.' }, tasks: [
        { id: 'story_talk', title: { en: 'Three conversations where you tell a story', uz: 'Hikoya aytib beradigan uchta suhbat', ru: 'Три разговора, где вы рассказываете историю' }, match: SPEAKING, count: 3, link: '/speak' },
      ] },
      { week: 8, title: { en: 'Fewer mistakes', uz: 'Kamroq xato', ru: 'Меньше ошибок' }, focus: { en: 'Read each report and use its corrections in the next conversation.', uz: 'Har bir hisobotni o‘qing va tuzatilgan joylarni keyingi suhbatda qo‘llang.', ru: 'Читайте каждый отчёт и используйте исправления в следующем разговоре.' }, tasks: [
        { id: 'strict', title: { en: 'Five conversations or role-plays', uz: 'Beshta suhbat yoki rolli o‘yin', ru: 'Пять разговоров или ролевых игр' }, match: SPEAKING, count: 5, link: '/speak' },
      ] },
      { week: 9, title: { en: 'Day 60', uz: '60-kun', ru: 'День 60' }, focus: { en: 'Record your voice again and play it next to day 1.', uz: 'Ovozingizni yana yozib oling va birinchi kundagi yozuv bilan solishtiring.', ru: 'Запишите голос снова и сравните с первым днём.' }, tasks: [
        { id: 'final', title: { en: 'A final role-play', uz: 'Yakuniy rolli o‘yin', ru: 'Финальная ролевая игра' }, match: ROLEPLAY, count: 1, link: '/speak' },
        { id: 'voice', title: { en: 'Record your day-60 voice', uz: '60-kundagi ovozingizni yozib oling', ru: 'Запишите голос 60-го дня' }, match: VOICE, count: 1, link: '/then-vs-now' },
      ] },
    ],
    graduation: {
      title: { en: 'Sixty days of speaking', uz: 'Oltmish kunlik nutq', ru: 'Шестьдесят дней речи' },
      lead: { en: 'Play day 1 next to day 60. To show your level to others, the next step is the English Speaking B1 certificate exam.', uz: '1-kun va 60-kun yozuvlarini yonma-yon eshiting. Darajangizni boshqalarga ko‘rsatish uchun keyingi qadam — «Ingliz tili nutqi B1» sertifikat imtihoni.', ru: 'Сравните первый день с шестидесятым. Чтобы показать свой уровень другим, следующий шаг — экзамен на сертификат «Разговорный английский B1».' },
      certificate: 'speaking_b1',
    },
  },
];

export const journeyByKey = (key: string) => JOURNEYS.find((journey) => journey.key === key) ?? null;

/** Content checks run by tests: chapters numbered 1..weeks, unique task ids, counts positive. */
export function journeyProblems(): string[] {
  const problems: string[] = [];
  const keys = new Set<string>();
  for (const journey of JOURNEYS) {
    if (keys.has(journey.key)) problems.push(`${journey.key}: duplicate`);
    keys.add(journey.key);
    if (journey.chapters.length !== journey.weeks) problems.push(`${journey.key}: ${journey.chapters.length} chapters for ${journey.weeks} weeks`);
    journey.chapters.forEach((chapter, index) => {
      if (chapter.week !== index + 1) problems.push(`${journey.key}: chapter ${index + 1} is week ${chapter.week}`);
      const ids = new Set<string>();
      if (!chapter.tasks.some((task) => task.match)) problems.push(`${journey.key}/${chapter.week}: no tracked task`);
      for (const task of chapter.tasks) {
        if (ids.has(task.id)) problems.push(`${journey.key}/${chapter.week}: task ${task.id} twice`);
        ids.add(task.id);
        if (!Number.isInteger(task.count) || task.count < 1 || task.count > 20) problems.push(`${journey.key}/${chapter.week}/${task.id}: count`);
        if (!task.link.startsWith('/') && !task.link.startsWith('https://')) problems.push(`${journey.key}/${chapter.week}/${task.id}: link`);
        for (const text of [task.title, chapter.title, chapter.focus]) for (const locale of ['en', 'uz', 'ru'] as const) if (!text[locale]) problems.push(`${journey.key}/${chapter.week}: missing ${locale}`);
      }
    });
  }
  return problems;
}
