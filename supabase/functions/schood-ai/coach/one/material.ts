import { ANY, ANY_VERSION, wordsOf } from '../../../../../packages/coach-packs/src/mod.ts';
import type { Chat } from './chat.ts';
import { activeOf, newId, type Material } from './state.ts';

// What the learner sends to learn from: pasted text, a text file, a Wikipedia page, or a
// PDF read on their own device in the Mini App. The text is one turn in a session of its
// own (its activity id is the material's id), one text per subject, so removing or
// replacing it deletes it. Saving costs nothing; only the parts that fit the question
// are shown to the model.

export const MAX_MATERIAL = 20_000;
/** Telegram cuts a long paste into several messages; the ones that follow quickly are joined. */
const JOIN_MS = 3 * 60_000;

export async function saveMaterial(chat: Chat, input: { title: string; kind: Material['kind']; url?: string | null; text: string }): Promise<{ material: Material; joined: boolean }> {
  const { store, enrollment, who, state } = chat, subject = activeOf(state), now = chat.ctx.now();
  const old = subject ? subject.material : state.material;
  const joined = !!old && old.kind === 'text' && input.kind === 'text' && old.chars < MAX_MATERIAL && now.getTime() - Date.parse(old.at) < JOIN_MS;
  const before = joined ? await materialText(chat, old) : '';
  const text = [before, input.text.replace(/\r/g, '').trim()].filter(Boolean).join('\n').slice(0, MAX_MATERIAL);
  const title = (joined ? old.title : input.title.trim().replace(/\s+/g, ' ')).slice(0, 120), id = newId();
  const session = await store.createSession({ enrollmentId: enrollment.id, ...who, packVersion: ANY_VERSION, kind: 'lesson', activityId: id, mode: null, rubric: null, source: chat.request ? 'telegram' : 'web' });
  await store.addTurn({ sessionId: session.id, ...who, role: 'learner', kind: 'material', promptRef: null, content: text, inputMode: 'text', clip: null, metrics: {}, timing: {}, keep: false });
  await store.updateSession(session.id, { status: 'finished', finishedAt: now.toISOString() });
  const material: Material = { id, sessionId: session.id, title, kind: input.kind, url: input.url ?? null, chars: text.length, at: now.toISOString() };
  if (subject) subject.material = material; else state.material = material;
  chat.touch();
  if (old) await dropMaterial(chat, old);
  return { material, joined };
}
export const dropMaterial = (chat: Chat, material: Material) => chat.store.eraseActivity(chat.enrollment.userId, ANY, material.id);

export async function materialText(chat: Chat, material: Material): Promise<string> {
  return (await chat.store.turns(material.sessionId)).find((turn) => turn.kind === 'material')?.content ?? '';
}

const PART = 700;
/** Paragraphs joined or cut to about 700 characters. */
export function partsOf(text: string): string[] {
  const out: string[] = [];
  for (const paragraph of text.split(/\n+/).map((line) => line.trim()).filter(Boolean)) {
    for (let at = 0; at < paragraph.length; at += PART) {
      const piece = paragraph.slice(at, at + PART), last = out.at(-1);
      if (last !== undefined && last.length + piece.length < PART) out[out.length - 1] = `${last}\n${piece}`; else out.push(piece);
    }
  }
  return out;
}
const stems = (text: string) => new Set(wordsOf(text).filter((word) => word.length > 3).map((word) => word.slice(0, 5)));

/** The parts closest to what is being asked, in their own order; the beginning when nothing matches. */
export function fitting(text: string, about: string, max = 4_200): string {
  const parts = partsOf(text), wanted = stems(about);
  const scored = parts.map((part, index) => ({ part, index, score: [...stems(part)].filter((stem) => wanted.has(stem)).length }));
  const best = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  let size = 0;
  return best.filter((entry) => { if (size + entry.part.length > max) return false; size += entry.part.length; return true; })
    .sort((a, b) => a.index - b.index).map((entry) => entry.part).join('\n[…]\n');
}
/** The first words of every part, so a plan can cover the whole text. */
export const outline = (text: string): string[] => partsOf(text).map((part) => part.slice(0, 80));
