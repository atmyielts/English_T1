import { useEffect, useMemo, useRef, useState } from 'react';
import latin from '@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url';
import cyrillic from '@fontsource-variable/onest/files/onest-cyrillic-wght-normal.woff2?url';
import { t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { examples } from './make-examples';
import { fromFile, hear, MAX_CODE, pluginPage, stamp, toFile, type Theme } from './make-plugin';
import { CodeField } from './work-kata';

type Data = { name: string; code: string; /** What the plug-in keeps for itself. */ kept: unknown; /** The code that has started well here before: only that starts by itself. */ ran?: string; /** It came from a file. */ brought?: boolean };
export const makePlugin = (): Data => { const e = examples()[0]; return { name: e.name, code: e.code, kept: null, ran: stamp(e.code) }; };
const PAINT = ['ground', 'sheet', 'ink', 'soft', 'line', 'hush', 'aqua', 'warm', 'bad'] as const;
const paint = (): Theme => { const s = getComputedStyle(document.documentElement); return { ...(Object.fromEntries(PAINT.map((k) => [k, s.getPropertyValue(`--${k}`).trim()])) as Omit<Theme, 'font'>), font: 'Onest, system-ui, sans-serif' }; };
/** The app's own letters, carried in as text because the frame can't fetch anything. */
let faces: Promise<string> | undefined;
const face = async (url: string, range: string) => { const b = new Uint8Array(await (await fetch(url)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return `@font-face{font-family:Onest;font-weight:100 900;src:url(data:font/woff2;base64,${btoa(s)}) format('woff2');unicode-range:${range}}`; };
const fonts = () => faces ??= Promise.all([face(latin, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'), face(cyrillic, 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116')]).then((l) => l.join(''), () => { faces = undefined; return ''; });

function Running({ data, onSave, onProof, onReady, onBad }: { data: Data; onSave: (d: unknown) => void; onProof: (p: { right: boolean; kind: 'recall' | 'use' | 'explain'; said?: string }) => void; onReady: () => void; onBad: (s: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null), [page, setPage] = useState(''), [tall, setTall] = useState(240), on = useRef({ onSave, onProof, onReady, onBad }); on.current = { onSave, onProof, onReady, onBad };
  // The page is made once. What the plug-in saves later must not start it again.
  useEffect(() => { let here = true; void fonts().then((f) => here && setPage(pluginPage(data.code, data.kept, paint(), f))); return () => { here = false; }; }, []);
  useEffect(() => {
    let last = 0, many = 0; const got = (e: MessageEvent) => {
      const w = frame.current?.contentWindow; if (!w || !e.source || e.source !== w[0]) return; const m = hear(e.data); if (!m) return;
      if (m.do === 'tall') setTall(m.px); else if (m.do === 'ready') on.current.onReady(); else if (m.do === 'save') on.current.onSave(m.data); else if (m.do === 'bad') on.current.onBad(m.line ? t('Line {n}: {says}', { n: m.line, says: m.says }) : m.says);
      // An answer takes a person a moment. A flood of them is a mistake in the code, and would spoil the record.
      else if (Date.now() - last > 500 && many < 300) { last = Date.now(); many++; on.current.onProof({ right: m.right, kind: m.kind, said: m.said }); }
    };
    addEventListener('message', got); return () => removeEventListener('message', got);
  }, []);
  return <iframe ref={frame} className="m-frame" sandbox="allow-scripts" title={data.name || t('Your own tool')} srcDoc={page || undefined} style={{ height: tall }} />;
}

export const PluginView: ToolView = ({ data, set, proof }) => {
  const d = data as Data, live = useRef(d); live.current = d; const mark = useMemo(() => stamp(d.code), [d.code]);
  const [edit, setEdit] = useState(!d.code.trim()), [on, setOn] = useState(d.ran === mark && !!d.code.trim()), [go, setGo] = useState(0), [bad, setBad] = useState(''), [tell, setTell] = useState(''), [list, setList] = useState(false), file = useRef<HTMLInputElement>(null);
  const put = (c: Partial<Data>) => { live.current = { ...live.current, ...c }; set(live.current); }, run = () => { setBad(''); setTell(''); setEdit(false); setOn(true); setGo((n) => n + 1); };
  const swap = (c: { name: string; code: string }, brought: boolean) => { put({ ...c, kept: null, ran: undefined, brought }); setBad(''); setList(false); };
  const bring = async (f?: File) => { if (!f) return; const got = f.size <= MAX_CODE * 2 ? fromFile(await f.text().catch(() => ''), f.name) : null; if (!got) { setTell(t('That file can’t be read as a tool. It should be one HTML file under 300 KB.')); return; } setOn(false); setEdit(false); swap(got, true); setTell(''); };
  const take = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([toFile(d.name, d.code)], { type: 'text/html' })); a.href = u; a.download = `${(d.name || 'my-tool').trim().toLowerCase().replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '') || 'my-tool'}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
  const own = d.code.trim() && !examples().some((x) => x.code === d.code);
  return <div className="w m-plugin">
    <header className="w-head"><div>{edit ? <input className="m-name" value={d.name} aria-label={t('Name of the tool')} placeholder={t('Name your tool')} onChange={(e) => put({ name: e.target.value.slice(0, 80) })} /> : <h3>{d.name || t('Your own tool')}</h3>}</div>{!edit && <button className="btn pale small" onClick={() => { setEdit(true); setOn(false); }}>{t('See the code')}</button>}</header>
    {edit ? <>
      <CodeField value={d.code} label={t('HTML and JavaScript')} onText={(code) => put({ code: code.slice(0, MAX_CODE) })} onRun={run} />
      {list && <ul className="w-ready">{examples().map((x) => <li key={x.id}><button onClick={() => { if (!own || confirm(t('Replace the code that is here?'))) swap({ name: t(x.name), code: x.code }, false); }}><span><b>{t(x.name)}</b><br /><span className="soft">{t(x.what)}</span></span></button></li>)}</ul>}
      <div className="tool-row"><button className="btn clear small" aria-expanded={list} onClick={() => setList(!list)}>{list ? t('Close the list') : t('Start from an example')}</button><button className="btn small" disabled={!d.code.trim()} onClick={run}>{t('Run it')}</button></div>
      <details className="m-api"><summary>{t('What a tool can use')}</summary><dl><div><dt>noeos.data</dt><dd>{t('What it saved last time, or null')}</dd></div><div><dt>noeos.save(data)</dt><dd>{t('Keeps plain data with this page, up to 100 KB')}</dd></div><div><dt>{'noeos.proof({ right: true, kind: "use", said: "42" })'}</dt><dd>{t('Tells Noeos how one real answer went. Kind is "recall", "use" or "explain"')}</dd></div><div><dt>noeos.theme</dt><dd>{t('The colours and the font. In styles they are var(--ink), var(--sheet), var(--aqua) and so on')}</dd></div></dl></details>
    </> : on ? <Running key={`${go}.${mark}`} data={d} onSave={(kept) => put({ kept })} onProof={proof} onReady={() => { if (live.current.ran !== mark) put({ ran: mark }); }} onBad={(s) => setBad((b) => b || s)} />
      : <div className="m-start"><p>{d.brought ? t('This tool came from a file. Start it when you are ready, or read its code first.') : t('The code has changed since it last ran.')}</p><button className="btn small" onClick={run}>{t('Start it')}</button></div>}
    {bad && !edit && <p className="m-hint" role="alert">{t('The code has a mistake. {says}', { says: bad })}</p>}{tell && <p className="m-hint" role="alert">{tell}</p>}
    <footer className="m-files"><p className="soft">{t('A tool runs in a closed box. It can’t see your notes or the internet, whoever wrote it. It only has what you type into it.')}</p><div><button className="btn clear small" disabled={!d.code.trim()} onClick={take}><Icon name="down" />{t('Take it out as a file')}</button><button className="btn clear small" onClick={() => file.current?.click()}><Icon name="up" />{t('Bring one in')}</button><input ref={file} type="file" accept=".html,.htm,.txt,text/html" hidden onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ''; }} /></div></footer>
  </div>;
};
