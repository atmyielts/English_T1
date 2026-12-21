import { useEffect, useRef } from 'react';

/** Keys held with Ctrl or ⌘. Return true when the key was used, so the browser leaves it alone. */
export function useKeys(keys: Record<string, (e: KeyboardEvent) => boolean | void>) {
  const now = useRef(keys); now.current = keys;
  useEffect(() => { const hear = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const f = now.current[e.key.toLowerCase()]; if (f && (f(e) || e.key.toLowerCase() === 'k')) e.preventDefault(); }; addEventListener('keydown', hear); return () => removeEventListener('keydown', hear); }, []);
}
