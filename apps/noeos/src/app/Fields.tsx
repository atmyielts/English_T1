// The small controls somebody shapes their own time and practice with.
import { useState } from 'react';
import { Icon } from '../parts';
import { t } from '../say';
import './focus.css';

/** A number to type or to step. What is typed counts at once, and nonsense goes back to what it was. */
export function Num({ value, min, max, step = 1, label, big, onValue }: { value: number; min: number; max: number; step?: number; label: string; big?: boolean; onValue: (n: number) => void }) {
  const [text, setText] = useState<string>(), fit = (n: number) => Math.min(max, Math.max(min, n)), by = (d: number) => { const s = value + d * step < step || (value < step && d < 0) ? 1 : step; onValue(fit(s === 1 ? value + d : d > 0 ? Math.floor(value / s) * s + s : Math.ceil(value / s) * s - s)); setText(undefined); };
  return <span className={`num${big ? ' big' : ''}`}><button className="round" aria-label={t('Less: {what}', { what: label })} disabled={value <= min} onClick={() => by(-1)}><Icon name="minus" /></button><input inputMode="numeric" aria-label={label} value={text ?? value} onFocus={(e) => e.target.select()} onChange={(e) => { const x = e.target.value.replace(/\D/g, '').slice(0, 4); setText(x); if (x && Number(x) >= min && Number(x) <= max) onValue(Number(x)); }} onBlur={() => { if (text) onValue(fit(Number(text))); setText(undefined); }} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); by(e.key === 'ArrowUp' ? 1 : -1); } if (e.key === 'Enter') e.currentTarget.blur(); }} /><button className="round" aria-label={t('More: {what}', { what: label })} disabled={value >= max} onClick={() => by(1)}><Icon name="plus" /></button></span>;
}
export const Switch = ({ on, label, says: more, onTurn }: { on: boolean; label: string; says?: string; onTurn: (on: boolean) => void }) => <button className="switch" role="switch" aria-checked={on} onClick={() => onTurn(!on)}><span>{label}{more && <small>{more}</small>}</span><i><b /></i></button>;
export function Pick<T extends string | number>({ label, value, all, onPick }: { label: string; value: T; all: (readonly [T, string])[]; onPick: (x: T) => void }) { return <div className="seg" role="group" aria-label={label}>{all.map(([k, name]) => <button key={k} aria-pressed={k === value} onClick={() => onPick(k)}>{name}</button>)}</div>; }
