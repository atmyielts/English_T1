import { useEffect, useLayoutEffect, useRef, type ReactNode, type TextareaHTMLAttributes } from 'react';

const D: Record<string, string> = {
  arrow: 'M5 12h14M13 6l6 6-6 6', back: 'M19 12H5M11 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', book: 'M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.500 4.500-2 8-2v-13c-3.500 0-6 .5-8 2zM12 6.500v13',
  known: 'M5 20v-7M10 20V8M15 20v-10M20 20V4', shut: 'M6 4h11a1 1 0 0 1 1 1v15H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM5 18a2 2 0 0 1 2-2h11', try: 'M4 12a8 8 0 1 0 3-6.200M4 4v4h4', talk: 'M5 5h14v10H11l-4 4v-4H5z', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', find: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20',
  menu: 'M4 8h16M4 16h16', map: 'M9 5l-5 2v12l5-2 6 2 5-2V5l-5 2zM9 5v12M15 7v12', slip: 'M12 4l9 15.500H3zM12 10v4.500M12 17h.01', ahead: 'M4 18l5-6 4 3 7-9M15 6h5v5', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c.8-3.500 3.600-5 7-5s6.200 1.500 7 5', give: 'M12 15V4M8 7.500L12 4l4 3.500M6 11v8.500h12V11', moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z',
  play: 'M8 5.500v13l11-6.500z', pause: 'M8.500 6v12M15.500 6v12', skip: 'M6 6l8 6-8 6zM18 6v12', tune: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 18.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  sound: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3', clock: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v4.500l3 1.500', page: 'M7 3.500h7l4 4V20a.5.5 0 0 1-.5.5h-10.500a1 1 0 0 1-1-1V4.500a1 1 0 0 1 1-1zM14 3.500V8h4', film: 'M4 6h16v12H4zM10.500 9.500l4 2.500-4 2.500z', more: 'M6 12h.01M12 12h.01M18 12h.01', bin: 'M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', quiet: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2V16h5v-.1c0-.8.400-1.500 1-2A6 6 0 0 0 12 3z', ask: 'M9.500 9a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.500h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
};
export const Icon = ({ name }: { name: string }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={D[name]} /></svg>;
export const Brand = ({ by = false }: { by?: boolean }) => <span className="brand"><img src="/mark.svg" alt="" width="34" height="36" />noeos{by && <small>by Schood</small>}</span>;

/** A writing field that grows with what is in it. */
export function Grow({ value, onText, focus, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & { value: string; onText: (t: string) => void; focus?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => { const e = ref.current; if (!e) return; e.style.height = '0'; e.style.height = `${e.scrollHeight}px`; };
  useLayoutEffect(fit, [value]);
  useEffect(() => { const e = ref.current; if (!e) return; let w = 0; const o = new ResizeObserver(() => { if (e.clientWidth !== w) { w = e.clientWidth; fit(); } }); o.observe(e); void document.fonts?.ready.then(fit); return () => o.disconnect(); }, []);
  useEffect(() => { if (focus) { const e = ref.current; e?.focus({ preventScroll: true }); e?.setSelectionRange(e.value.length, e.value.length); } }, [focus]);
  return <textarea ref={ref} rows={1} value={value} onChange={(e) => onText(e.target.value)} {...rest} />;
}

/** A side sheet or full cover, using the browser's own dialog: focus stays inside and Escape closes it. */
export function Over({ onClose, className, label, children }: { onClose: () => void; className: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), out = useRef(onClose); out.current = onClose;
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const leave = () => { const d = ref.current; if (!d || d.dataset.off) return; d.dataset.off = '1'; const end = () => out.current(); if (matchMedia('(prefers-reduced-motion: reduce)').matches) end(); else setTimeout(end, 200); };
  return <dialog ref={ref} className={`over ${className}`} aria-label={label} onCancel={(e) => { e.preventDefault(); leave(); }} onClick={(e) => { if (e.target === ref.current || (e.target as HTMLElement).closest('[data-close]')) leave(); }}>{children}</dialog>;
}
