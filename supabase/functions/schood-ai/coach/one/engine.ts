import { ANY, ANY_LANGUAGE_NAMES, ANY_LOCALES, escapeHtml, type InEvent, type Locale, type OutButton, type UpdateRequest, type UpdateResponse } from '../../../../../packages/coach-packs/src/mod.ts';
import type { RequestContext } from '../../types.ts';
import type { CoachRuntime } from '../runtime.ts';
import { Chat } from './chat.ts';
import { placeText, planLines, planText, toHtml } from './format.ts';
import { clip } from './lesson.ts';
import { acceptProposal, byRecent, MAX_SUBJECTS, type Subject } from './state.ts';
import { teach } from './teach.ts';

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
    case 'command': return onCommand(chat, event.command);
    case 'callback': return onButton(chat, event.data);
    case 'text': return teach(chat, event.text);
    case 'voice': case 'photo': chat.text(chat.say('type_it')); return;
    default: return;
  }
}

async function onCommand(chat: Chat, command: string): Promise<void> {
  switch (command) {
    case 'start': return start(chat);
    case 'new': return startNew(chat);
    case 'subjects': return subjects(chat);
    case 'plan': return plan(chat);
    case 'stop': return stop(chat);
    case 'language': chat.text(chat.say('language'), [languages()]); return;
    case 'forget': chat.text(chat.say('forget_confirm'), [[chat.button('btn_delete_yes', 'f:yes'), chat.button('btn_delete_no', 'f:no')]]); return;
    default: chat.text(chat.say('help'));
  }
}

const languages = (): OutButton[] => ANY_LOCALES.map((locale) => ({ text: ANY_LANGUAGE_NAMES[locale], data: `l:${locale}` }));

async function start(chat: Chat): Promise<void> {
  const latest = chat.subject ?? byRecent(chat.state)[0];
  if (latest) { await resume(chat, latest); return; }
  chat.text(chat.say('start'), [languages()]);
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

function startNew(chat: Chat): void {
  if (chat.full) { tooMany(chat); return; }
  chat.state.active = null;
  chat.state.intro = null;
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
  chat.text(chat.say('stopped'));
}

/** Everything saved about the learner in this coach: transcripts, subjects, plans, notes. */
export async function forget(chat: Chat): Promise<void> {
  const sessions = await chat.store.erase(chat.enrollment.userId, ANY);
  // Only today's count of free messages stays, so deleting does not reset the limit.
  chat.state = { v: 1, active: null, subjects: [], intro: null, replies: null, chosen: chat.state.chosen, day: chat.state.day };
  chat.touch();
  await chat.ctx.audit('coach.history_erased', { pack: ANY, sessions });
}

export async function removeSubject(chat: Chat, id: string): Promise<boolean> {
  if (!chat.state.subjects.some((subject) => subject.id === id)) return false;
  await chat.store.eraseActivity(chat.enrollment.userId, ANY, id);
  chat.state.subjects = chat.state.subjects.filter((subject) => subject.id !== id);
  if (chat.state.active === id) chat.state.active = null;
  chat.touch();
  return true;
}

async function onButton(chat: Chat, data: string): Promise<void> {
  const [kind, a = '', b = ''] = data.split(':');
  const named = chat.state.subjects.find((subject) => subject.id === a);
  switch (kind) {
    case 'c':
      if (!chat.subject) { chat.stale(); return; }
      return teach(chat, chat.plain('say_continue'), { button: true });
    case 'q': {
      const said = chat.state.replies?.id === Number(a) ? chat.state.replies.texts[Number(b)] : undefined;
      if (!said) { chat.stale(); return; }
      return teach(chat, said, { button: true });
    }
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
