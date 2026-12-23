import type { Locale } from '../../../../packages/coach-packs/src/mod.ts';

// The six subject coaches that were retired in December 2026. Their certificates stay
// valid, so the public check (coach/verify), the certificates page and the Skill Passport
// still need the names that were on them. Nothing here can be started or bought.

type Text = Record<Locale, string>;
const c = (en: string, uz: string, ru: string): Text => ({ en, uz, ru });
/** How an overall result reads: "6.5", "72%", or a named half-step scale. */
type Scale = 'band' | 'percent' | readonly string[];
const CEFR = ['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C1+', 'C2'] as const;
const LEVELS = ['L1', 'L1+', 'L2', 'L2+', 'L3', 'L3+', 'L4', 'L4+', 'L5'] as const;

interface OldCoach { name: Text; accent: string; milestones: Record<string, Text>; rubrics: Record<string, { name: Text; scale: Scale }> }

const skill = (id: string, en: string, uz: string, ru: string, levels: readonly string[]): Record<string, Text> =>
  Object.fromEntries(levels.map((level) => [`${id}-${level.toLowerCase().replace('+', 'plus')}`, c(`${en} ${level}`, `${uz} ${level}`, `${ru} ${level}`)]));
const band = (id: string, en: string, values: readonly string[]): Record<string, Text> =>
  Object.fromEntries(values.map((value) => [`${id}-${value.replace('.0', '').replace('.', '-')}`, c(`${en} Band ${value}`, `${en} ${value} ball`, `${en}: балл ${value}`)]));

export const OLD_COACHES: Readonly<Record<string, OldCoach>> = {
  ielts: {
    name: c('IELTS Coach', 'IELTS murabbiyi', 'IELTS-коуч'), accent: '#1d4ed8',
    milestones: { ...band('speaking', 'Speaking', ['5.5', '6.0', '6.5', '7.0', '7.5']), ...band('writing', 'Writing', ['6.0', '6.5', '7.0']) },
    rubrics: {
      'ielts.speaking': { name: c('IELTS Speaking (Parts 1–3)', 'IELTS Speaking (1–3-qismlar)', 'IELTS Speaking (части 1–3)'), scale: 'band' },
      'ielts.writing_task1': { name: c('IELTS Writing Task 1', 'IELTS Writing Task 1', 'IELTS Writing Task 1'), scale: 'band' },
      'ielts.writing_task2': { name: c('IELTS Writing Task 2', 'IELTS Writing Task 2', 'IELTS Writing Task 2'), scale: 'band' },
    },
  },
  speaking: {
    name: c('English Speaking Partner', 'Ingliz tili suhbatdoshi', 'Разговорный партнёр по английскому'), accent: '#0f766e',
    milestones: skill('level', 'Speaking', 'Og‘zaki nutq', 'Разговорная речь', ['A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1']),
    rubrics: { 'speaking.conversation': { name: c('Conversation', 'Suhbat', 'Разговор'), scale: CEFR } },
  },
  maths: {
    name: c('Admission Maths Coach', 'Matematika: OTMga kirish murabbiyi', 'Математика: коуч для поступления'), accent: '#2563eb',
    milestones: {
      ...Object.fromEntries([50, 65, 80, 90].map((value) => [`mock-${value}`, c(`Admission maths ${value}%`, `Matematika: ${value}% daraja`, `Математика: уровень ${value}%`)])),
      'solutions-75': c('Full solutions', 'To‘liq yechim ustasi', 'Мастер полного решения'),
    },
    rubrics: {
      'admission.mock': { name: c('Mini-mock result', 'Mini-sinov natijasi', 'Результат мини-пробника'), scale: 'percent' },
      'maths.solution': { name: c('Written solution', 'Yozma yechim', 'Письменное решение'), scale: 'percent' },
    },
  },
  sales: {
    name: c('Sales Coach', 'Savdo murabbiyi', 'Коуч по продажам'), accent: '#c2410c',
    milestones: skill('sales', 'Sales', 'Savdo', 'Продажи', ['L2', 'L3', 'L3+', 'L4', 'L4+', 'L5']),
    rubrics: {
      'sales.call': { name: c('Sales conversation', 'Savdo suhbati', 'Продающий разговор'), scale: LEVELS },
      'sales.message': { name: c('Selling message', 'Sotuvchi xabar', 'Продающее сообщение'), scale: LEVELS },
    },
  },
  career: {
    name: c('Career and Interview Coach', 'Karyera va suhbat murabbiyi', 'Коуч по карьере и собеседованиям'), accent: '#1d4ed8',
    milestones: {
      ...skill('interview', 'Interview skills', 'Suhbat ko‘nikmalari', 'Навыки собеседования', ['L3', 'L3+', 'L4', 'L4+', 'L5']),
      ...skill('cv', 'CV writing', 'Rezyume yozish', 'Составление резюме', ['L4']),
      ...skill('letter', 'Cover letters', 'Motivatsion xatlar', 'Сопроводительные письма', ['L4']),
    },
    rubrics: {
      'career.interview': { name: c('Interview answers', 'Suhbatdagi javoblar', 'Ответы на собеседовании'), scale: LEVELS },
      'career.cv': { name: c('CV and profile', 'Rezyume va profil', 'Резюме и профиль'), scale: LEVELS },
      'career.letter': { name: c('Letters and emails', 'Xatlar va elektron maktublar', 'Письма'), scale: LEVELS },
    },
  },
  speech: {
    name: c('Public Speaking Coach', 'Notiqlik murabbiyi', 'Коуч публичных выступлений'), accent: '#7c3aed',
    milestones: skill('speaker', 'Speaker', 'Notiq', 'Спикер', ['L2', 'L3', 'L3+', 'L4', 'L4+', 'L5']),
    rubrics: {
      'speech.talk': { name: c('Talk', 'Nutq', 'Выступление'), scale: LEVELS },
      'speech.qa': { name: c('Questions and answers', 'Savol-javob', 'Ответы на вопросы'), scale: LEVELS },
    },
  },
};

/** An overall result as the certificate showed it. */
export function resultLabel(scale: Scale, value: number): string {
  if (scale === 'band') return value.toFixed(1);
  if (scale === 'percent') return `${Math.round(value)}%`;
  return scale[Math.min(scale.length - 1, Math.max(0, Math.round((value - 1) * 2)))];
}
