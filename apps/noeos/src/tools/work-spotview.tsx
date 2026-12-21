import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../say';
import type { ToolView } from './types';
import { Said } from './work-ask';
import { fixes, spot, spotKinds } from './work-spot';

type Data = { kind: string; seed: number; found: number; tried: number };
export const makeSpot = (): Data => ({ kind: 'any', seed: 1 + Math.floor(Math.random() * 1e9), found: 0, tried: 0 });
/** A line of working. Two spaces and a sign are easier to compare when they line up, so it stays on one row where it fits. */
export const SpotView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, [now, setNow] = useState({ kind: d.kind, seed: d.seed }), s = useMemo(() => spot(now.kind, now.seed), [now]), [picked, setPicked] = useState<number[]>([]), [fix, setFix] = useState(''), [tell, setTell] = useState(''), [end, setEnd] = useState<'fixed' | 'shown' | null>(null), [slipped, setSlipped] = useState(false), field = useRef<HTMLInputElement>(null), next = useRef<HTMLButtonElement>(null);
  const found = picked.includes(s.bad), last = picked.at(-1), counted = useRef(false);
  useEffect(() => { if (found) field.current?.focus({ preventScroll: true }); }, [found]); useEffect(() => { if (end) next.current?.focus({ preventScroll: true }); }, [end]);
  const count = (right: boolean, helped = false, said?: string) => { if (counted.current) return; counted.current = true; set({ ...d, seed: (Math.imul(now.seed, 1103515245) + 12345) >>> 0, tried: d.tried + 1, found: d.found + (right ? 1 : 0) }); proof({ right, kind: 'use', said: said || undefined, cause: right ? undefined : s.mistake, helped: helped || undefined }); };
  const fresh = (kind = d.kind, seed = d.seed) => { setNow({ kind, seed }); setPicked([]); setFix(''); setTell(''); setEnd(null); setSlipped(false); counted.current = false; };
  const point = (i: number) => { if (found || i < 1 || picked.includes(i)) return; setPicked([...picked, i]); };
  const judge = () => {
    const ok = fixes(fix, s); if (ok === null) { setTell(fix.trim() ? t('I can’t read that line. Write it the way the lines above are written.') : ''); return; }
    if (ok) { count(picked.length === 1 && !slipped, false, fix.trim()); setEnd('fixed'); setTell(''); } else { setSlipped(true); setTell(t('That doesn’t follow from the line above either. Do that one step again, slowly.')); }
  };
  const show = () => { count(false, true); setEnd('shown'); setTell(''); };
  const chooser = <label className="w-pick"><span className="away">{t('What the examples are about')}</span><select value={d.kind} onChange={(e) => { const kind = e.target.value, seed = 1 + Math.floor(Math.random() * 1e9); set({ ...d, kind, seed }); fresh(kind, seed); }}><option value="any">{t('Anything')}</option>{[...new Set(spotKinds.map((k) => k.field()))].map((f) => <optgroup key={f} label={f}>{spotKinds.filter((k) => k.field() === f).map((k) => <option key={k.id} value={k.id}>{k.name()}</option>)}</optgroup>)}</select></label>;
  return <div className="w w-spot">
    <header className="w-head"><p className="soft">{t('One line is wrong. The lines under it follow from it.')}</p>{chooser}</header>
    <div className="w-q"><Said text={s.ask} /></div>
    <ol className="w-lines" aria-label={t('The solution')}>{s.lines.map((l, i) => { const state = i === s.bad && (found || end) ? 'off' : picked.includes(i) ? 'fine' : ''; return <li key={i} className={state}>{i && !found && !end ? <button aria-disabled={picked.includes(i) || undefined} aria-label={t('Line {n}: {line}. This one is wrong', { n: i + 1, line: l })} onClick={() => point(i)}><Said text={l} /></button> : <div><Said text={l} /></div>}{state && <span className="w-tag">{state === 'off' ? t('Wrong') : i < s.bad ? t('Right') : t('Follows')}</span>}</li>; })}</ol>
    <div aria-live="polite">
      {!found && !end && <p className="w-tell">{last === undefined ? t('Press the line where it goes wrong.') : last < s.bad ? t('That line is right. It goes wrong further down.') : t('That line follows from the one above it. It went wrong earlier.')}</p>}
      {end && <div className={`w-verdict${end === 'fixed' ? ' good' : ''}`}><strong>{end === 'fixed' ? (picked.length === 1 && !slipped ? t('Right') : t('Right now')) : t('This is what it should say')}</strong><p><Said text={s.mistake.says} /></p></div>}
      {end && <ol className="w-steps">{s.rest.map((l, i) => <li key={i} className={i === s.rest.length - 1 ? 'last' : ''}><Said text={l} /></li>)}</ol>}
    </div>
    {found && !end && <><div className="w-in"><input ref={field} value={fix} aria-label={t('What this line should say')} placeholder={t('What should this line say?')} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go" onChange={(e) => { setFix(e.target.value); setTell(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); judge(); } }} /></div>{tell && <p className="w-tell" role="status">{tell}</p>}</>}
    <div className="tool-row"><span className="soft">{d.tried > 0 && t('{right} of {all} found and put right', { right: d.found, all: d.tried })}</span>{end ? <button ref={next} className="btn small" onClick={() => fresh()}>{t('Give me another')}</button> : <><button className="btn clear small" onClick={show}>{t('Show me')}</button>{found && <button className="btn small" disabled={!fix.trim()} onClick={judge}>{t('Check')}</button>}</>}</div>
  </div>;
};
