import { ANY, ANY_LANGUAGE_NAMES, ANY_LOCALES, ANY_WELCOME_PICTURE, escapeHtml, type InEvent, type Locale, type OutButton, type UpdateRequest, type UpdateResponse } from '../../../../../packages/coach-packs/src/mod.ts';
import type { RequestContext } from '../../types.ts';
import type { CoachRuntime } from '../runtime.ts';
import { Chat } from './chat.ts';
import { placeText, planLines, planText, toHtml } from './format.ts';
import { onGrade, review, showCard } from './cards.ts';
import { clip } from './lesson.ts';
import { dropMaterial, saveMaterial } from './material.ts';
import { isActivity, practiceMenu } from './practice.ts';
import { quizAnswered } from './quiz.ts';
import { onReminder, reminderMenu, setReminder } from './reminders.ts';
import { acceptProposal, byRecent, MAX_SUBJECTS, type Subject } from './state.ts';
import { mayLearn, teach } from './teach.ts';
import { readPage, wikiAddress } from './wiki.ts';

// The one coach's conversation: one Telegram event in, messages out. Commands and buttons
// are answered here without AI and work for everyone who linked an account; only a lesson
// message (teach.ts) needs access, consent and credits.

export async function handleOne(ctx: RequestContext, rt: CoachRuntime, request: UpdateRequest): Promise<UpdateResponse> {
  if (!(await rt.store.claimUpdate(ANY, request.updateId, ctx.user.id))) return { messages: [], duplicate: true };
  const chat = await Chat.open(ctx, rt, request.locale, request);
  await dispatch(chat, request.event);
  try {
    await chat.save();
  } catch (cause) {
    // The answer is written and paid for: the learner gets it even when saving failed.
    if (!chat.messages.length) throw cause;
    console.error(JSON.stringify({ event: 'schood_one_coach_save_failed', request_id: ctx.requestId, error: String(cause).slice(0, 200) }));
  }
  return chat.response();
}

async function dispatch(chat: Chat, event: InEvent): Promise<void> {
  switch (event.type) {
    case 'command': return onCommand(chat, event.command, event.args);
    case 'callback': return onButton(chat, event.data);
    case 'text': return onText(chat, event.text.trim());
    case 'photo': return teach(chat, { image: { data: event.image, mime: event.mime, caption: event.caption } });
    case 'voice': return teach(chat, { voice: { recording: { audio: Uint8Array.from(atob(event.audio), (char) => char.charCodeAt(0)), mime: event.mime }, seconds: event.duration } });
    case 'file': return onFile(chat, event);
    case 'poll_answer': return quizAnswered(chat, event.pollId, event.options);
    default: return;
  }
}

/** A longer text is something to learn from, unless the coach is waiting for the learner's own words. */
const LONG_TEXT = 1_500;
const LINK = /https?:\/\/[^\s<>"]+/g;

async function onText(chat: Chat, text: string): Promise<void> {
  const links = text.match(LINK) ?? [], rest = text.replace(LINK, '').trim(), page = links.find((link) => wikiAddress(link));
  if (links.length && rest.length < 15) {
    if (!(await mayLearn(chat))) return;
    const article = page ? await readPage(chat.rt.fetch, page) : null;
    if (!article) { chat.text(chat.say('link_unread')); return; }
    await offerMaterial(chat, { title: article.title, kind: 'page', url: article.url, text: article.text });
    return;
  }
  if (text.length >= LONG_TEXT && !chat.subject?.awaiting && !chat.subject?.activity) {
    if (await mayLearn(chat)) await offerMaterial(chat, { title: text.split('\n')[0].slice(0, 60), kind: 'text', text });
    return;
  }
  return teach(chat, { text, linksNotOpened: links.length > 0 });
}

async function onFile(chat: Chat, file: Extract<InEvent, { type: 'file' }>): Promise<void> {
  if (!file.text) { chat.text(chat.say('file_unread'), [[{ text: chat.plain('btn_pdf'), app: `/coach/${ANY}/add` }]]); return; }
  if (await mayLearn(chat)) await offerMaterial(chat, { title: file.name.replace(/\.\w+$/, '') || file.text.slice(0, 60), kind: 'file', text: file.text });
}

/** Keeps the text and asks what to do with it. No AI yet, so nothing is charged. */
async function offerMaterial(chat: Chat, input: Parameters<typeof saveMaterial>[1]): Promise<void> {
  if (!chat.subject && chat.full) { tooMany(chat); return; }
  const { material, joined } = await saveMaterial(chat, input);
  askMaterial(chat, material.title, joined);
}
function askMaterial(chat: Chat, title: string, joined: boolean): void {
  chat.text(chat.say(joined ? 'material_joined' : 'material_saved', { title }), [
    [chat.button('btn_explain', 'm:explain'), chat.button('btn_quiz', 'm:quiz')], [chat.button('btn_cards', 'm:cards'), chat.button('btn_check', 'm:check')],
  ]);
}

/** What a button asks for: the learner's words in the chat, and the request the model gets. */
const WISHES = {
  explain: ['say_explain_text', 'explain the material, starting with its main idea'],
  quiz: ['say_quiz', 'a quiz now (use the quiz field)'],
  cards: ['say_cards', 'flashcards now (use the cards field) from what was explained or from the material'],
  check: ['say_check', 'check the material as the learner\'s own text: use the feedback field with exact quotes, and say in reply what to work on first'],
} as const;

async function onCommand(chat: Chat, command: string, args: string): Promise<void> {
  switch (command) {
    case 'start': return start(chat, args);
    case 'new': return startNew(chat);
    case 'subjects': return subjects(chat);
    case 'plan': return plan(chat);
    case 'practice': return practiceMenu(chat);
    case 'review': return review(chat);
    case 'reminder': return reminderMenu(chat);
    case 'stop': return stop(chat);
    case 'language': chat.text(chat.say('language'), [languages()]); return;
    case 'forget': chat.text(chat.say('forget_confirm'), [[chat.button('btn_delete_yes', 'f:yes'), chat.button('btn_delete_no', 'f:no')]]); return;
    default: chat.text(chat.say('help'));
  }
}

const languages = (): OutButton[] => ANY_LOCALES.map((locale) => ({ text: ANY_LANGUAGE_NAMES[locale], data: `l:${locale}` }));

/** `args` come from the Mini App's links: `u_<id>` a topic to go on with, `m` the text that was just added. */
async function start(chat: Chat, args: string): Promise<void> {
  const held = chat.subject ? chat.subject.material : chat.state.material, named = chat.state.subjects.find((subject) => args === `u_${subject.id}`);
  if (args === 'm' && held) { askMaterial(chat, held.title, false); return; }
  if (named) { await resume(chat, named); return; }
  if (chat.state.waiting) { if (await mayLearn(chat)) await ready(chat); return; }
  const latest = chat.subject ?? byRecent(chat.state)[0];
  if (latest) { await resume(chat, latest); return; }
  chat.messages.push({ kind: 'text', html: chat.say('start'), buttons: [languages()], photo: ANY_WELCOME_PICTURE });
}

/** The age step on the site is done: start what the learner asked for, go on, or ask what to learn. */
async function ready(chat: Chat): Promise<void> {
  const latest = chat.subject ?? byRecent(chat.state)[0];
  if (chat.state.waiting) chat.text(chat.say('ready_topic', { topic: clip(chat.state.waiting, 120) }), [[chat.button('btn_begin', 'go')]]);
  else if (latest) await resume(chat, latest);
  else chat.text(chat.say('ready'));
}

/** Asked by the worker right after the learner agreed on the site (coach/ready). No AI. */
export async function readyNow(ctx: RequestContext, rt: CoachRuntime): Promise<UpdateResponse> {
  const chat = await Chat.open(ctx, rt, ctx.locale, null);
  if (await mayLearn(chat)) await ready(chat);
  await chat.save();
  return chat.response();
}

/** Where the learner stopped: the step, what the coach remembers and its last message. No AI. */
export async function resume(chat: Chat, subject: Subject): Promise<void> {
  chat.state.active = subject.id;
  chat.state.intro = null;
  chat.touch();
  const parts = [placeText(chat.locale, subject)];
  if (subject.notes.length) parts.push(`${chat.say('resume_notes')}\n${subject.notes.slice(-2).map((note) => `• ${escapeHtml(note)}`).join('\n')}`);
  const turns = subject.sessionId ? await chat.store.turns(subject.sessionId) : [];
  const last = turns.filter((turn) => turn.role === 'coach' && turn.content).at(-1);
  if (last) parts.push(`${chat.say('resume_last')}\n<blockquote>${toHtml(clip(last.content, 900))}</blockquote>`);
  parts.push(chat.say('resume_next'));
  chat.text(parts.join('\n\n'), [[chat.button('btn_continue', 'c')], [chat.button('btn_subjects', 's'), chat.button('btn_new', 'n')]]);
}

async function startNew(chat: Chat): Promise<void> {
  if (chat.full) { tooMany(chat); return; }
  chat.state.active = null;
  chat.state.intro = null;
  if (chat.state.material) { await dropMaterial(chat, chat.state.material); chat.state.material = null; }
  chat.touch();
  chat.text([chat.say('new'), ...(chat.state.subjects.length ? [chat.say('new_kept')] : [])].join('\n\n'));
}

export function tooMany(chat: Chat): void {
  chat.text(chat.say('subjects_full', { max: MAX_SUBJECTS }), byRecent(chat.state).map((subject) => [{ text: `✕ ${subject.title}`, data: `d:${subject.id}` }]));
}

function subjects(chat: Chat): void {
  const all = byRecent(chat.state);
  if (!all.length) { chat.text(chat.say('subjects_none')); return; }
  const lines = all.map((subject) => `• <b>${escapeHtml(subject.title)}</b>${subject.steps.length ? ` (${Math.min(subject.step, subject.steps.length)}/${subject.steps.length})` : ''}`);
  chat.text(`${chat.say('subjects')}\n\n${lines.join('\n')}`, [
    ...all.map((subject) => [{ text: subject.title, data: `u:${subject.id}` }, { text: `✕ ${chat.plain('btn_remove')}`, data: `d:${subject.id}` }]),
    [chat.button('btn_new', 'n')],
  ]);
}

function plan(chat: Chat): void {
  const subject = chat.subject ?? byRecent(chat.state)[0];
  if (!subject) { chat.text(chat.say('plan_none')); return; }
  chat.text(planText(chat.locale, subject), [[chat.button('btn_continue', `u:${subject.id}`)]]);
}

async function stop(chat: Chat): Promise<void> {
  const subject = chat.subject;
  if (!subject) { chat.state.intro = null; chat.touch(); chat.text(chat.say('stopped_none')); return; }
  if (subject.sessionId && !subject.rested) {
    const session = await chat.store.session(subject.sessionId);
    if (session?.status === 'active') await chat.store.updateSession(session.id, { status: 'finished', finishedAt: chat.ctx.now().toISOString() });
  }
  subject.rested = true;
  chat.touch();
  chat.text(chat.say('stopped'), chat.enrollment.settings.reminder ? undefined : [[chat.button('btn_reminder', 't')]]);
}

/** Everything saved about the learner in this coach: transcripts, subjects, plans, notes, cards, the reminder. */
export async function forget(chat: Chat): Promise<void> {
  const sessions = await chat.store.erase(chat.enrollment.userId, ANY);
  await setReminder(chat, null);
  // Only today's count of free messages stays, so deleting does not reset the limit.
  chat.state = { v: 1, active: null, subjects: [], intro: null, waiting: null, material: null, replies: null, chosen: chat.state.chosen, day: chat.state.day };
  chat.touch();
  await chat.ctx.audit('coach.history_erased', { pack: ANY, sessions });
}

export async function removeSubject(chat: Chat, id: string): Promise<boolean> {
  const subject = chat.state.subjects.find((entry) => entry.id === id);
  if (!subject) return false;
  if (subject.material) await dropMaterial(chat, subject.material);
  await chat.store.eraseActivity(chat.enrollment.userId, ANY, id);
  chat.state.subjects = chat.state.subjects.filter((entry) => entry.id !== id);
  if (chat.state.active === id) chat.state.active = null;
  chat.touch();
  return true;
}

async function onButton(chat: Chat, data: string): Promise<void> {
  const [kind, a = '', b = '', stamp = ''] = data.split(':');
  const named = chat.state.subjects.find((subject) => subject.id === a);
  switch (kind) {
    case 'go': {
      const said = chat.state.waiting;
      if (!said) { chat.stale(); return; }
      return teach(chat, { text: said, button: true });
    }
    case 'c':
      if (!chat.subject) { chat.stale(); return; }
      return teach(chat, { text: chat.plain('say_continue'), button: true });
    case 'h': case 'x':
      if (!chat.subject) { chat.stale(); return; }
      return teach(chat, { text: chat.plain(kind === 'h' ? 'say_hint' : 'say_explain'), button: true });
    case 'w': case 'm': {
      const wish = Object.hasOwn(WISHES, a) ? WISHES[a as keyof typeof WISHES] : null;
      if (!wish || (kind === 'w' ? !chat.subject : !(chat.subject ? chat.subject.material : chat.state.material))) { chat.stale(); return; }
      return teach(chat, { text: chat.plain(wish[0]), wish: wish[1], button: true });
    }
    case 'a': {
      const subject = chat.subject;
      if (!subject || (a === 'end' ? !subject.activity : !isActivity(a))) { chat.stale(); return; }
      return teach(chat, a === 'end' ? { text: chat.plain('say_finish'), wish: 'end the practice now and give feedback', button: true } : { text: chat.plain(`say_${a}` as 'say_role_play'), wish: `start this activity: ${a}`, button: true });
    }
    case 'rs': return showCard(chat, a);
    case 'rg': return onGrade(chat, a, b, stamp);
    case 'r': return review(chat);
    case 'q': {
      const said = chat.state.replies?.id === Number(a) ? chat.state.replies.texts[Number(b)] : undefined;
      if (!said) { chat.stale(); return; }
      return teach(chat, { text: said, button: true });
    }
    case 't': return a ? onReminder(chat, a) : reminderMenu(chat);
    case 'n': return startNew(chat);
    case 's': return subjects(chat);
    case 'u': if (!named) { chat.stale(); return; } return resume(chat, named);
    case 'd':
      if (!named) { chat.stale(); return; }
      chat.text(chat.say('remove_confirm', { title: named.title }), [[chat.button('btn_delete_yes', `dy:${named.id}`), chat.button('btn_delete_no', 'f:no')]]);
      return;
    case 'dy':
      if (!(await removeSubject(chat, a))) { chat.stale(); return; }
      chat.clearButtons = true;
      chat.text(chat.say('removed'), [[chat.button('btn_new', 'n'), ...(chat.state.subjects.length ? [chat.button('btn_subjects', 's')] : [])]]);
      return;
    case 'f':
      chat.clearButtons = true;
      if (a !== 'yes') { chat.text(chat.say('not_deleted')); return; }
      await forget(chat);
      chat.text(chat.say('forgotten'));
      return;
    case 'l':
      if (!(ANY_LOCALES as readonly string[]).includes(a)) { chat.stale(); return; }
      chat.setLocale(a as Locale);
      chat.state.chosen = true;
      chat.touch();
      chat.text([chat.say('language_set'), ...(chat.state.subjects.length ? [] : [chat.say('new')])].join('\n\n'));
      return;
    case 'p': {
      const subject = chat.subject;
      if (!subject?.proposal) { chat.stale(); return; }
      chat.clearButtons = true;
      if (a === 'yes') acceptProposal(subject); else subject.proposal = null;
      chat.touch();
      chat.text(a === 'yes' ? `${chat.say('plan_changed')}\n${planLines(subject)}` : chat.say('plan_kept'), [[chat.button('btn_continue', 'c')]]);
      return;
    }
    default: chat.stale();
  }
}
