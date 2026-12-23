import { api } from '../../core/index.ts';

// The app's calls (schood-ai/coach/one…). Reading, cards and settings use no AI and cost nothing.

export interface Topic {
  id: string; title: string; why: string; level: string; steps: { title: string; done: string | null }[]; step: number; finished: boolean;
  notes: string[]; points: { step: number; text: string }[]; checks: { asked: number; right: number }; last_at: string;
  material: { title: string; url: string | null } | null; cards: { total: number; due: number };
}
export interface Overview {
  bot: string | null; locale: 'uz' | 'ru' | 'en'; reminder: string | null; time_zone: string; access: 'open' | 'private' | 'no_plan' | 'day_done'; allowance: { used: number; per_day: number } | null;
  cards: { total: number; due: number }; active: string | null; max_subjects: number; max_chars: number; subjects: Topic[];
}
export type Grade = 1 | 2 | 3 | 4;
export interface ReviewCard { id: string; stamp: string; subject: string | null; front: string; back: string; days: Record<Grade, number> }

export const oneApi = {
  overview: () => api<Overview>('coach/one'),
  removeTopic: (subject: string) => api<{ removed: boolean }>('coach/one', { method: 'DELETE', body: { subject } }),
  removeAll: () => api<{ removed: boolean }>('coach/one', { method: 'DELETE', body: { everything: true } }),
  cards: () => api<{ left: number; cards: ReviewCard[] }>('coach/one-review'),
  grade: (card: ReviewCard, grade: Grade) => api<{ saved: boolean }>('coach/one-review', { body: { card: card.id, stamp: card.stamp, grade } }),
  removeCard: (card: ReviewCard) => api<{ removed: boolean }>('coach/one-review', { method: 'DELETE', body: { card: card.id } }),
  addText: (body: { subject: string | null; title: string; text: string }) => api<{ saved: boolean }>('coach/one-material', { body }),
  settings: (body: { locale?: string; reminder?: string | null; time_zone?: string }) => api<{ locale: string; reminder: string | null }>('coach/one-settings', { method: 'PATCH', body }),
};
