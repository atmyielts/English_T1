// One timeline per applicant instead of messages copied into chats. Kleon writes each
// message. Where email sending is switched on it goes out by itself; otherwise it waits in
// the outbox, ready for a person to send with one tap (Telegram, SMS or email).
// An applicant has no Schood account, so the shared Telegram bot cannot write to them: that
// needs Kleon's own bot, which is not set up yet.
import { readSettings } from '../connect/shared.ts';
import { check, CompanyError, type Ctx, type OrgRow, type Route } from '../types.ts';
import { obj, oneOf, text } from '../util.ts';
import { type Candidate, CANDIDATE_COLUMNS, candidateLink, candidateOf, fetchAll, forIds, own, record, refuseErased, settingsOf, sight, type Vacancy } from './common.ts';
import { LOCALES, type Locale } from './model.ts';
import { fill, MESSAGE_KINDS, type MessageKind, TEXTS } from './texts.ts';

export interface Message {
  id: string; org_id: string; candidate_id: string; kind: string; channel: 'telegram' | 'sms' | 'email'; subject: string | null; body: string;
  status: 'scheduled' | 'manual' | 'sending' | 'sent' | 'failed' | 'cancelled'; send_at: string | null; sent_at: string | null; ref: string | null; created_at: string; read_at: string | null;
}
export const MESSAGE_COLUMNS = 'id,org_id,candidate_id,kind,channel,subject,body,status,send_at,sent_at,ref,created_at,read_at';

type Work = Pick<Ctx, 'db' | 'env' | 'now'>;
/** Where a message can leave by itself. */
async function automatic(ctx: Work, orgId: string, candidate: Pick<Candidate, 'email' | 'channel'>): Promise<boolean> {
  const connect = ctx.env.connect;
  return Boolean(candidate.channel === 'email' && candidate.email && connect?.emailEnabled && connect.email && (await readSettings(ctx.db, orgId)).email_enabled);
}

/** Writes one message and, when it can go by itself and is due, sends it. */
export async function tell(
  ctx: Work & Pick<Ctx, 'member'>, org: Pick<OrgRow, 'id' | 'name'>, candidate: Candidate, vacancy: Pick<Vacancy, 'title'>, kind: MessageKind,
  values: Record<string, string> = {}, { at = null as string | null, ref = null as string | null, key = null as string | null } = {},
): Promise<void> {
  if (candidate.erased_at) return;
  const settings = await settingsOf(ctx.db, org.id), custom = settings.messages[kind]?.[candidate.locale], words = custom ?? TEXTS[kind][candidate.locale];
  const all = { name: candidate.name ?? '', company: org.name, vacancy: vacancy.title, link: candidateLink(candidate), place: '', ...values };
  const row = {
    org_id: org.id, candidate_id: candidate.id, kind, channel: candidate.channel, subject: fill(words.subject, all).slice(0, 200), body: fill(words.body, all).slice(0, 4000),
    status: at ? 'scheduled' : 'manual', send_at: at, ref, dedupe_key: key, created_by: ctx.member?.id ?? null, created_at: ctx.now().toISOString(),
  };
  const made = await ctx.db.from('kleon_messages').insert(row).select(MESSAGE_COLUMNS).maybeSingle();
  if (made.error?.code === '23505') return; // The same reminder already exists.
  const message = check<Message>(made);
  if (!at && await automatic(ctx, org.id, candidate)) await send(ctx, message, candidate);
}

/** The same message to many people at once. Where email leaves by itself the next sweep sends it. */
export async function tellMany(ctx: Work & Pick<Ctx, 'member'>, org: Pick<OrgRow, 'id' | 'name'>, people: Candidate[], kind: MessageKind, vacancy = ''): Promise<void> {
  const settings = await settingsOf(ctx.db, org.id), at = ctx.now().toISOString(), rows = [];
  for (const person of people.filter((row) => !row.erased_at)) {
    const words = settings.messages[kind]?.[person.locale] ?? TEXTS[kind][person.locale], all = { name: person.name ?? '', company: org.name, vacancy, link: candidateLink(person) };
    const alone = Boolean(person.channel === 'email' && person.email && ctx.env.connect?.emailEnabled);
    rows.push({ org_id: org.id, candidate_id: person.id, kind, channel: person.channel, subject: fill(words.subject, all).slice(0, 200), body: fill(words.body, all).slice(0, 4000), status: alone ? 'scheduled' : 'manual', send_at: alone ? at : null, ref: null, dedupe_key: null, created_by: ctx.member?.id ?? null, created_at: at });
  }
  if (rows.length) check(await ctx.db.from('kleon_messages').insert(rows));
}

async function send(ctx: Work, message: Message, candidate: Candidate): Promise<void> {
  // Claimed first: a second run, or a person pressing Sent, must not send it twice.
  const claimed = check<Message | null>(await ctx.db.from('kleon_messages').update({ status: 'sending' }).eq('id', message.id).eq('status', message.status).select(MESSAGE_COLUMNS).maybeSingle());
  if (!claimed) return;
  try {
    const result = await ctx.env.connect!.email!({ to: candidate.email!, subject: message.subject ?? '', text: message.body });
    check(await ctx.db.from('kleon_messages').update(result.ok ? { status: 'sent', sent_at: ctx.now().toISOString() } : { status: 'failed', error: String(result.reason ?? 'refused').slice(0, 200) }).eq('id', message.id));
  } catch (cause) {
    console.error(JSON.stringify({ kleon_message: 'failed', id: message.id, error: String(cause).slice(0, 200) }));
    check(await ctx.db.from('kleon_messages').update({ status: 'failed', error: 'not_delivered' }).eq('id', message.id));
  }
}

/**
 * What the applicant finds in their own room. Every message is there the moment it is written,
 * whether or not Telegram, SMS or email carried it. The last line only led to this page, so it goes.
 */
export async function roomMessages(ctx: Pick<Ctx, 'db'>, candidate: Pick<Candidate, 'id' | 'org_id'>) {
  const rows = check<Message[]>(await ctx.db.from('kleon_messages').select(MESSAGE_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).in('status', ['manual', 'sending', 'sent', 'failed']).order('created_at', { ascending: false }).limit(100));
  return rows.map(({ id, kind, subject, body, created_at, send_at, read_at }) => ({ id, kind, subject, body: body.replace(/[^.!?\n]*https:\/\/\S+\/c\/\S+\s*$/, '').trim(), at: send_at ?? created_at, read: Boolean(read_at) }));
}

/** Reminders about something that moved or ended are no longer true. */
export async function cancelScheduled(ctx: Pick<Ctx, 'db'>, orgId: string, ref: string): Promise<void> {
  check(await ctx.db.from('kleon_messages').update({ status: 'cancelled' }).eq('org_id', orgId).eq('ref', ref).in('status', ['scheduled', 'manual']));
}
export async function cancelForCandidate(ctx: Pick<Ctx, 'db'>, candidate: Pick<Candidate, 'id' | 'org_id'>): Promise<void> {
  check(await ctx.db.from('kleon_messages').update({ status: 'cancelled' }).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).eq('status', 'scheduled'));
}

/** Due reminders of one company: sent where possible, otherwise put in the outbox. */
export async function sendDue(ctx: Work, orgId: string, max = 100): Promise<number> {
  const due = check<Message[]>(await ctx.db.from('kleon_messages').select(MESSAGE_COLUMNS).eq('org_id', orgId).eq('status', 'scheduled').lte('send_at', ctx.now().toISOString()).order('send_at').limit(max));
  if (!due.length) return 0;
  const people = new Map((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', due.map((row) => row.candidate_id))).map((row) => [row.id, row]));
  for (const message of due) {
    const person = people.get(message.candidate_id);
    if (!person || person.erased_at || ['rejected', 'withdrawn'].includes(person.stage)) check(await ctx.db.from('kleon_messages').update({ status: 'cancelled' }).eq('id', message.id).eq('status', 'scheduled'));
    else if (await automatic(ctx, orgId, person)) await send(ctx, message, person);
    else check(await ctx.db.from('kleon_messages').update({ status: 'manual' }).eq('id', message.id).eq('status', 'scheduled'));
  }
  return due.length;
}

export const routes: Route[] = [
  {
    // Everything waiting for a person to send, oldest first.
    method: 'GET', path: 'orgs/:org/kleon/outbox', access: 'org', allowSuspended: true,
    async handle(ctx) {
      await sendDue(ctx, ctx.org!.id);
      const rows = await fetchAll<Message>(() => ctx.db.from('kleon_messages').select(MESSAGE_COLUMNS).eq('org_id', ctx.org!.id).in('status', ['manual', 'failed']).order('created_at').order('id'), 1000);
      const view = await sight(ctx);
      const people = new Map((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', rows.map((row) => row.candidate_id))).map((row) => [row.id, row]));
      return {
        messages: rows.flatMap((row) => {
          const person = people.get(row.candidate_id);
          return person && view.sees(person) ? [{ ...row, candidate: { id: person.id, name: person.name, phone: person.phone, email: person.email }, vacancy: view.place(person) }] : [];
        }),
      };
    },
  },
  {
    // A person sent it themselves, or it is no longer needed.
    method: 'POST', path: 'orgs/:org/kleon/messages/:message', access: 'org',
    async handle(ctx, params, body) {
      const status = oneOf(obj(body).status, ['sent', 'cancelled'] as const, 'status');
      const message = await own<Message>(ctx, 'kleon_messages', params.message, MESSAGE_COLUMNS, 'This message');
      await candidateOf(ctx, message.candidate_id);
      const row = check<Message | null>(await ctx.db.from('kleon_messages').update({ status, sent_at: status === 'sent' ? ctx.now().toISOString() : null }).eq('id', message.id).in('status', ['manual', 'failed', 'scheduled']).select(MESSAGE_COLUMNS).maybeSingle());
      if (!row) throw new CompanyError('changed', 'This message was already handled.', 409);
      return { message: row };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/messages', access: 'org',
    async handle(ctx, params, body) {
      const { candidate } = await candidateOf(ctx, params.candidate);
      refuseErased(candidate);
      const input = obj(body), subject = text(input.subject, 'subject', { max: 200, optional: true }), message = text(input.body, 'body', { min: 2, max: 4000 })!;
      const row = check<Message>(await ctx.db.from('kleon_messages').insert({ org_id: ctx.org!.id, candidate_id: candidate.id, kind: 'custom', channel: candidate.channel, subject, body: message, status: 'manual', created_by: ctx.member?.id ?? null, created_at: ctx.now().toISOString() }).select(MESSAGE_COLUMNS).single());
      if (await automatic(ctx, ctx.org!.id, candidate)) await send(ctx, row, candidate);
      await record(ctx, candidate, 'message', { kind: 'custom' });
      return { message: row };
    },
  },
  {
    // The texts this company sends, its own or the standard ones.
    method: 'GET', path: 'orgs/:org/kleon/texts', access: 'org', allowSuspended: true,
    async handle(ctx) {
      const { messages } = await settingsOf(ctx.db, ctx.org!.id);
      return { texts: MESSAGE_KINDS.map((kind) => ({ kind, words: Object.fromEntries(LOCALES.map((locale) => [locale, messages[kind]?.[locale] ?? TEXTS[kind][locale]])), changed: LOCALES.filter((locale) => messages[kind]?.[locale]) })) };
    },
  },
  {
    method: 'PUT', path: 'orgs/:org/kleon/texts/:kind', access: 'org', roles: ['owner', 'admin'],
    async handle(ctx, params, body) {
      const kind = oneOf(params.kind, MESSAGE_KINDS, 'kind'), input = obj(body), locale: Locale = oneOf(input.locale, LOCALES, 'locale');
      const { messages } = await settingsOf(ctx.db, ctx.org!.id), next = { ...messages, [kind]: { ...messages[kind] } };
      if (input.reset === true) delete next[kind][locale];
      else {
        const words = { subject: text(input.subject, 'subject', { min: 2, max: 160 })!, body: text(input.body, 'body', { min: 10, max: 2000 })! };
        // Without the link an applicant could not act on it.
        if (!words.body.includes('{link}')) throw new CompanyError('invalid_field', 'Keep {link} in the text: it opens the applicant\'s page.', 400, { field: 'body' });
        next[kind][locale] = words;
      }
      check(await ctx.db.from('kleon_settings').upsert({ org_id: ctx.org!.id, messages: next }, { onConflict: 'org_id' }));
      await ctx.audit('kleon.text', kind, { locale });
      return { ok: true };
    },
  },
];
