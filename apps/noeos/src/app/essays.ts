// Fetching a checked essay from the person's own Schood account, and putting it into Noeos.
import { cloud, getAccount, pull } from '../account';
import { essayOf, holding, home, join, newHome, type Essay } from '../brought';
import { go } from '../go';
import { ask, getPass } from '../pass';
import { addSpace, change, getState, id, note } from '../store';

const WANTED = 'attempt_id, user_id, submitted_text, correction_targets, issues, created_at, writing_drafts(metadata, writing_prompts(title, slug))';
/** null: there is no such essay for this person. The database lets everybody read only their own; an administrator may read more, so the person is asked for by name as well. */
export async function load(ref: string, who: string): Promise<Essay | null> {
  // The account comes first, so that the space made on another device is here before a second one could be made.
  const c = cloud(); if (!c) throw new Error('no account'); await pull(); if (getAccount().offline) throw new Error('offline');
  const { data, error } = await c.from('writing_revision_cycles').select(WANTED).eq('attempt_id', ref).eq('user_id', who).order('created_at', { ascending: false }).limit(1); if (error) throw error;
  return essayOf(data?.[0], ref, who) ?? null;
}
const page = (sid: string, ref: string) => go(`/s/${sid}?p=${ref}`);
export const show = (ref: string) => { const s = holding(getState().spaces, ref); if (s) page(s.id, ref); };
/** Puts it into the space essays go to, or makes that space. */
export function keep(e: Essay) {
  if (!holding(getState().spaces, e.ref)) { const s = home(getState().spaces); if (s) change(s.id, (x) => { const { pages, ideas, questions, brought } = join(x, e, Date.now()); return { pages, ideas, questions, brought }; }); else addSpace(join(newHome(id(), Date.now()), e, Date.now())); }
  show(e.ref);
}
// Without a plan the essays wait in this person's own place on this device, so nobody else who signs in here is given them.
const WAIT = 'essays';
export async function wait(e: Essay) { const l = (await note.get<Essay[]>(WAIT).catch(() => undefined)) ?? []; await note.set(WAIT, [...l.filter((x) => x.ref !== e.ref), e]).catch(() => {}); ask(true); }
/** There is a plan now: everything that waited goes into the space. */
export async function release(who: string) {
  if (!who || !(await note.get<Essay[]>(WAIT))?.length) return; await pull(); if (getAccount().user !== who || getAccount().offline || !getPass().open) return;
  const l = await note.get<Essay[]>(WAIT); if (!l?.length || getState().owner !== who) return; await note.set(WAIT, undefined); if (getState().owner === who) l.forEach(keep);
}
