import { ANY, escapeHtml, type OutButton } from '../../../../../packages/coach-packs/src/mod.ts';
import { parseSrsState, previewIntervals, reviewCard, type Grade } from '../../../_shared/english-srs.ts';
import type { CardState } from '../store.ts';
import type { Chat } from './chat.ts';
import { newId, type Subject } from './state.ts';

// Flashcards made during lessons, kept in coach_cards. A card's id starts with its
// subject's id, so removing the subject removes its cards. The front and back sit next to
// the memory state in `srs`; the dates come from the scheduler the English apps use.
// Reviewing needs no AI and costs nothing.

export const MAX_CARDS = 300, SITTING = 20;
export interface CardText { front: string; back: string }
export interface Card extends CardText { state: CardState; subject: string }

export function cardOf(state: CardState): Card | null {
  const front = typeof state.srs.front === 'string' ? state.srs.front : '', back = typeof state.srs.back === 'string' ? state.srs.back : '';
  return front && back ? { state, front, back, subject: state.cardId.split('.')[0] } : null;
}

/** Saves the new cards of a lesson; returns how many were really added. */
export async function addCards(chat: Chat, subject: Subject, cards: CardText[]): Promise<number> {
  if (!cards.length) return 0;
  const existing = (await chat.store.cards(chat.enrollment.userId, ANY)).map(cardOf), key = (front: string) => front.toLowerCase().replace(/\s+/g, ' ').trim();
  const known = new Set(existing.filter((card) => card?.subject === subject.id).map((card) => key(card!.front)));
  // First seen again tomorrow: right after the lesson it would prove nothing.
  const dueAt = new Date(chat.ctx.now().getTime() + 16 * 3_600_000).toISOString();
  let added = 0;
  for (const card of cards) {
    if (existing.length + added >= MAX_CARDS || known.has(key(card.front))) continue;
    known.add(key(card.front));
    await chat.store.saveCard(chat.enrollment.userId, ANY, { cardId: `${subject.id}.${newId()}`, srs: { front: card.front, back: card.back }, dueAt, reps: 0, lapses: 0 });
    added += 1;
  }
  return added;
}

/** Applies a grade; null when the card is gone or was graded meanwhile (`stamp`). */
export async function gradeCard(chat: Chat, cardId: string, grade: Grade, stamp: string): Promise<CardState | null> {
  const [state] = await chat.store.cards(chat.enrollment.userId, ANY, [cardId]), card = state && cardOf(state);
  if (!card || stampOf(state) !== stamp) return null;
  const outcome = reviewCard(parseSrsState(state.srs), grade, chat.ctx.now());
  const next: CardState = { cardId, srs: { ...outcome.state, front: card.front, back: card.back }, dueAt: outcome.due.toISOString(), reps: outcome.state.reps, lapses: outcome.state.lapses };
  await chat.store.saveCard(chat.enrollment.userId, ANY, next);
  chat.update({ lastActiveDay: chat.today });
  return next;
}
/** Changes with every review, so an old button cannot grade a card twice. */
export const stampOf = (state: CardState) => Math.floor(Date.parse(state.dueAt) / 1000).toString(36);
export const daysFor = (state: CardState, now: Date) => previewIntervals(parseSrsState(state.srs), now);

const titleOf = (chat: Chat, id: string) => chat.state.subjects.find((subject) => subject.id === id)?.title ?? '';

export async function review(chat: Chat): Promise<void> {
  const now = chat.ctx.now().toISOString(), due = await chat.store.dueCards(chat.enrollment.userId, ANY, now, 1), card = due[0] && cardOf(due[0]);
  if (!card) {
    const all = await chat.store.cards(chat.enrollment.userId, ANY);
    chat.text(chat.say(all.length ? 'review_done' : 'review_none', { count: all.length }));
    return;
  }
  const left = await chat.store.countDue(chat.enrollment.userId, ANY, now), title = titleOf(chat, card.subject);
  chat.text(`<i>${title ? `${escapeHtml(title)} · ` : ''}${chat.say('review_left', { count: left })}</i>\n\n<b>${escapeHtml(card.front)}</b>`, [[chat.button('btn_show', `rs:${card.state.cardId}`)]]);
}

export async function showCard(chat: Chat, cardId: string): Promise<void> {
  const [state] = await chat.store.cards(chat.enrollment.userId, ANY, [cardId]), card = state && cardOf(state);
  if (!card || Date.parse(state.dueAt) > chat.ctx.now().getTime()) { chat.stale(); return; }
  const days = daysFor(state, chat.ctx.now()), grade = (value: Grade, key: 'btn_again' | 'btn_hard' | 'btn_good' | 'btn_easy'): OutButton => ({
    text: value === 1 ? chat.plain(key) : `${chat.plain(key)} · ${chat.plain('days', { count: Math.max(1, Math.round(days[value])) })}`, data: `rg:${cardId}:${value}:${stampOf(state)}`,
  });
  chat.clearButtons = true;
  chat.text(`<b>${escapeHtml(card.front)}</b>\n\n${escapeHtml(card.back)}\n\n<i>${chat.say('review_ask')}</i>`, [[grade(1, 'btn_again'), grade(2, 'btn_hard')], [grade(3, 'btn_good'), grade(4, 'btn_easy')]]);
}

export async function onGrade(chat: Chat, cardId: string, value: string, stamp: string): Promise<void> {
  const grade = Number(value);
  if (![1, 2, 3, 4].includes(grade) || !(await gradeCard(chat, cardId, grade as Grade, stamp))) { chat.stale(); return; }
  chat.clearButtons = true;
  await review(chat);
}
