// A steady beat that goes on while the page is in the background, where a page's own timers are slowed to one a minute.
const hear = new Set<() => void>(); let worker: Worker | undefined, own = 0;
const all = () => hear.forEach((f) => f());
export function onBeat(f: () => void) {
  hear.add(f);
  if (hear.size === 1) try { worker = new Worker(new URL('./beat-worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = all; worker.onerror = () => { worker?.terminate(); worker = undefined; own ||= window.setInterval(all, 250); }; } catch { own = window.setInterval(all, 250); }
  return () => { hear.delete(f); if (!hear.size) { worker?.terminate(); worker = undefined; clearInterval(own); own = 0; } };
}
