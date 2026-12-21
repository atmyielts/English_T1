import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { fits, tape, type Line } from './work-units';

type Data = { lines: string[]; /** Results stay covered until the person says what unit comes out. */ ask?: boolean };
export const makeUnits = (): Data => ({ lines: ['v = 72 km/h', 't = 10 min', 'v * t in km', ''] });

/** The person names the unit before the number appears: that is where the understanding is. */
function Guess({ line, onRight, onWrong }: { line: Extract<Line, { kind: 'good' }>; onRight: (said: string) => void; onWrong: (said: string) => void }) {
  const [v, setV] = useState(''), [tell, setTell] = useState('');
  const go = () => { const f = fits(v, line.q); if (f === null) return setTell(t('I don’t know that unit. Try one like m/s, N or kg.')); if (f) onRight(v.trim()); else { onWrong(v.trim()); setTell(t('Not that one. Do the same sum with the units alone.')); } };
  return <div className="w-guess"><input value={v} aria-label={t('Which unit comes out?')} placeholder={t('Which unit?')} autoCapitalize="off" autoComplete="off" spellCheck={false} onChange={(e) => { setV(e.target.value); setTell(''); }} onKeyDown={(e) => { if (e.key === 'Enter' && v.trim()) { e.preventDefault(); e.stopPropagation(); go(); } }} /><button className="btn small" disabled={!v.trim()} onClick={go}>{t('Check')}</button>{tell && <p role="status">{tell}</p>}</div>;
}

export const UnitsView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, out = useMemo(() => tape(d.lines), [d.lines]), box = useRef<HTMLOListElement>(null), [seen, setSeen] = useState<Record<string, true>>({}), missed = useRef(new Set<string>()), [help, setHelp] = useState(false);
  // A half-written line isn't wrong yet: its message waits until the person stops for a moment.
  const [typing, setTyping] = useState(-1), [heard, setHeard] = useState(''), hear = (i: number) => { const r = out[i]; setTyping(-1); setHeard(r?.kind === 'good' ? (d.ask ? '' : `${r.text}, ${r.what}`) : r?.kind === 'bad' ? r.says : ''); };
  useEffect(() => { if (typing < 0) return; const w = setTimeout(() => hear(typing), 1100); return () => clearTimeout(w); }, [typing, d.lines]);
  const lines = (l: string[]) => set({ ...d, lines: l }), focus = (i: number, first?: () => void) => { if (first) flushSync(first); const e = box.current?.querySelectorAll<HTMLInputElement>('.w-tape-in')[i]; e?.focus(); e?.setSelectionRange(e.value.length, e.value.length); };
  return <div className="w w-units">
    <ol className="w-tape" ref={box}>{d.lines.map((l, i) => {
      const r = out[i], key = l.trim(), covered = d.ask && r.kind === 'good' && /[*/+^(-]|sqrt/.test(l.replace(/^[^=]*=/, '').replace(/\d*\.?\d+\s*[\p{L}°%/^\d]+/gu, 'q')) && !seen[key];
      return <li key={i} className={r.kind}><input className="w-tape-in" value={l} aria-label={t('Line {n}', { n: i + 1 })} aria-invalid={r.kind === 'bad' && i !== typing || undefined} placeholder={i === d.lines.length - 1 ? t('Such as 3 kg * 9.8 m/s^2') : ''} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next" onBlur={() => typing === i && setTyping(-1)} onChange={(e) => { lines(d.lines.map((x, n) => (n === i ? e.target.value : x))); setTyping(i); setHeard(''); }}
        onPaste={(e) => { const p = e.clipboardData.getData('text').split(/\r?\n/).filter((x) => x.trim()); if (p.length < 2) return; e.preventDefault(); lines([...d.lines.slice(0, i), ...(l.trim() ? [l] : []), ...p, ...d.lines.slice(i + 1)]); }}
        onKeyDown={(e) => { const at = e.currentTarget.selectionStart, end = e.currentTarget.selectionEnd; if (e.key === 'Enter') { e.preventDefault(); hear(i); if (d.lines[i + 1] === '') return focus(i + 1); focus(i + 1, () => lines([...d.lines.slice(0, i + 1), '', ...d.lines.slice(i + 1)])); } else if (e.key === 'ArrowUp' && i) { e.preventDefault(); focus(i - 1); } else if (e.key === 'ArrowDown' && i < d.lines.length - 1) { e.preventDefault(); focus(i + 1); } else if (e.key === 'Backspace' && !at && !end && i && !l) { e.preventDefault(); focus(i - 1, () => lines(d.lines.filter((_, n) => n !== i))); } }} />
        <div className="w-out">{r.kind === 'bad' ? i !== typing && <p className="w-bad">{r.says}</p> : r.kind === 'good' ? covered ? <Guess line={r} onWrong={(said) => { if (missed.current.has(key)) return; missed.current.add(key); proof({ right: false, kind: 'use', said: t('{line}: {unit}', { line: key, unit: said }) }); }} onRight={(said) => { setSeen({ ...seen, [key]: true }); if (!missed.current.has(key)) proof({ right: true, kind: 'use', said: t('{line}: {unit}', { line: key, unit: said }) }); }} />
          : <><strong>{r.text}</strong><span className="soft">{r.also ? t('{kind}, or {amount}', { kind: r.what, amount: r.also }) : r.what}</span>{r.notes.map((n) => <p key={n} className="w-note">{n}</p>)}</> : null}</div>
        {(i < d.lines.length - 1 || !!l) && d.lines.length > 1 && <button className="round" aria-label={t('Remove line {n}', { n: i + 1 })} onClick={() => focus(Math.max(0, i - 1), () => lines(d.lines.filter((_, n) => n !== i)))}><Icon name="close" /></button>}</li>; })}</ol>
    <p className="away" aria-live="polite">{heard}</p>
    {help && <dl className="w-help">{[['5 km / 20 min in km/h', t('Ask for a unit with “in”')], ['m = 70 kg', t('Give a value a name, and use it on the lines below')], ['20 °C + 5 K', t('A temperature and a change')], ['sqrt(2 * 9.8 m/s^2 * 5 m)', t('Powers, roots, sin, cos, ln')], ['# Free fall', t('A line that starts with # is only words')], ['m, g, s, N, J, W, V, L, h, ft, lb, bar, kWh, eV', t('Units, with k, M, m, µ and the others in front')]].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
    <div className="tool-row"><button className="btn clear small" aria-expanded={help} onClick={() => setHelp(!help)}>{t('What can I write?')}</button><button className="btn pale small" aria-pressed={!!d.ask} onClick={() => { setSeen({}); missed.current.clear(); set({ ...d, ask: !d.ask }); }}>{d.ask ? t('Show results at once') : t('Ask me for the unit first')}</button></div>
  </div>;
};
