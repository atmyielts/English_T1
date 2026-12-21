import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { checkSteps, type StepVerdict } from '../engine/steps';
import { t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { Said } from './work-ask';
import { nextIdea } from './work-idea';

type Data = { lines: string[] };
export const makeMySteps = (): Data => ({ lines: ['5(x − 2) = 3x + 4', ''] });
const READY = ['5(x − 2) = 3x + 4', '2x/3 + 1 = x/2 + 4', '7 − 3x > 1', 'x² − 5x + 6 = 0', 'x² = 5x', '(x + 3)² − (x − 1)(x + 1)'];
const relation = (s: string) => /[=<>≤≥]/.test(s);
/** x stands alone against numbers: "x = 3", "x > 2", "x = 0 or x = 5". */
const alone = (s: string) => /^\s*[a-z]\s*(=|<|>|≤|≥|<=|>=)\s*[^a-z=<>]*(sqrt[^a-z=<>]*)?((or|and|или|yoki|;|,)\s*([a-z]\s*(=|<|>|≤|≥|<=|>=))?[^a-z=<>]*(sqrt[^a-z=<>]*)?)*$/i.test(s) || /no (real )?(solution|root)|нет решен|yechim/i.test(s);

export const MyStepsView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, L = d.lines, v = useMemo<StepVerdict[]>(() => checkSteps(L), [L]), box = useRef<HTMLOListElement>(null), [busy, setBusy] = useState(-1), [idea, setIdea] = useState(''), [end, setEnd] = useState<{ ok: boolean; says: string } | null>(null), [list, setList] = useState(false);
  // The first slip in this piece of work, and whether an idea was asked for: both belong to the attempt, even after it is put right.
  const slip = useRef<{ id: string; says: string }>(undefined), helped = useRef(false), told = useRef('');
  const judged = (i: number, l = L) => { const r = checkSteps(l)[i]; if (r && !r.ok && r.slip && !slip.current) slip.current = { id: r.slip, says: r.why ?? '' }; };
  // The change is drawn before the cursor moves, so a fast typist's next letter lands in the right line.
  const focus = (i: number, first?: () => void) => { if (first) flushSync(first); const e = box.current?.querySelectorAll('input')[i]; e?.focus(); e?.setSelectionRange(e.value.length, e.value.length); };
  const put = (lines: string[]) => { set({ ...d, lines }); setEnd(null); setIdea(''); };
  const type = (i: number, s: string) => { if (i === 0) { slip.current = undefined; helped.current = false; } put(L.map((x, n) => (n === i ? s : x))); setBusy(i); };
  const start = (s: string) => { slip.current = undefined; helped.current = false; told.current = ''; focus(1, () => { put([s, '']); setBusy(-1); setList(false); }); };
  const broken = v.findIndex((x, i) => !x.ok && i !== busy && L[i].trim()), last = L.reduce((a, l, i) => (l.trim() ? i : a), -1), written = L.filter((l) => l.trim()).length, next = broken < 0 && busy < 0 && last >= 0 && !alone(L[last]) ? nextIdea(L[last]) : null;
  const finish = () => {
    setBusy(-1); const bad = v.find((x, i) => !x.ok && L[i].trim());
    if (!bad && relation(L[0]) && !alone(L[last])) return setEnd({ ok: false, says: t('Every line is right so far, but it isn’t finished. The letter has to stand alone.') });
    if (bad && !bad.slip) return setEnd({ ok: false, says: t('There is a line I can’t read. Write it another way and check again.') });
    const says = bad ? t('Line {n} doesn’t follow from the one before it. Put it right, and go on from there.', { n: bad.line + 1 }) : slip.current ? t('Every line follows now. The slip was found and put right.') : relation(L[0]) ? t('Solved, and every line follows from the one before.') : t('Every line is equal to the one before. Nothing was lost on the way.');
    setEnd({ ok: !bad, says }); const key = L.join('\n'); if (told.current === key) return; told.current = key;
    proof({ right: !bad, kind: 'use', said: L.filter((l) => l.trim()).join('\n'), cause: bad ? { id: bad.slip!, says: bad.why ?? '' } : slip.current, helped: helped.current || (!bad && !!slip.current) || undefined });
  };
  return <div className="w w-mine">
    <ol className="w-rows" ref={box}>{L.map((l, i) => { const r = v[i], quiet = i === busy || !l.trim(), bad = !quiet && !r.ok; return <li key={i} className={bad ? 'off' : !quiet && i ? 'fine' : ''}>
      <input value={l} aria-label={i ? t('Line {n}', { n: i + 1 }) : t('The problem')} aria-invalid={bad || undefined} aria-describedby={bad ? `why-${i}` : undefined} placeholder={i ? (i === 1 ? t('Your next line') : i === L.length - 1 ? t('And then?') : '') : t('Write an equation or an expression')} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next"
        onChange={(e) => type(i, e.target.value)} onBlur={() => { if (busy === i) { setBusy(-1); judged(i); } }}
        onKeyDown={(e) => { const c = e.currentTarget; if (e.key === 'Enter') { e.preventDefault(); if (!l.trim()) return; setBusy(-1); judged(i); focus(i + 1, () => { if (L[i + 1] !== '') set({ ...d, lines: [...L.slice(0, i + 1), '', ...L.slice(i + 1)] }); }); } else if (e.key === 'Backspace' && !c.value && i && L.length > 2) { e.preventDefault(); focus(i - 1, () => { put(L.filter((_, n) => n !== i)); setBusy(-1); }); } else if (e.key === 'ArrowUp' && i) { e.preventDefault(); focus(i - 1); } else if (e.key === 'ArrowDown' && i < L.length - 1) { e.preventDefault(); focus(i + 1); } }} />
      <span className="w-tag">{!bad && !quiet && i ? <><Icon name="check" /><span className="away">{t('Follows')}</span></> : ''}</span>
      {bad && <p id={`why-${i}`}><b>{r.slip ? t('Look here.') : t('Can’t read this.')}</b> {i === broken || !r.slip ? <Said text={r.why ?? ''} /> : t('This line has its own slip. Put the one above right first.')}</p>}</li>; })}</ol>
    <p className="away" aria-live="polite">{broken >= 0 ? t('Line {n}: {why}', { n: broken + 1, why: v[broken].why ?? '' }) : last > 0 && busy < 0 ? t('Line {n} follows', { n: last + 1 }) : ''}</p>
    <div aria-live="polite">{idea && <p className="w-tell"><Said text={idea} /></p>}{end && <div className={`w-verdict${end.ok ? ' good' : ''}`}><p>{end.says}</p></div>}</div>
    {(list || !L[0].trim()) && <ul className="w-ready">{READY.map((x) => <li key={x}><button onClick={() => start(x)}>{x}</button></li>)}</ul>}
    <div className="tool-row"><button className="btn clear small" aria-expanded={list} onClick={() => setList(!list)}>{list ? t('Close the list') : t('Examples')}</button>{next && !idea && <button className="btn clear small" onClick={() => { helped.current = true; setIdea(next); }}>{t('Give me an idea')}</button>}<button className="btn small" disabled={written < 2} onClick={finish}>{t('That’s my answer')}</button></div>
  </div>;
};
