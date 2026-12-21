import { useEffect, useMemo, useRef, useState } from 'react';
import { find } from '../find';
import { go } from '../go';
import { packList } from '../packs';
import { Icon, Over } from '../parts';
import { t } from '../say';
import { useStore, type Page } from '../store';
import { tools } from '../tools';
import type { Move } from './frames';

/** Keys held with Ctrl or ⌘. Return true when the key was used, so the browser leaves it alone. */
export function useKeys(keys: Record<string, (e: KeyboardEvent) => boolean | void>) {
  const now = useRef(keys); now.current = keys;
  useEffect(() => { const hear = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const f = now.current[e.key.toLowerCase()]; if (f && (f(e) || e.key.toLowerCase() === 'k')) e.preventDefault(); }; addEventListener('keydown', hear); return () => removeEventListener('keydown', hear); }, []);
}
export type Does = { page: (p: string) => void; idea: (i: string) => void; source: (b: string, mark?: string) => void; tool: (x: string) => void; move: (m: Move) => void; view: (v: 'map' | 'mistakes' | 'ahead') => void; box: (b: string) => void; newPage: (title: string) => void };
type Hit = { key: string; icon: string; name: string; sub: string; run: () => void; n: number };
const textOf = (p: Page) => p.blocks.map((b) => ('text' in b ? b.text : '')).filter(Boolean);

/** Find anything and do anything, from the keyboard: pages, ideas, lines in books, tools, whole subjects. */
export function Palette({ sid, does, onClose }: { sid?: string; does?: Does; onClose: () => void }) {
  const { spaces } = useStore(), [q, setQ] = useState(''), [at, setAt] = useState(0), list = useRef<HTMLUListElement>(null), here = spaces.find((s) => s.id === sid);
  const hits = useMemo(() => {
    const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean), out: Hit[] = [], put = (n: number, h: Omit<Hit, 'n'>) => out.push({ ...h, n });
    const score = (...f: string[]) => { const l = f.map((x) => x.toLowerCase()); return w.every((x) => l.some((y) => y.includes(x))) ? 10 + (w.length && l[0].startsWith(w.join(' ')) ? 20 : 0) + (w.length && w.every((x) => l[0].includes(x)) ? 10 : 0) : 0; };
    if (here && does) {
      const acts: [string, string, () => void][] = [['Do what comes back today', 'try', () => does.move('practise')], ['Ten mixed problems', 'try', () => does.move('mixed')], ['Close the book', 'shut', () => does.move('close')], ['Rehearse now', 'clock', () => does.move('rehearse')], ['Find where to start', 'map', () => does.move('first')], ['Map', 'map', () => does.view('map')], ['Mistakes', 'slip', () => does.view('mistakes')], ['How it stands', 'ahead', () => does.view('ahead')], [t('Ask AI'), 'talk', () => does.box('help')], ['Bring something', 'book', () => does.box('bring')], ['Share or take out', 'give', () => does.box('give')], ['Learn it another way', 'known', () => does.box('ways')]];
      acts.forEach(([n, icon, run]) => { const x = score(t(n), n); if (x) put(w.length ? x - 2 : 5, { key: n, icon, name: t(n), sub: '', run }); });
      tools.forEach((x) => { const n = w.length ? score(t(x.name), t(x.what), x.name) : 0; if (n) put(n - 5, { key: `t${x.id}`, icon: 'box', name: t(x.name), sub: t('Put it on this page'), run: () => does.tool(x.id) }); });
    }
    for (const s of spaces) { const mine = s.id === sid, more = mine ? 6 : 0, sub = mine ? '' : s.title, to = (p: string) => (mine && does ? does.page(p) : go(`/s/${s.id}?p=${p}`)); if (!mine) { const n = score(s.title); if (n) put(n + 2, { key: s.id, icon: 'box', name: s.title || t('My space'), sub: t('A space'), run: () => go(`/s/${s.id}`) }); }
      if (!w.length && !mine) continue;
      for (const p of s.pages) { const n = score(p.title); if (n) { put(n + more, { key: p.id, icon: 'page', name: p.title || t('New page'), sub, run: () => to(p.id) }); continue; } const line = w.length ? textOf(p).find((x) => score(x)) : undefined; if (line) { const i = Math.max(0, line.toLowerCase().indexOf(w[0]) - 30); put(6 + more, { key: p.id, icon: 'page', name: p.title || t('New page'), sub: `${i ? '…' : ''}${line.slice(i, i + 90)}`, run: () => to(p.id) }); } }
      if (w.length) { for (const i of s.ideas) { const n = score(i.name, i.text); if (n) put(n + more + 1, { key: i.id, icon: 'known', name: i.name, sub: i.text.slice(0, 90), run: () => (mine && does ? does.idea(i.id) : i.page && go(`/s/${s.id}?p=${i.page}`)) }); }
        if (mine && does && q.trim().length > 2) find(q, s.sources).forEach((l, n) => put(9 - n, { key: l.source + l.index, icon: 'book', name: l.text.slice(0, 110), sub: l.title, run: () => does.source(l.source, l.text) })); } }
    if (w.length) packList.forEach((p) => { const n = score(t(p.name), t(p.what), p.name); if (n) put(n - 6, { key: `p${p.id}`, icon: 'known', name: t(p.name), sub: t('Open it as a new space'), run: () => go(`/new?pack=${p.file}`) }); });
    if (w.length) { if (does) put(1, { key: 'np', icon: 'plus', name: t('A new page: {name}', { name: q.trim() }), sub: '', run: () => does.newPage(q.trim()) }); put(0, { key: 'ns', icon: 'plus', name: t('A new space: {name}', { name: q.trim() }), sub: '', run: () => go(`/new?q=${encodeURIComponent(q.trim())}`) }); }
    return out.sort((a, b) => b.n - a.n).slice(0, 12);
  }, [q, spaces, sid]);
  useEffect(() => setAt(0), [q]); useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const act = (h?: Hit) => { if (!h) return; onClose(); h.run(); };
  return <Over className="palette" label={t('Find anything')} onClose={onClose}><label><Icon name="find" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={hits[at] && `f${at}`} aria-label={t('Find anything')} placeholder={t('A page, an idea, a line in a book, a tool')} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((at + 1) % (hits.length || 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((at - 1 + hits.length) % (hits.length || 1)); } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); act(hits[at]); } }} /></label>
    <ul id="found" role="listbox" ref={list}>{hits.map((h, i) => <li key={h.key + i} id={`f${i}`} role="option" aria-selected={i === at}><button tabIndex={-1} onPointerMove={() => setAt(i)} onClick={() => act(h)}><Icon name={h.icon} /><strong>{h.name}</strong>{h.sub && <span>{h.sub}</span>}</button></li>)}</ul></Over>;
}
