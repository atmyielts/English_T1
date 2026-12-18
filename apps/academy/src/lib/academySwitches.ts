import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/**
 * Academy centre switches (platform_settings, all off by default). `null` while
 * loading; a database without the columns, a slow reply or an error reads as off.
 */
export type AcademySwitches = {
  scoreReturn: boolean | null;
  quickStart: boolean | null;
  calendarLinks: boolean | null;
};

const OFF: AcademySwitches = { scoreReturn: false, quickStart: false, calendarLinks: false };
const LOADING: AcademySwitches = { scoreReturn: null, quickStart: null, calendarLinks: null };
let shared: Promise<AcademySwitches> | null = null;

const readSwitches = (): Promise<AcademySwitches> => {
  if (shared) return shared;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2_000);
  shared = Promise.resolve(
    supabase.from('platform_settings')
      .select('academy_score_return_enabled,academy_quick_start_enabled,academy_calendar_links_enabled')
      .eq('id', 1).abortSignal(controller.signal).maybeSingle(),
  ).then(({ data, error }) => {
    if (error || !data) return OFF;
    const row = data as Record<string, unknown>;
    return {
      scoreReturn: row.academy_score_return_enabled === true,
      quickStart: row.academy_quick_start_enabled === true,
      calendarLinks: row.academy_calendar_links_enabled === true,
    };
  }).catch(() => OFF).finally(() => window.clearTimeout(timeout));
  // A failed read is retried on the next page load, not reused forever.
  void shared.then((value) => { if (value === OFF) shared = null; });
  return shared;
};

export const useAcademySwitches = (enabled = true): AcademySwitches => {
  const [switches, setSwitches] = useState<AcademySwitches>(enabled ? LOADING : OFF);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void readSwitches().then((value) => { if (active) setSwitches(value); });
    return () => { active = false; };
  }, [enabled]);
  return switches;
};
