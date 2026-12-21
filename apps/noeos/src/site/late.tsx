import { lazy, Suspense, type ComponentType } from 'react';
let here: ComponentType | undefined;
export const bringTools = () => import('./ToolList').then((m) => { here = m.default; return m; });
const Late = lazy(bringTools);
/** Drawn at once when it was brought beforehand, so a page that arrived written doesn't blink. */
export const Tools = () => { const Now = here; return Now ? <Now /> : <Suspense fallback={<div style={{ minHeight: '100dvh' }} />}><Late /></Suspense>; };
