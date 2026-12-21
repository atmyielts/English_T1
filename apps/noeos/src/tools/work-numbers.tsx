import { useMemo, useState } from 'react';
import { many, t } from '../say';
import { Grow } from '../parts';
import type { ToolView } from './types';
import { useWide } from './work-ask';
import { bins, describe, fit, neat, readTable, type Comma } from './work-stats';

type Data = { text: string; comma?: Comma; /** Places in the list that were taken out by hand. */ out: number[]; guess: number | null; shown: boolean };
const HOURS = 'Hours\tScore\n1\t48\n2\t55\n2.5\t53\n3\t61\n4\t60\n4.5\t68\n5\t71\n6\t70\n6.5\t79\n7\t77\n8\t86\n9\t41';
export const makeNumbers = (): Data => ({ text: HOURS, out: [], guess: null, shown: false });
/** Four figures are enough to read, and a true minus sign. */
const n = (x: number) => { const a = Math.abs(x), r = a >= 1000 ? Math.round(x * 10) / 10 : Number(x.toPrecision(4)); return String(r).replace('-', '−'); };

function One({ v, name, out, toggle, guess, shown }: { v: number[]; name: string; out: number[]; toggle: (i: number) => void; guess: number; shown: boolean }) {
  const [box, w] = useWide<HTMLDivElement>(), left = v.filter((_, i) => !out.includes(i)), s = describe(left), all = describe(v), b = bins(left), lo = Math.min(all.min, b.from), hi = Math.max(all.max, b.from + b.step * b.count.length), ax = neat(lo, hi, w < 420 ? 4 : 8), a = Math.min(lo, ax.marks[0]), z = Math.max(hi, ax.marks.at(-1)!), P = 14, X = (x: number) => P + ((x - a) / (z - a || 1)) * (w - P * 2), H = 150, top = Math.max(...b.count);
  // Equal values stand on top of each other, so nothing is hidden behind something else.
  const heap: Record<number, number> = {}, dots = v.map((x) => { const k = Math.round(X(x) / 9); heap[k] = (heap[k] ?? 0) + 1; return heap[k] - 1; }), high = Math.min(8, Math.max(...Object.values(heap))), D = 34 + high * 11;
  return <div className="w-chart" ref={box}><svg width={w} height={(shown ? H : 0) + D + 26} role="img" aria-label={shown ? t('{name}: {count} between {min} and {max}', { name: name || t('Numbers'), count: many(v.length, 'number', 'numbers'), min: n(all.min), max: n(all.max) }) : t('Your numbers as dots on a line')}>
    {shown && b.count.map((c, i) => c > 0 && <g key={i}><rect x={X(b.from + i * b.step) + 1} width={Math.max(2, X(b.from + (i + 1) * b.step) - X(b.from + i * b.step) - 2)} y={H - (c / top) * (H - 26)} height={(c / top) * (H - 26)} rx="5" className="bar" /><text x={X(b.from + (i + .5) * b.step)} y={H - (c / top) * (H - 26) - 7} textAnchor="middle">{c}</text></g>)}
    <g transform={`translate(0 ${shown ? H : 0})`}><path className="axis" d={`M${P} ${D}H${w - P}`} />{ax.marks.map((m) => <text key={m} x={X(m)} y={D + 19} textAnchor="middle" className="soft">{n(m)}</text>)}
      {v.map((x, i) => <circle key={i} cx={X(x)} cy={D - 9 - Math.min(dots[i], 7) * 11} r="5" className={out.includes(i) ? 'gone' : shown && all.far.includes(i) ? 'far' : 'dot'} />)}
      {!shown && <path className="guess" d={`M${X(guess)} 8V${D}`} />}{shown && <><path className="mean" d={`M${X(s.mean)} 8V${D}`} /><path className="mid" d={`M${X(s.median)} 8V${D}`} /></>}</g>
  </svg>
    {shown && <><ul className="w-key"><li><i className="mean" />{t('Average {n}', { n: n(s.mean) })}</li><li><i className="mid" />{t('Middle {n}', { n: n(s.median) })}</li></ul>
      <dl className="w-facts">{[[t('How many'), String(s.n)], [t('Average'), n(s.mean)], [t('Middle (median)'), n(s.median)], [t('Usual distance from the average'), n(s.sd)], [t('Middle half'), t('{a} to {b}', { a: n(s.q1), b: n(s.q3) })], [t('From, to'), t('{a} to {b}', { a: n(s.min), b: n(s.max) })]].map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>
      {all.far.length ? <div className="w-far"><p>{t('Far from the rest. Leave one out and watch the average move while the middle hardly does.')}</p><div>{[...new Set(all.far)].slice(0, 12).map((i) => <button key={i} className="w-chip" aria-pressed={out.includes(i)} onClick={() => toggle(i)}>{out.includes(i) ? t('{n}, left out', { n: n(v[i]) }) : n(v[i])}</button>)}</div></div> : <p className="soft">{t('Nothing lies unusually far from the rest.')}</p>}</>}
  </div>;
}

function Two({ x, y, names, out, toggle, shown }: { x: number[]; y: number[]; names: [string, string]; out: number[]; toggle: (i: number) => void; shown: boolean }) {
  const [box, w] = useWide<HTMLDivElement>(), h = Math.round(Math.min(360, w * .72)), keep = x.map((_, i) => i).filter((i) => !out.includes(i)), f = fit(keep.map((i) => x[i]), keep.map((i) => y[i])), old = out.length ? fit(x, y) : null, xa = neat(Math.min(...x), Math.max(...x), w < 420 ? 4 : 7), ya = neat(Math.min(...y), Math.max(...y), 5), L = 14 + Math.max(...ya.marks.map((m) => n(m).length)) * 8, B = 26, [x0, x1] = [xa.marks[0], xa.marks.at(-1)!], [y0, y1] = [ya.marks[0], ya.marks.at(-1)!], X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (w - L - 12), Y = (v: number) => 10 + (1 - (v - y0) / (y1 - y0 || 1)) * (h - B - 10);
  const line = (g: { slope: number; start: number }) => { const at = (v: number) => g.slope * v + g.start, ends = [x0, x1, ...(g.slope ? [(y0 - g.start) / g.slope, (y1 - g.start) / g.slope] : [])].filter((v) => v >= x0 - 1e-9 && v <= x1 + 1e-9 && at(v) >= y0 - 1e-6 * (y1 - y0) && at(v) <= y1 + 1e-6 * (y1 - y0)).sort((a, b) => a - b); return ends.length > 1 ? `M${X(ends[0])} ${Y(at(ends[0]))}L${X(ends.at(-1)!)} ${Y(at(ends.at(-1)!))}` : ''; };
  // Points that lie more than two and a half usual misses from the line are offered for leaving out.
  const g = fit(x, y), miss = g ? x.map((v, i) => y[i] - g.slope * v - g.start) : [], sd = Math.sqrt(miss.reduce((a, m) => a + m * m, 0) / Math.max(1, x.length - 2)), far = shown && sd > 0 ? miss.map((m, i) => (Math.abs(m) > 2.2 * sd ? i : -1)).filter((i) => i >= 0) : [], [a, b] = [names[0] || t('first column'), names[1] || t('second column')];
  return <div className="w-chart" ref={box}><p className="soft">{t('Up: {name}', { name: b })}</p><svg width={w} height={h} role="img" aria-label={t('{count}, with {a} across and {b} up', { count: many(x.length, 'point', 'points'), a, b })}>
    {ya.marks.map((m) => <g key={m}><path className="grid" d={`M${L} ${Y(m)}H${w - 12}`} /><text x={L - 8} y={Y(m) + 4} textAnchor="end" className="soft">{n(m)}</text></g>)}{xa.marks.map((m) => <text key={m} x={X(m)} y={h - 6} textAnchor="middle" className="soft">{n(m)}</text>)}
    {shown && old && <path className="was" d={line(old)} />}{shown && f && <path className="fit" d={line(f)} />}
    {x.map((v, i) => <circle key={i} cx={X(v)} cy={Y(y[i])} r="5.5" className={out.includes(i) ? 'gone' : far.includes(i) ? 'far' : 'dot'} />)}
  </svg><p className="soft w-across">{t('Across: {name}', { name: a })}</p>
    {shown && (f ? <><dl className="w-facts"><div><dt>{t('Together (r)')}</dt><dd>{n(Math.round(f.r * 100) / 100)}</dd></div><div><dt>{t('Line')}</dt><dd>{`y = ${n(f.slope)}x ${f.start < 0 ? '−' : '+'} ${n(Math.abs(f.start))}`}</dd></div></dl>
      <p>{Math.abs(f.r) < .2 ? t('Knowing {a} tells you almost nothing about {b} here.', { a, b }) : t('One more in {a} goes with about {change} in {b}.', { a, b, change: f.slope < 0 ? t('{n} less', { n: n(Math.abs(f.slope)) }) : t('{n} more', { n: n(f.slope) }) })} {Math.abs(f.r) >= .2 && t('That they move together doesn’t prove that one causes the other.')}</p>
      {far.length > 0 && <div className="w-far"><p>{t('Far from the line. Leave a point out and see how much it was pulling.')}</p><div>{far.slice(0, 12).map((i) => <button key={i} className="w-chip" aria-pressed={out.includes(i)} onClick={() => toggle(i)}>{out.includes(i) ? t('({x}, {y}), left out', { x: n(x[i]), y: n(y[i]) }) : `(${n(x[i])}, ${n(y[i])})`}</button>)}</div></div>}</> : <p>{t('All values across are the same, so there is no line to draw.')}</p>)}
  </div>;
}

export const NumbersView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, s = useMemo(() => readTable(d.text, d.comma), [d.text, d.comma]), [edit, setEdit] = useState(!d.text.trim()), [x, y] = s.cols, pair = !!y, few = !x || x.length < 3 || x.length > 5000, lo = x ? Math.min(...x) : 0, hi = x ? Math.max(...x) : 1, step = neat(lo, hi, 60).step;
  const real = few ? 0 : pair ? Math.round((fit(x, y)?.r ?? 0) * 100) / 100 : describe(x).mean, g = d.guess ?? (pair ? 0 : Math.round((lo + hi) / 2 / step) * step), close = pair ? Math.abs(g - real) <= .15 : Math.abs(g - real) <= (hi - lo) * .05, near = pair ? Math.abs(g - real) <= .35 && (Math.abs(real) < .2 || g * real > 0) : Math.abs(g - real) <= (hi - lo) * .12;
  const look = () => { set({ ...d, guess: g, shown: true, out: [] }); proof({ right: close, kind: 'use', said: pair ? t('I guessed r = {guess}, and it is {real}', { guess: n(g), real: n(real) }) : t('I guessed an average of {guess}, and it is {real}', { guess: n(g), real: n(real) }) }); };
  const fresh = (c: Partial<Data>) => set({ ...d, out: [], guess: null, shown: false, ...c }), toggle = (i: number) => { const out = d.out.includes(i) ? d.out.filter((o) => o !== i) : [...d.out, i]; if (x.length - out.length >= 3) set({ ...d, out }); };
  return <div className="w w-numbers">
    {(edit || few) && <><div className="w-paste"><Grow value={d.text} aria-label={t('Numbers')} placeholder={t('Paste one or two columns from a table, or type numbers')} spellCheck={false} onText={(text) => fresh({ text, comma: undefined })} /></div>
      <p className="soft" aria-live="polite">{!d.text.trim() ? t('Names at the top are fine.') : few ? (x && x.length > 5000 ? t('That is more than 5000 rows. Take a part of them.') : t('I need at least three numbers.')) : `${pair ? t('Two columns, {rows}.', { rows: many(x.length, 'row', 'rows') }) : t('One column, {rows}.', { rows: many(x.length, 'number', 'numbers') })}${s.skipped ? ` ${t('{rows} without a number left out.', { rows: many(s.skipped, 'row', 'rows') })}` : ''}`}</p>
      {s.unsure && <div className="tool-row"><button className="btn pale small" onClick={() => fresh({ comma: d.comma === 'one' ? 'two' : 'one' })}>{d.comma === 'one' ? t('The comma separates two columns') : t('The comma is a decimal point')}</button></div>}</>}
    {!few && !edit && <>{pair ? <Two x={x} y={y} names={[s.names[0], s.names[1]]} out={d.out} toggle={toggle} shown={d.shown} /> : <One v={x} name={s.names[0]} out={d.out} toggle={toggle} guess={g} shown={d.shown} />}
      {!d.shown ? <div className="w-first"><label><span><strong>{pair ? t('Guess first: how closely do they move together?') : t('Guess first: where is the average?')}</strong><output className="w-now">{n(g)}</output></span><input type="range" min={pair ? -1 : lo} max={pair ? 1 : hi} step={pair ? .05 : step} value={g} aria-valuetext={n(g)} onChange={(e) => set({ ...d, guess: Number(e.target.value) })} /></label><div className="w-ends" aria-hidden="true">{pair ? <><span>{t('−1, opposite ways')}</span><span>{t('0, no link')}</span><span>{t('1, together')}</span></> : null}</div></div>
        : <div className={`w-verdict${close ? ' good' : ''}`} aria-live="polite"><p>{(() => { const v = { guess: n(g), real: n(real) }; return pair ? (close ? t('You guessed {guess}, and r is {real}. Good eye.', v) : near ? t('You guessed {guess}, and r is {real}. Not far.', v) : t('You guessed {guess}, and r is {real}. See what pulls it there.', v)) : close ? t('You guessed {guess}, and the average is {real}. Good eye.', v) : near ? t('You guessed {guess}, and the average is {real}. Not far.', v) : t('You guessed {guess}, and the average is {real}. See what pulls it there.', v); })()}</p></div>}</>}
    <div className="tool-row">{!few && <button className="btn clear small" onClick={() => setEdit(!edit)}>{edit ? t('Close the numbers') : t('Change the numbers')}</button>}{!few && !edit && !d.shown && <button className="btn small" onClick={look}>{t('Show me')}</button>}{few && !d.text.trim() && <button className="btn pale small" onClick={() => fresh({ text: HOURS })}>{t('Use an example')}</button>}{!few && edit && <button className="btn small" onClick={() => setEdit(false)}>{t('Look at them')}</button>}</div>
  </div>;
};
