// Noeos is by subscription. This says whether whoever is here has a plan, and is the one place that decides what that means:
// without one, everything somebody already made can be opened, read, searched, downloaded and removed, and nothing can be
// added to it. The example is there to try: it works, and begins again the next time.
import { useSyncExternalStore } from 'react';
import type { Tier } from './plans';

type Pass = { /** undefined: not known yet, and then nothing is held back. */ open: boolean | undefined; /** Asked for something that needs a plan. */ asking: boolean; /** Something they made is waiting for the plan. */ waiting?: boolean };
let pass: Pass = { open: undefined, asking: false };
const heard = new Set<() => void>(), set = (p: Partial<Pass>) => { if (Object.entries(p).every(([k, v]) => pass[k as keyof Pass] === v)) return; pass = { ...pass, ...p }; heard.forEach((f) => f()); };
export const usePass = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => pass, () => pass);
export const getPass = () => pass;
export const ask = (waiting?: boolean) => set({ asking: true, waiting });
export const unask = () => set({ asking: false, waiting: undefined });

// The last answer from the account is remembered, so that a plan works on a train too: until its last day, or for a month
// when the day isn't known here (a place in somebody else's Together).
const KEY = 'noeos.pass', MONTH = 30 * 86_400_000;
type Kept = { user: string; until: number };
export const kept = (user: string, now = Date.now()): boolean | undefined => { try { const k = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null; return k?.user === user ? k.until > now : undefined; } catch { return undefined; } };
/** Who is here, before the account has answered. */
export const arrive = (user: string) => set({ open: user ? kept(user) : false });
/** What the account says. */
export function told(user: string, plan: Tier, until?: string | null, now = Date.now()) {
  const open = plan !== 'free'; try { localStorage.setItem(KEY, JSON.stringify({ user, until: open ? (until ? Date.parse(until) : now + MONTH) : 0 } satisfies Kept)); } catch { /* asked again next time */ }
  set({ open, ...(open ? { asking: false } : {}) });
}
