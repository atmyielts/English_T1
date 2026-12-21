import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { t } from '../say';
import { Grow, Icon } from '../parts';
import type { ToolView } from './types';
import { tasks, type Task } from './work-katas';
import { runTests, type Ran, type Test } from './work-run';

type Data = { task: string; /** What was written for each task. */ code: Record<string, string>; /** Tasks solved: alone, or after looking. */ done: Record<string, 'alone' | 'looked'>; own?: Task };
export const makeKata = (): Data => ({ task: 'vowels', code: {}, done: {} });
const blank = (): Task => ({ id: 'own', name: '', ask: '', start: 'function double(n) {\n  \n}', tests: [{ call: 'double(4)', want: '8' }] });

/** A field for code: Tab puts two spaces in, Escape and then Tab leaves it, Enter keeps the indent. */
export function CodeField({ value, onText, onRun, label, short }: { value: string; onText: (s: string) => void; onRun?: () => void; label: string; short?: boolean }) {
  const free = useRef(false);
  const swap = (e: HTMLTextAreaElement, put: string, back = 0) => { const a = e.selectionStart, b = e.selectionEnd; flushSync(() => onText(value.slice(0, a) + put + value.slice(b))); e.setSelectionRange(a + put.length - back, a + put.length - back); };
  return <Grow className={`w-code${short ? ' short' : ''}`} aria-label={label} title={t('Press Escape, then Tab, to leave this field')} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" value={value} onText={onText} onBlur={() => { free.current = false; }} onKeyDown={(e) => {
    const c = e.currentTarget, a = c.selectionStart;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun?.(); } else if (e.key === 'Escape') { free.current = true; return; }
    else if (e.key === 'Tab' && !free.current) { e.preventDefault(); const from = value.lastIndexOf('\n', a - 1) + 1; if (e.shiftKey) { const n = /^ {0,2}/.exec(value.slice(from))![0].length; if (n) { flushSync(() => onText(value.slice(0, from) + value.slice(from + n))); c.setSelectionRange(Math.max(from, a - n), Math.max(from, a - n)); } } else swap(c, '  '); }
    else if (e.key === 'Enter' && !e.shiftKey) { const row = value.slice(value.lastIndexOf('\n', a - 1) + 1, a), pad = /^\s*/.exec(row)![0], deep = /[{([]\s*$/.test(row); if (pad || deep) { e.preventDefault(); const shut = deep && /^[})\]]/.test(value.slice(c.selectionEnd)), more = `\n${pad}${deep ? '  ' : ''}`; swap(c, shut ? `${more}\n${pad}` : more, shut ? pad.length + 1 : 0); } }
    free.current = false;
  }} />;
}

export const KataView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, all = useMemo(tasks, []), task = d.task === 'own' ? d.own ?? blank() : all.find((x) => x.id === d.task) ?? all[0], code = d.code[task.id] ?? task.start, [ran, setRan] = useState<Ran | null>(null), [busy, setBusy] = useState(false), [way, setWay] = useState(false), [list, setList] = useState(false), [edit, setEdit] = useState(d.task === 'own' && !d.own?.ask), stop = useRef<() => void>(undefined), live = useRef(d); live.current = d;
  useEffect(() => () => stop.current?.(), []);
  const open = (id: string) => { stop.current?.(); setBusy(false); setRan(null); setWay(false); setList(false); set({ ...d, task: id, ...(id === 'own' && !d.own ? { own: blank() } : {}) }); setEdit(id === 'own' && !d.own?.ask); };
  const write = (s: string) => { set({ ...d, code: { ...d.code, [task.id]: s } }); };
  const own = (c: Partial<Task>) => { set({ ...d, own: { ...task, ...c }, done: { ...d.done, own: undefined } }); setRan(null); }, tests = (l: Test[]) => own({ tests: l });
  const run = () => { if (busy) return; stop.current?.(); setBusy(true); const now = task.id; stop.current = runTests(code, task.tests, (r) => { setBusy(false); setRan(r); const c = live.current; if (c.task === now && r.results.length && r.results.every((x) => x?.ok) && !c.done[now]) { set({ ...c, done: { ...c.done, [now]: way ? 'looked' : 'alone' } }); proof({ right: true, kind: 'use', said: code.slice(0, 2000), helped: way || undefined }); } }); };
  // Looking at the answer before solving it is the honest "not yet" of this tool.
  const look = () => { setWay(!way); if (!way && !d.done[task.id]) { set({ ...d, done: { ...d.done, [task.id]: 'looked' } }); proof({ right: false, kind: 'use', said: code === task.start ? undefined : code.slice(0, 2000) }); } };
  const good = ran?.results.filter((x) => x?.ok).length ?? 0, full = !!ran && good === task.tests.length && good > 0, first = ran?.results.findIndex((x) => !x?.ok) ?? -1;
  return <div className="w w-kata">
    <header className="w-head"><div><h3>{task.id === 'own' ? task.name || t('Your own task') : task.name}</h3></div><button className="btn pale small" aria-expanded={list} onClick={() => setList(!list)}>{list ? t('Close') : t('Other tasks')}</button></header>
    {list && <ul className="w-ready tasks">{all.map((x) => <li key={x.id}><button aria-current={x.id === task.id || undefined} onClick={() => open(x.id)}><span>{x.name}</span>{d.done[x.id] && <span className="soft">{d.done[x.id] === 'alone' ? t('Solved') : t('Looked at')}</span>}</button></li>)}<li><button aria-current={task.id === 'own' || undefined} onClick={() => open('own')}><span>{d.own?.name || t('Write your own task')}</span></button></li></ul>}
    {task.id === 'own' && edit ? <div className="w-own"><label><span>{t('Name')}</span><input value={task.name} placeholder={t('Double it')} onChange={(e) => own({ name: e.target.value })} /></label><label><span>{t('What should the code do?')}</span><Grow value={task.ask} placeholder={t('Write double(n). It gives back twice the number.')} onText={(ask) => own({ ask })} /></label><div><span>{t('What the person starts with')}</span><CodeField short value={task.start} label={t('Starting code')} onText={(start) => own({ start })} /></div>
      <fieldset><legend>{t('Tests')}</legend>{task.tests.map((x, i) => <div className="w-test-in" key={i}><input value={x.call} aria-label={t('Test {n}: what to run', { n: i + 1 })} placeholder="double(4)" spellCheck={false} autoCapitalize="off" onChange={(e) => tests(task.tests.map((y, n) => (n === i ? { ...y, call: e.target.value } : y)))} /><span className="soft">{t('gives')}</span><input value={x.want} aria-label={t('Test {n}: what should come out', { n: i + 1 })} placeholder="8" spellCheck={false} autoCapitalize="off" onChange={(e) => tests(task.tests.map((y, n) => (n === i ? { ...y, want: e.target.value } : y)))} /><button className="round" aria-label={t('Remove test {n}', { n: i + 1 })} disabled={task.tests.length < 2} onClick={() => tests(task.tests.filter((_, n) => n !== i))}><Icon name="close" /></button></div>)}<button className="btn clear small" disabled={task.tests.length > 19} onClick={() => tests([...task.tests, { call: '', want: '' }])}><Icon name="plus" />{t('One more test')}</button></fieldset>
      <div className="tool-row"><button className="btn small" disabled={!task.ask.trim() || task.tests.some((x) => !x.call.trim() || !x.want.trim())} onClick={() => { const c = { ...d.code }; delete c.own; set({ ...d, own: task, code: c, done: { ...d.done, own: undefined } }); setEdit(false); }}>{t('Try the task')}</button></div></div>
      : <><p className="w-task">{task.ask}</p><CodeField value={code} label={t('Your code, in JavaScript')} onText={write} onRun={run} />
        <div className="tool-row">{task.id === 'own' && <button className="btn clear small" onClick={() => setEdit(true)}>{t('Change the task')}</button>}{code !== task.start && <button className="btn clear small" onClick={() => { write(task.start); setRan(null); }}>{t('Start again')}</button>}{task.way && <button className="btn clear small" aria-expanded={way} onClick={look}>{way ? t('Hide the solution') : t('Show me one way')}</button>}<button className="btn small" aria-busy={busy} onClick={run}>{busy ? t('Running') : t('Run the tests')}</button></div>
        <div aria-live="polite">{ran && <p className={`w-verdict${full ? ' good' : ''}`}>{ran.broke ? t('The code didn’t start.') : ran.stuck !== undefined ? t('Stopped after 3 seconds. Something never ends, or takes far too long.') : full ? good === 1 ? t('The test passes.') : t('All {n} tests pass.', { n: good }) : t('{good} of {all} tests pass.', { good, all: task.tests.length })}</p>}{ran?.broke && <pre className="w-pre wrap">{ran.broke}</pre>}</div>
        {way && task.way && <pre className="w-pre" tabIndex={0}><code>{task.way}</code></pre>}
        {!ran?.broke && <ol className="w-tests">{task.tests.map((x, i) => { const r = ran?.results[i], hung = ran?.stuck === i, bad = !!ran && !r?.ok; return <li key={i} className={r?.ok ? 'fine' : bad && (r || hung) ? 'off' : ''}><div><code>{x.call.length > 120 ? x.says ?? x.call : x.call}</code><span className="w-tag">{r?.ok ? <><Icon name="check" />{t('Passes')}</> : hung ? t('Never ended') : r ? t('Fails') : ran ? t('Not reached') : x.call.length > 120 ? '' : t('gives {value}', { value: x.want })}</span></div>{bad && r && <dl><div><dt>{r.bad ? t('It stopped with') : t('Your code gave')}</dt><dd>{r.got || t('The test itself can’t be read')}</dd></div><div><dt>{t('It should give')}</dt><dd>{r.want}</dd></div></dl>}{bad && x.says && i === first && <p>{x.says}</p>}</li>; })}</ol>}
        {!!ran?.printed.length && <div className="w-printed"><span className="soft">{t('Printed')}</span><pre className="w-pre" tabIndex={0}>{ran.printed.join('\n')}</pre></div>}</>}
  </div>;
};
