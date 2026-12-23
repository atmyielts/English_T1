import type { L } from './text.ts';

// E2 Lifetime path: school to work on Schood. After every outcome the next goal is
// ready: speaking → IELTS → university essays → visa interview → job interviews. A goal closes on a journey graduation, on a verified
// outcome event that matches it, or on the person's own word (never counted as
// verified in the Passport).

export interface PathGoal {
  key: string;
  title: L;
  lead: L;
  /** Where the work happens: learner tools, a journey. */
  features: string[];
  journey: string | null;
  /** Main place to start (in-app path). */
  start: string;
  /** Verified outcomes that close the goal: an event with one of these features and a skill prefix. */
  closesOn: { features: string[]; skill?: string; kinds: ('outcome_recorded' | 'mock_finished')[] }[];
  next: string[];
  stage: 'school' | 'study' | 'abroad' | 'work';
}

export const PATH: PathGoal[] = [
  {
    key: 'speaking_confidence', stage: 'study',
    title: { en: 'Speaking confidence', uz: 'Gapirishga ishonch', ru: 'Уверенная речь' },
    lead: { en: 'Sixty days of role-plays and talks before the exam work begins.', uz: 'Imtihonga tayyorgarlikdan oldin oltmish kunlik rolli o‘yinlar va nutq mashqlari.', ru: 'Шестьдесят дней ролевых игр и выступлений перед подготовкой к экзамену.' },
    features: ['L4'], journey: 'speaking_60', start: '/journeys/speaking_60',
    closesOn: [], next: ['ielts'],
  },
  {
    key: 'ielts', stage: 'study',
    title: { en: 'IELTS', uz: 'IELTS', ru: 'IELTS' },
    lead: { en: 'The sixteen-week programme, speaking mocks included.', uz: 'O‘n olti haftalik dastur, speaking sinovlari bilan.', ru: '16-недельная программа, включая пробные экзамены по Speaking.' },
    features: ['L3', 'L4', 'L10'], journey: 'ielts_55_70', start: '/journeys/ielts_55_70',
    closesOn: [{ features: ['L4', 'E10'], skill: 'ielts', kinds: ['outcome_recorded'] }], next: ['uni_essays'],
  },
  {
    key: 'uni_essays', stage: 'study',
    title: { en: 'University application essays', uz: 'Universitetga ariza insholari', ru: 'Эссе для поступления' },
    lead: { en: 'Personal statements and motivation letters: structure, feedback and line edits. You write it; the coach never writes it for you.', uz: 'Shaxsiy bayonot va motivatsion xatlar: tuzilma, fikr-mulohaza va tahrir. Siz yozasiz; murabbiy uni siz uchun yozmaydi.', ru: 'Личные заявления и мотивационные письма: структура, обратная связь и правка. Пишете вы; коуч не пишет за вас.' },
    features: ['L8'], journey: null, start: '/write',
    closesOn: [{ features: ['L8'], kinds: ['outcome_recorded'] }], next: ['visa_interview'],
  },
  {
    key: 'visa_interview', stage: 'abroad',
    title: { en: 'Student visa interview', uz: 'Talabalik vizasi bo‘yicha suhbat', ru: 'Собеседование на студенческую визу' },
    lead: { en: 'Voice mock interviews with a scored report. Visa rules come only from a dated dataset: check the official site.', uz: 'Ovozli sinov suhbatlari va baholangan hisobot. Viza qoidalari faqat sanasi ko‘rsatilgan ma’lumotlardan olinadi: rasmiy saytni tekshiring.', ru: 'Голосовые пробные собеседования с отчётом и оценкой. Визовые правила берутся только из данных с указанной датой: проверяйте официальный сайт.' },
    features: ['L12'], journey: null, start: '/interview',
    closesOn: [{ features: ['L12'], skill: 'interview.visa', kinds: ['outcome_recorded'] }], next: ['career'],
  },
  {
    key: 'career', stage: 'work',
    title: { en: 'Job interviews', uz: 'Ish suhbatlari', ru: 'Собеседования на работу' },
    lead: { en: 'Practice interviews by voice or in writing, with a scored report.', uz: 'Ovozli yoki yozma sinov suhbatlari va baholangan hisobot.', ru: 'Пробные собеседования голосом или текстом, с отчётом и оценкой.' },
    features: ['L12'], journey: null, start: '/interview',
    closesOn: [{ features: ['L12'], skill: 'interview.job', kinds: ['outcome_recorded'] }], next: [],
  },
];
export const goalByKey = (key: string) => PATH.find((goal) => goal.key === key) ?? null;

export function pathProblems(journeyKeys: string[]): string[] {
  const keys = new Set(PATH.map((goal) => goal.key)), problems: string[] = [];
  if (keys.size !== PATH.length) problems.push('duplicate goal');
  for (const goal of PATH) {
    for (const next of goal.next) if (!keys.has(next)) problems.push(`${goal.key}: next ${next} unknown`);
    if (goal.journey && !journeyKeys.includes(goal.journey)) problems.push(`${goal.key}: journey ${goal.journey} unknown`);
    if (!goal.journey && !goal.closesOn.length) problems.push(`${goal.key}: cannot close`);
  }
  return problems;
}
