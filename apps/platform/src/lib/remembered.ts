// Keeps the last answer to a public, read-only request in this browser, so a page can show it
// at once on the next visit and replace it when the fresh answer arrives.
// Only store answers that any visitor may see: the next person on this browser sees them first.

const PREFIX = 'schood.remembered.v1.';

export const REMEMBER_FOR_A_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function readRemembered<T>(key: string, maxAgeMs: number = REMEMBER_FOR_A_WEEK_MS): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const stored = JSON.parse(raw) as { at?: unknown; value?: T };
    if (typeof stored.at !== 'number' || stored.value === undefined) return null;
    const age = Date.now() - stored.at;
    if (age < 0 || age > maxAgeMs) return null;
    return stored.value;
  } catch {
    return null;
  }
}

export function remember<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Private mode or full storage: the page simply loads the slower way next time.
  }
}
