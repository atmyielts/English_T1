// A tiny history router: real paths (/w/<org>/hiring), so links can be shared.
import { flushSync } from 'react-dom';
import React, { useEffect, useState, type AnchorHTMLAttributes } from 'react';
import { STORAGE_KEY, type Locale } from '../../../packages/service-i18n/src/format.ts';
import { address, LOCALES, split } from './address.ts';

/** The language being read now. */
const reading = (): Locale => split(location.pathname).locale ?? LOCALES.find((one) => one === document.documentElement.lang) ?? 'en';

const listeners = new Set<() => void>();
/** Public pages open in the language being read, or in `lang`. `stay` keeps the place on the page. */
export function navigate(page: string, { replace = false, stay = false, lang = reading() }: { replace?: boolean; stay?: boolean; lang?: Locale } = {}) {
  const to = address(page, lang);
  // Someone who read the site in one language goes on in it past the front door.
  if (split(location.pathname).locale && !split(to.split(/[?#]/)[0]).locale) try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* the browser's language then */ }
  if (to === location.pathname + location.search) return;
  const turn = () => {
    if (replace) history.replaceState(null, '', to);
    else history.pushState(null, '', to);
    flushSync(() => listeners.forEach((listener) => listener()));
    if (!stay) scrollTo({ top: 0, behavior: 'instant' });
  };
  // The outer pages melt into each other; the workspace changes at once. Where the browser cannot
  // do that, the page simply changes.
  const still = /^\/w\//.test(to) || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { turn(); arrive(); } else document.startViewTransition(turn).finished.then(arrive, arrive);
}
/** The focused link is gone with its page, so keyboards and screen readers go on from the new one. */
function arrive() {
  const main = document.getElementById('main');
  if (!main || main.contains(document.activeElement)) return;
  main.tabIndex = -1; main.focus({ preventScroll: true });
}

/** `path` is the page without its language; `lang` is set on public pages only. */
export function useLocation(): { path: string; lang: Locale | null; query: URLSearchParams } {
  const [, setTick] = useState(0);
  useEffect(() => {
    const update = () => setTick((tick) => tick + 1);
    listeners.add(update);
    addEventListener('popstate', update);
    return () => { listeners.delete(update); removeEventListener('popstate', update); };
  }, []);
  const { path, locale } = split(location.pathname);
  return { path, lang: locale, query: new URLSearchParams(location.search) };
}

/** Matches `/w/:org/hiring/:id` against a path; returns the parameters or null. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split('/').filter(Boolean), have = path.split('/').filter(Boolean);
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (let index = 0; index < want.length; index++) {
    if (want[index].startsWith(':')) {
      try {
        params[want[index].slice(1)] = decodeURIComponent(have[index]);
      } catch {
        return null; // A malformed percent sequence is simply not this page.
      }
    }
    else if (want[index] !== have[index]) return null;
  }
  return params;
}

/** An in-app link: keeps ctrl/cmd-click for new tabs. */
export function Link({ to, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...rest} href={address(to, reading())} onClick={(event) => {
    rest.onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }}/>;
}
