import { type ReactNode, useEffect, useState } from 'react';
import { ApiErrorState, formatDate, LoadingState, useI18n } from '../core/index.ts';
import type { Locale } from '../../../../packages/service-i18n/src/format.ts';

// Shared pieces of the coach's web pages.

/**
 * Loads data for a page; `reload` refetches. It refetches when the language changes,
 * since the function writes titles and explanations in the caller's language. The
 * load starts after this render's effects, once core has set the page language that
 * requests carry.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const { locale } = useI18n();
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((current) => ({ ...current, loading: true, error: null }));
    void Promise.resolve().then(() => (live ? load() : null)).then((data) => { if (live && data !== null) setState({ data, error: null, loading: false }); }, (error) => { if (live) setState({ data: null, error, loading: false }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, locale]);
  return { ...state, reload: () => setTick((value) => value + 1) };
}

export function Loaded<T>({ state, children }: { state: { data: T | null; error: unknown; loading: boolean; reload(): void }; children: (data: T) => ReactNode }) {
  if (state.error) return <ApiErrorState error={state.error} onRetry={state.reload}/>;
  if (state.loading || !state.data) return <LoadingState/>;
  return <>{children(state.data)}</>;
}

// Dates through core's formatter, which writes Uzbek out (browsers' Uzbek data is thin: "2026 M10 10").
export const dateText = (iso: string | null | undefined, locale: string) =>
  iso ? formatDate((locale === 'uz' || locale === 'ru' ? locale : 'en') as Locale, iso, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
