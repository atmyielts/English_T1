// Who is here, and keeping their work in their Schood account. The device always works first and alone; the account follows.
import { useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { clean, full, lean, type Body } from './lean';
import { merge } from './merge';
import type { Limits, Tier } from './plans';
import { told } from './pass';
import { become, getState, mark, note, onChange, receive, type Source, type Space, settle } from './store';

export type Me = { plan: Tier; /** Plus through somebody else's Together. */ guest?: boolean; until?: string | null; ended?: string | null; spaces: number; bytes: number; limits: Limits; circle?: { code: string | null; people: { id: string; name: string }[] } | null };
export type Account = { /** undefined until the first look; '' when nobody is signed in. */ user: string | undefined; name: string; email: string; me?: Me; /** The last time everything was safe in the account. */ saved?: number; offline?: boolean };
let account: Account = { user: undefined, name: '', email: '' };
const heard = new Set<() => void>(), set = (a: Partial<Account>) => { account = { ...account, ...a }; heard.forEach((f) => f()); };
export const getAccount = () => account;
export const useAccount = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => account, () => account);

const SCHOOD = 'https://schood.online';
export const signInUrl = (back = location.href) => `${SCHOOD}/login?returnTo=${encodeURIComponent(back)}`;
let client: SupabaseClient | null = null, started = false;
export const cloud = () => client;
export async function signOut() { await push(); await client?.auth.signOut({ scope: 'local' }); }

/** Starts once, when the first working screen opens. The landing page never loads any of this. */
export async function start() {
  if (started) return; started = true;
  const { supabase, observeAccount } = await import('../../../packages/assessment-web/src/client');
  client = supabase; if (!client) { set({ user: '' }); await become(''); return; }
  observeAccount((user) => { void (async () => {
    const data = user ? (await client!.auth.getSession()).data.session?.user : undefined;
    await become(user).catch(() => become('')); set({ user, name: String(data?.user_metadata?.full_name ?? data?.user_metadata?.name ?? ''), email: data?.email ?? '', me: undefined, saved: undefined });
    if (user) void pull();
  })(); });
  // Without a connection the look at the session can hang: open what is on the device after a moment.
  setTimeout(() => { if (account.user === undefined && !getState().ready) void become(''); }, 2500);
}

type Base = { rev: number; body: Body };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const call = async <T,>(name: string, args: Record<string, unknown> = {}): Promise<T> => { const { data, error } = await client!.rpc(name, args); if (error) throw error; return data as T; };

let busy: Promise<void> = Promise.resolve(), timer = 0, stop: (() => void) | undefined, last: Space[] = [];
const line = (f: () => Promise<void>) => (busy = busy.then(f).then(() => { set({ offline: false }); }, (e) => { console.warn('noeos: not saved yet', e?.message ?? e); set({ offline: true }); clearTimeout(timer); timer = window.setTimeout(() => void push(), 20_000); }));

async function books(ids: string[]): Promise<Map<string, Source>> {
  const have = new Map(getState().spaces.flatMap((s) => s.sources.map((b) => [b.id, b] as const))), need = ids.filter((i) => !have.has(i));
  if (need.length) { const { data, error } = await client!.from('noeos_sources').select('id, body').in('id', need); if (error) throw error; for (const r of data ?? []) have.set(r.id, r.body as Source); }
  return have;
}
/** Everything that changed in the account since this device last looked. */
export const pull = () => line(async () => {
  const who = account.user; if (!who || !client) return;
  const [me, list] = await Promise.all([call<Me>('noeos_me'), call<{ id: string; rev: number; deleted: boolean }[]>('noeos_list')]); if (who !== account.user) return; set({ me }); told(who, me.plan, me.until);
  const gone: string[] = [], want: string[] = [];
  for (const r of list) { const base = await note.get<Base>(r.id); if (r.deleted) { if (getState().spaces.some((s) => s.id === r.id)) { const mine = getState().spaces.find((s) => s.id === r.id)!; if (!base || same(lean(mine), base.body)) gone.push(r.id); } await note.set(r.id, undefined); } else if (!base || base.rev !== r.rev || !getState().spaces.some((s) => s.id === r.id)) want.push(r.id); }
  const got: { id: string; rev: number; body: Body }[] = []; for (let i = 0; i < want.length; i += 40) got.push(...(await call<typeof got>('noeos_get', { p_ids: want.slice(i, i + 40) })).filter((g) => g.body)); const shelf = await books([...new Set(got.flatMap((g) => g.body.sources))]); if (who !== account.user) return;
  const fresh: Space[] = [];
  for (const g of got) { const mine = getState().spaces.find((s) => s.id === g.id), base = await note.get<Base>(g.id); if (mine === undefined && base && await note.get(`left:${g.id}`)) continue; fresh.push(full(mine ? merge(base?.body, lean(mine), g.body) : g.body, mine, shelf)); await note.set(g.id, { rev: g.rev, body: g.body } satisfies Base); }
  if (fresh.length || gone.length) receive(fresh, gone);
  stop ??= onChange(() => { if (getState().spaces !== last) { last = getState().spaces; clearTimeout(timer); timer = window.setTimeout(() => void push(), 1800); } });
  await settle(); if (who !== account.user) return;
  await send(who);
});
async function send(who: string) {
  const now = getState().spaces; last = now;
  // Spaces that were removed here.
  for (const r of await note.get<string[]>('mine') ?? []) if (!now.some((s) => s.id === r)) { await call('noeos_drop_space', { p_id: r }); await note.set(r, undefined); }
  const mine: string[] = [];
  for (const s of now) {
    if (s.demo || (s.example && !s.attempts.some((a) => a.at > s.made))) { mark({ [s.id]: 'device' }); continue; }
    let base = await note.get<Base>(s.id), body = lean(s); if (base && same(base.body, body)) { mark({ [s.id]: 'saved' }); mine.push(s.id); continue; }
    mark({ [s.id]: 'saving' });
    for (let go = 0; go < 4; go++) {
      const r = await call<{ ok: true; rev: number } | { ok: false; reason: 'conflict'; rev: number; body: Body | null } | { ok: false; reason: 'limit' | 'size' | 'full' | 'slow' }>('noeos_save', { p_id: s.id, p_rev: base?.rev ?? 0, p_body: body }); if (who !== account.user) return;
      if (r.ok) { await note.set(s.id, { rev: r.rev, body } satisfies Base); mine.push(s.id); mark({ [s.id]: 'saved' }); break; }
      if (r.reason === 'slow') throw new Error('slow');
      if (r.reason !== 'conflict') { mark({ [s.id]: 'full' }); break; }
      // Removed on another device while it was being changed here: the work here wins and goes back with its books.
      if (!r.body) { base = { rev: r.rev, body }; await note.set(`books:${s.id}`, undefined); continue; }
      const here = getState().spaces.find((x) => x.id === s.id); if (!here) break; const next = merge(base?.body, lean(here), r.body), shelf = await books(next.sources); base = { rev: r.rev, body: r.body }; body = next; receive([full(next, here, shelf)]);
    }
    // Books are kept once and never change, so each is sent only the first time.
    const sent = new Set(await note.get<string[]>(`books:${s.id}`) ?? []), left = s.sources.filter((b) => !sent.has(b.id)); if (getState().kept[s.id] !== 'saved') continue;
    for (const b of left) { const r = await call<{ ok: boolean; reason?: string }>('noeos_put_source', { p_id: b.id, p_space: s.id, p_title: clean(b.title), p_kind: b.kind, p_body: { ...b, title: clean(b.title), text: clean(b.text) } }); if (r.ok) sent.add(b.id); else if (r.reason === 'slow') { await note.set(`books:${s.id}`, [...sent]); throw new Error('slow'); } else mark({ [s.id]: 'full' }); }
    const off = [...sent].filter((i) => !s.sources.some((b) => b.id === i)); for (const i of off) { await call('noeos_drop_source', { p_id: i }); sent.delete(i); }
    if (left.length || off.length) await note.set(`books:${s.id}`, [...sent]);
  }
  await note.set('mine', mine); set({ saved: Date.now() });
}
export const push = () => line(async () => { const who = account.user; clearTimeout(timer); if (who && client) await send(who); });
if (typeof window !== 'undefined') { let away = 0; addEventListener('online', () => { if (account.user) void pull(); }); document.addEventListener('visibilitychange', () => { if (!account.user) return; if (document.hidden) { away = Date.now(); void push(); } else if (Date.now() - away > 15_000) void pull(); }); }
