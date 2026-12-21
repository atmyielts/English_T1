import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';
import { flushSync } from 'react-dom';

const heard = new Set<() => void>(), tell = () => heard.forEach((f) => f());
if (typeof window !== 'undefined') addEventListener('popstate', tell);
export const useAddress = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => location.pathname + location.search, () => '/');

/** Moves without a reload. Where the browser can, one screen grows out of the other. */
export function go(to: string, { quiet = false, replace = false } = {}) {
  const from = location.pathname, move = () => { history[replace ? 'replaceState' : 'pushState'](null, '', to); flushSync(tell); if (new URL(to, location.href).pathname !== from) scrollTo(0, 0); };
  if (!quiet && document.startViewTransition && !document.hidden) { const t = document.startViewTransition(move); t.ready.catch(() => {}); t.finished.catch(() => {}); } else move();
}
export function A({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={href} {...rest} onClick={(e) => { onClick?.(e); if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button || !href.startsWith('/')) return; e.preventDefault(); go(href); }} />;
}
