import { useMemo, useRef, useState } from 'react';
import { balance, count, elements, isBalanced, molarMass, parseFormula, pretty, written } from '../engine/chem';
import { t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';

type Data = { text: string; times: number[] };
/** From one step to several: the last ones can't be done by looking. */
const READY = ['H2 + O2 -> H2O', 'Mg + O2 -> MgO', 'CH4 + O2 -> CO2 + H2O', 'Fe + O2 -> Fe2O3', 'Al + HCl -> AlCl3 + H2', 'C3H8 + O2 -> CO2 + H2O', 'Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O', 'C2H6 + O2 -> CO2 + H2O', 'KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2'];
export const makeBalance = (): Data => ({ text: READY[2], times: [1, 1, 1, 1] });
const split = (text: string) => { const [l, r, more] = text.split(/\s*(?:<?[-=–—]+>|→|⇌|=)\s*/), side = (s = '') => s.split(/\s\+\s|\+(?=\s*[\dA-Z(])/).map((x) => x.trim().replace(/^\d+\s*(?=[A-Z(])/, '').replace(/\s*\((s|l|g|aq)\)$/, '')).filter(Boolean); return { left: side(l), right: side(r), whole: r !== undefined && more === undefined }; };
/** The shortest bar still has room for its number. */
const bar = (part: number) => `inset(0 ${part ? `calc((100% - 2rem) * ${1 - part})` : '100%'} 0 0 round 8px)`;
const small = (n: number) => String(Math.round(n * 100) / 100);

export const BalanceView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, { left, right, whole } = useMemo(() => split(d.text), [d.text]), all = [...left, ...right], odd = all.find((f) => !parseFormula(f)), ready = whole && left.length > 0 && right.length > 0 && !odd, answer = useMemo(() => (ready ? balance(left, right) : null), [d.text]), times = all.map((_, i) => d.times[i] ?? 1);
  const [told, setTold] = useState<{ ok: boolean; says: string } | null>(null), [edit, setEdit] = useState(false), seen = useRef(false), judged = useRef('');
  const a = ready ? count(left, times) : {}, b = ready ? count(right, times.slice(left.length)) : {}, names = [...new Set([...Object.keys(a), ...Object.keys(b)])], top = Math.max(1, ...names.map((e) => Math.max(a[e] ?? 0, b[e] ?? 0))), off = names.filter((e) => (a[e] ?? 0) !== (b[e] ?? 0)), lost = names.find((e) => !a[e] || !b[e]);
  const change = (i: number, n: number) => { set({ ...d, times: times.map((x, j) => (j === i ? Math.min(99, Math.max(1, n)) : x)) }); setTold(null); };
  const open = (text: string) => { set({ text, times: [] }); setTold(null); seen.current = false; judged.current = ''; setEdit(false); };
  const check = () => {
    const key = times.join(), ok = isBalanced(left, right, times), least = ok && answer?.join() === key;
    setTold(least ? { ok: true, says: t('Balanced. The same atoms are on both sides, and these are the smallest numbers.') } : ok ? { ok: false, says: t('Balanced, but every number can be divided. Use the smallest whole numbers.') } : { ok: false, says: off.length === 1 ? t('{element} isn’t the same on both sides yet: {a} on the left, {b} on the right.', { element: t(elements[off[0]].name), a: a[off[0]] ?? 0, b: b[off[0]] ?? 0 }) : t('Not yet. Start with an element that is in only one formula on each side. Leave the ones that stand alone, like O₂, for last.') });
    // The same numbers checked twice are one attempt.
    if (judged.current !== key) { judged.current = key; proof({ right: !!least, kind: 'use', said: written(left, right, times), helped: seen.current || undefined }); }
  };
  const show = () => { seen.current = true; if (answer) { judged.current = answer.join(); set({ ...d, times: answer }); setTold({ ok: false, says: t('These are the numbers. Try the next reaction on your own.') }); } };
  const mass = (from: number, side: string[]) => side.reduce((s, f, i) => s + (molarMass(f) ?? 0) * times[from + i], 0);
  const stepper = (f: string, i: number) => <li key={i}><div className="w-step"><button className="round" aria-label={t('One less {formula}', { formula: pretty(f) })} disabled={times[i] < 2} onClick={() => change(i, times[i] - 1)}>−</button><input inputMode="numeric" value={times[i]} aria-label={t('How many {formula}', { formula: pretty(f) })} onFocus={(e) => e.target.select()} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); change(i, n || 1); }} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); change(i, times[i] + (e.key === 'ArrowUp' ? 1 : -1)); } else if (e.key === 'Enter' && answer) check(); }} /><button className="round" aria-label={t('One more {formula}', { formula: pretty(f) })} onClick={() => change(i, times[i] + 1)}>+</button></div><strong>{pretty(f)}</strong><span className="soft">{t('{mass} g/mol', { mass: small(molarMass(f) ?? 0) })}</span></li>;
  return <div className="w w-balance">
    <div className="w-in"><input value={d.text} aria-label={t('Reaction')} placeholder="Fe + O2 -> Fe2O3" autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => { set({ text: e.target.value, times: [] }); setTold(null); seen.current = false; judged.current = ''; }} /></div>
    {!ready ? <p className="w-tell" aria-live="polite">{odd ? t('I don’t know “{formula}”. Capital letters matter: Co is cobalt, CO is carbon and oxygen.', { formula: odd }) : t('Write what goes in, an arrow, and what comes out: Fe + O2 -> Fe2O3')}</p> : <>
      <div className="w-react"><ul aria-label={t('What goes in')}>{left.map(stepper)}</ul><span className="w-arrow" aria-hidden="true"><Icon name="arrow" /></span><ul aria-label={t('What comes out')}>{right.map((f, i) => stepper(f, left.length + i))}</ul></div>
      <table className="w-atoms"><caption className="away">{t('Atoms on each side')}</caption><thead><tr><th scope="col" className="away">{t('Element')}</th><th scope="col">{t('On the left')}</th><th scope="col">{t('On the right')}</th></tr></thead><tbody>{names.map((e) => { const l = a[e] ?? 0, r = b[e] ?? 0; return <tr key={e} className={l === r ? 'same' : ''}><th scope="row"><b>{e}</b><span>{t(elements[e].name)}</span></th><td><i style={{ clipPath: bar(l / top) }} /><span>{l}</span></td><td><i style={{ clipPath: bar(r / top) }} /><span>{r}</span></td></tr>; })}</tbody><tfoot><tr><th scope="row">{t('Grams')}</th><td>{small(mass(0, left))}</td><td>{small(mass(left.length, right))}</td></tr></tfoot></table>
      <div aria-live="polite">{told ? <div className={`w-verdict${told.ok ? ' good' : ''}`}><p>{told.says}</p></div> : !answer && <p className="w-tell">{lost ? t('{element} is on one side only, so this can’t be balanced. Look at the formulas again.', { element: t(elements[lost].name) }) : t('No set of numbers balances this, or many different ones do. Look at the formulas again.')}</p>}</div></>}
    {edit && <ul className="w-ready">{READY.map((x) => <li key={x}><button onClick={() => open(x)}>{written(split(x).left, split(x).right)}</button></li>)}</ul>}
    <div className="tool-row"><button className="btn clear small" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? t('Close the list') : t('Other reactions')}</button>{told && !told.ok && answer && times.join() !== answer.join() && <button className="btn clear small" onClick={show}>{t('Show me')}</button>}<button className="btn small" disabled={!answer} onClick={check}>{t('Check')}</button></div>
  </div>;
};
