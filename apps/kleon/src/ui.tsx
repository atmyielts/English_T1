// The small shared parts: buttons, fields, dialogs, loading and errors. The outer pages and
// the workspace use the same parts; only their stylesheet differs.
import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from 'react';
import { ApiError, api } from './api.ts';
import { useSpeak } from './i18n/index.ts';
import { Link } from './router.tsx';
import type { Locale, Words } from './types.ts';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');
export const LOCALES: readonly Locale[] = ['uz', 'ru', 'en'];
/** Today in Tashkent, as a date field wants it. */
export const today = (plus = 0) => new Date(Date.now() + 5 * 3_600_000 + plus * 86_400_000).toISOString().slice(0, 10);

// ---------- Buttons ----------
const Arrow = () => <span className="arrow" aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16"><path d="M4 16 16 4M7 4h9v9" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg></span>;
type Tone = 'main' | 'plain' | 'quiet' | 'danger';
export function Button({ tone = 'plain', arrow, small, className, children, ...rest }: { tone?: Tone; arrow?: boolean; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={cx('btn', tone, small && 'small', arrow && 'go', className)}>{arrow ? <span className="lbl">{children}</span> : children}{arrow && <Arrow/>}</button>;
}
export function Go({ to, tone = 'plain', arrow, small, className, children }: { to: string; tone?: Tone; arrow?: boolean; small?: boolean; className?: string; children: ReactNode }) {
  return <Link to={to} className={cx('btn', tone, small && 'small', arrow && 'go', className)}>{arrow ? <span className="lbl">{children}</span> : children}{arrow && <Arrow/>}</Link>;
}
export const Tag = ({ tone, children }: { tone?: 'good' | 'warn' | 'bad' | 'accent' | 'dark'; children: ReactNode }) => <span className={cx('tag', tone)}>{children}</span>;

export function Copy({ text, label }: { text: string; label?: string }) {
  const { t } = useSpeak(), [done, setDone] = useState(false);
  return <Button small onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => prompt(t('ui.copyYourself'), text))}><span aria-live="polite">{done ? t('ui.copied') : label ?? t('ui.copy')}</span></Button>;
}

// ---------- Loading and acting ----------
export interface Loaded<T> { data: T | null; error: string; reload: () => Promise<void>; set: (data: T) => void }
/** Reads one address and reads it again on request, keeping the old answer on screen meanwhile. */
export function useLoad<T>(path: string | null, options: { auth?: boolean } = {}): Loaded<T> {
  const { problem } = useSpeak(), [data, set] = useState<T | null>(null), [error, setError] = useState(''), latest = useRef(path);
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const answer = await api<T>(path, { auth: options.auth });
      if (latest.current === path) { set(answer); setError(''); }
    } catch (cause) { if (latest.current === path) setError(problem(cause)); }
  }, [path]);
  useEffect(() => { latest.current = path; set(null); setError(''); void reload(); }, [reload]);
  return { data, error, reload, set };
}
export function Wait({ of, children }: { of: Pick<Loaded<unknown>, 'data' | 'error' | 'reload'>; children?: ReactNode }) {
  const { t } = useSpeak();
  if (of.error && !of.data) return <div className="note bad" role="alert"><p>{of.error}</p><Button small onClick={() => void of.reload()}>{t('ui.again')}</Button></div>;
  return of.data ? <>{children}</> : <p className="loading" role="status">{t('ui.loading')}</p>;
}

export interface Acting { busy: boolean; error: string; field: string | undefined; run: (work: () => Promise<unknown>) => Promise<boolean>; clear: () => void }
/** One action at a time: remembers that it runs, and what went wrong. */
export function useAct(): Acting {
  const { problem } = useSpeak(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [field, setField] = useState<string>(), running = useRef(false);
  const clear = useCallback(() => { setError(''); setField(undefined); }, []);
  const run = useCallback(async (work: () => Promise<unknown>) => {
    if (running.current) return false;
    running.current = true; setBusy(true); clear();
    try { await work(); return true; } catch (cause) {
      setError(problem(cause)); setField(cause instanceof ApiError ? cause.field : undefined);
      return false;
    } finally { running.current = false; setBusy(false); }
  }, [problem]);
  return { busy, error, field, run, clear };
}
export const Trouble = ({ act }: { act: Pick<Acting, 'error'> }) => act.error ? <p className="note bad" role="alert">{act.error}</p> : null;

// ---------- Forms ----------
const FormContext = createContext<{ field?: string; error?: string }>({});
export function Form({ act, onSubmit, children, className }: { act: Acting; onSubmit: () => Promise<unknown>; children: ReactNode; className?: string }) {
  return <FormContext.Provider value={{ field: act.field, error: act.error }}>
    <form className={cx('form', className)} onSubmit={(event: FormEvent) => { event.preventDefault(); event.stopPropagation(); void act.run(onSubmit); }}>{children}<Trouble act={act}/></form>
  </FormContext.Provider>;
}
/** A label with its control; `name` is the server's name for it, so its errors land here. */
export function Field({ label, hint, name, children, wide }: { label: string; hint?: ReactNode; name?: string; children: ReactNode; wide?: boolean }) {
  const { field } = useContext(FormContext), wrong = Boolean(name && field && (field === name || field.startsWith(`${name}.`) || field.startsWith(`${name}[`)));
  return <label className={cx('field', wide && 'wide', wrong && 'wrong')}><span className="label">{label}</span>{children}{hint && <span className="hint">{hint}</span>}</label>;
}
interface InputProps { label: string; value: string; set: (value: string) => void; hint?: ReactNode; name?: string; type?: string; required?: boolean; min?: string | number; max?: string | number; placeholder?: string; autoComplete?: string; wide?: boolean; long?: boolean | number; inputMode?: 'numeric' | 'decimal' | 'tel' | 'email'; list?: string; readOnly?: boolean }
export function Input({ label, value, set, hint, name, wide, long, ...rest }: InputProps) {
  return <Field label={label} hint={hint} name={name} wide={wide || Boolean(long)}>
    {long ? <textarea rows={long === true ? 4 : long} value={value} onChange={(event) => set(event.target.value)} required={rest.required} placeholder={rest.placeholder}/> : <input {...rest} value={value} onChange={(event) => set(event.target.value)}/>}
  </Field>;
}
export function Choose<T extends string>({ label, value, set, options, hint, name, empty, wide }: { label: string; value: T | ''; set: (value: T) => void; options: readonly (readonly [T, string])[]; hint?: ReactNode; name?: string; empty?: string; wide?: boolean }) {
  return <Field label={label} hint={hint} name={name} wide={wide}><select value={value} onChange={(event) => set(event.target.value as T)}>
    {empty !== undefined && <option value="">{empty}</option>}{options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
  </select></Field>;
}
export const Tick = ({ checked, set, children }: { checked: boolean; set: (value: boolean) => void; children: ReactNode }) =>
  <label className="tick"><input type="checkbox" checked={checked} onChange={(event) => set(event.target.checked)}/><span>{children}</span></label>;

/** The same text in three languages, one at a time, with a dot on those already written. */
export function WordsInput({ label, value, set, long, hint, name }: { label: string; value: Words | undefined; set: (value: Words) => void; long?: boolean | number; hint?: ReactNode; name?: string }) {
  const { code, locale } = useSpeak(), { field } = useContext(FormContext), [tab, setTab] = useState<Locale>(() => value?.[locale] || !value || !Object.keys(value).length ? locale : LOCALES.find((entry) => value[entry]) ?? locale), id = useId();
  const change = (text: string) => { const next = { ...value }; if (text) next[tab] = text; else delete next[tab]; set(next); };
  const wrong = Boolean(name && field && (field === name || field.startsWith(`${name}.`)));
  return <div className={cx('field wide words', wrong && 'wrong')}>
    <div className="words-top"><label className="label" htmlFor={id}>{label}</label><div role="group" aria-label={label} className="words-tabs">{LOCALES.map((entry) => <button type="button" key={entry} aria-pressed={entry === tab} aria-label={code('lang', entry)} className={cx(Boolean(value?.[entry]) && 'has')} onClick={() => setTab(entry)}>{entry.toUpperCase()}</button>)}</div></div>
    {long ? <textarea id={id} lang={tab} rows={long === true ? 4 : long} value={value?.[tab] ?? ''} onChange={(event) => change(event.target.value)}/> : <input id={id} lang={tab} value={value?.[tab] ?? ''} onChange={(event) => change(event.target.value)}/>}
    {hint && <span className="hint">{hint}</span>}
  </div>;
}
export function WeekDays({ value, set, label }: { value: number[]; set: (value: number[]) => void; label: string }) {
  const { code } = useSpeak();
  return <fieldset className="field wide days"><legend className="label">{label}</legend><div>{[1, 2, 3, 4, 5, 6, 7].map((day) => <label key={day}><input type="checkbox" checked={value.includes(day)} onChange={(event) => set(event.target.checked ? [...value, day].sort() : value.filter((entry) => entry !== day))}/><span>{code('weekday', String(day))}</span></label>)}</div></fieldset>;
}

// ---------- Dialog ----------
/** A native modal. Forms inside close it themselves once their work is saved. */
export function Dialog({ title, close, children, wide }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useSpeak(), ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className={cx('dialog', wide && 'wide')} aria-labelledby={id} onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); close(); }}>
    <header><h1 id={id}>{title}</h1><button type="button" className="close" aria-label={t('ui.close')} onClick={close}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg></button></header>
    {children}
  </dialog>;
}
/** The whole screen, over everything: a lesson or a test exactly as applicants meet it. */
export function Stage({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="takeover" aria-label={title} onCancel={(event) => { if (event.target !== ref.current) return; event.preventDefault(); close(); }}>{children}</dialog>;
}
/** Back to the top of whatever scrolls now: the page, or the stage over it. */
export const toTop = () => (document.querySelector('dialog.takeover[open]') ?? window).scrollTo({ top: 0, behavior: 'instant' });
export const Actions = ({ children }: { children: ReactNode }) => <div className="actions">{children}</div>;

/** A step that cannot be undone: the safe button comes first and has the focus. */
export function Confirm({ title, text, yes, act, close, run }: { title: string; text: ReactNode; yes: string; act: Acting; close: () => void; run: () => Promise<unknown> }) {
  const { t } = useSpeak();
  return <Dialog title={title} close={close}><p>{text}</p><Trouble act={act}/><Actions><Button autoFocus onClick={close}>{t('ui.cancel')}</Button><Button tone="danger" disabled={act.busy} onClick={() => void act.run(run).then((ok) => { if (ok) close(); })}>{yes}</Button></Actions></Dialog>;
}

export function Tabs<T extends string>({ label, value, set, items }: { label: string; value: T; set: (value: T) => void; items: readonly (readonly [T, string, number?])[] }) {
  const box = useRef<HTMLDivElement>(null);
  // On a phone the row scrolls sideways: the chosen one is always in view.
  useEffect(() => { const row = box.current, one = row?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (row && one) row.scrollLeft = one.offsetLeft - (row.clientWidth - one.offsetWidth) / 2; }, [value, items.length]);
  return <div ref={box} className="tabs" role="group" aria-label={label}>{items.map(([id, text, count]) => <button type="button" key={id} aria-pressed={id === value} onClick={() => set(id)}>{text}{count ? <b>{count}</b> : null}</button>)}</div>;
}
/** What to do when there is nothing here yet. */
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
/** A company's longer text: "## " starts a heading, "- " a list line, **this** is bold. Never HTML. */
export function Rich({ text }: { text: string }) {
  const bold = (line: string) => line.split(/\*\*(.+?)\*\*/g).map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part);
  return <div className="prose rich">{text.split(/\n{2,}/).flatMap((part, index) => {
    const out: ReactNode[] = [], lines = part.split('\n'), key = (at: number) => `${index}-${at}`;
    for (let at = 0; at < lines.length; at++) {
      if (lines[at].startsWith('## ')) out.push(<h3 key={key(at)}>{lines[at].slice(3)}</h3>);
      else if (/^[-•] /.test(lines[at])) { const rows: string[] = []; const from = at; for (; at < lines.length && /^[-•] /.test(lines[at]); at++) rows.push(lines[at].slice(2)); at--; out.push(<ul key={key(from)} className="dots">{rows.map((row, line) => <li key={line}>{bold(row)}</li>)}</ul>); }
      else { const from = at, rows: string[] = []; for (; at < lines.length && !/^(## |[-•] )/.test(lines[at]); at++) rows.push(lines[at]); at--; if (rows.join('').trim()) out.push(<p key={key(from)}>{bold(rows.join('\n'))}</p>); }
    }
    return out;
  })}</div>;
}
/** A company's multi-line text with its line breaks, never as HTML. */
export const Prose = ({ text }: { text: string }) => <div className="prose">{text.split(/\n{2,}/).map((part, index) => <p key={index}>{part}</p>)}</div>;
