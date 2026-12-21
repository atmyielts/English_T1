import { useEffect, useMemo, useRef, useState } from 'react';
import { formula } from '../sums';
import { Grow, Icon } from '../parts';

// The tools on the shelf. Each one is a small thing that works, lives on a page, and can be added by anyone who follows this shape.
export type Proof = (right: boolean, label: string) => void;
export type Tool = { id: string; name: string; what: string; for: string; make: () => Record<string, any>; View: (p: { data: Record<string, any>; set: (d: Record<string, any>) => void }) => React.ReactNode };

function Plot({ data, set }: { data: any; set: (d: any) => void }) {
  const [t, setT] = useState<string>(data.text), f = useMemo(() => formula(t), [t]), wrap = useRef<HTMLDivElement>(null);
  const X = data.reach ?? 6, S = 300 / X, v = Object.fromEntries((f?.letters ?? []).map((l) => [l, data[l] ?? 1]));
  const path = useMemo(() => { if (!f) return ''; let d = '', pen = false; for (let i = 0; i <= 300; i++) { const x = -X + (2 * X * i) / 300, y = f.run({ ...v, x }); if (!Number.isFinite(y) || Math.abs(y) > X * 6) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${(300 + x * S).toFixed(1)} ${(190 - y * S).toFixed(1)}`; pen = true; } return d; }, [f, JSON.stringify(v), X]);
  const roots = useMemo(() => { if (!f) return []; const out: number[] = []; let p = f.run({ ...v, x: -X }); for (let i = 1; i <= 1200; i++) { const x = -X + (2 * X * i) / 1200, y = f.run({ ...v, x }); if (Number.isFinite(p) && Number.isFinite(y) && p * y <= 0 && Math.abs(p - y) < 4 && (y !== 0 || p !== 0) && !(out.length && Math.abs(out.at(-1)! - x) < .02)) out.push(x - (y === p ? 0 : (y * (2 * X / 1200)) / (y - p))); p = y; } return out.slice(0, 8); }, [f, JSON.stringify(v), X]);
  return <div className="plot" ref={wrap}>
    <label className="plot-text"><span>y =</span><input value={t} aria-label="Formula" aria-invalid={!f} spellCheck={false} onChange={(e) => { setT(e.target.value); if (formula(e.target.value)) set({ ...data, text: e.target.value }); }} /></label>
    <svg viewBox="0 0 600 380" role="img" aria-label={`Graph of ${t}`}>{Array.from({ length: X * 2 + 1 }, (_, i) => <path key={i} className="grid" d={`M${i * S} 0V380M0 ${190 + (i - X) * S}H600`} />)}<path className="axis" d="M0 190H600M300 0V380" />{path && <path className="curve" d={path} />}{roots.map((r) => <circle key={r.toFixed(3)} cx={300 + r * S} cy={190} r="7" className="root" />)}</svg>
    <p className="plot-say" aria-live="polite">{!f ? 'I can’t read this formula yet' : roots.length ? `Meets the x-axis at ${roots.map((r) => (Math.round(r * 100) / 100).toString().replace('-', '−')).join(' and ')}` : 'Doesn’t meet the x-axis here'}</p>
    {!!f?.letters.length && <div className="plot-sliders">{f.letters.map((l) => <label key={l}><span>{l}</span><input type="range" min={-6} max={6} step={.1} value={v[l]} onChange={(e) => set({ ...data, [l]: Number(e.target.value) })} /><output>{String(v[l]).replace('-', '−')}</output></label>)}</div>}
  </div>;
}

function Cards({ data, set }: { data: any; set: (d: any) => void }) {
  const cards: { front: string; back: string }[] = data.cards, [i, setI] = useState(0), [flip, setFlip] = useState(false), [edit, setEdit] = useState(!cards.some((c) => c.front && c.back)), ready = cards.filter((c) => c.front && c.back), c = ready[i % (ready.length || 1)];
  if (edit) return <div className="cards-edit">{cards.map((x, n) => <div key={n}><input aria-label={`Front ${n + 1}`} placeholder="Front" value={x.front} onChange={(e) => set({ cards: cards.map((y, m) => (m === n ? { ...y, front: e.target.value } : y)) })} /><input aria-label={`Back ${n + 1}`} placeholder="Back" value={x.back} onChange={(e) => set({ cards: cards.map((y, m) => (m === n ? { ...y, back: e.target.value } : y)) })} onKeyDown={(e) => { if (e.key === 'Enter' && n === cards.length - 1) set({ cards: [...cards, { front: '', back: '' }] }); }} /></div>)}<div className="tool-row"><button className="btn pale small" onClick={() => set({ cards: [...cards, { front: '', back: '' }] })}><Icon name="plus" />One more</button><button className="btn small" disabled={!ready.length} onClick={() => { setEdit(false); setI(0); setFlip(false); }}>Turn them over</button></div></div>;
  const next = () => { setFlip(false); setI(i + 1); };
  return <div className="cards"><button className={`flip${flip ? ' on' : ''}`} onClick={() => setFlip(!flip)} aria-label={flip ? c?.back : c?.front}><span>{c?.front}</span><span>{c?.back}</span></button><div className="tool-row"><button className="btn clear small" onClick={() => setEdit(true)}>Change cards</button><span className="soft">{(i % ready.length) + 1} of {ready.length}</span><button className="btn pale small" onClick={next}>Next</button></div></div>;
}

function Steps({ data, set }: { data: any; set: (d: any) => void }) {
  const steps: string[] = data.steps, hide: number = data.hide ?? 0, [shown, setShown] = useState<number[]>([]), [edit, setEdit] = useState(!steps.some(Boolean)), from = steps.length - hide;
  useEffect(() => setShown([]), [hide]);
  return <div className="steps"><Grow className="tool-title" aria-label="What is being solved" value={data.title} placeholder="What is being solved?" onText={(title) => set({ ...data, title })} />
    <ol>{steps.map((s, i) => <li key={i}>{edit ? <input value={s} aria-label={`Step ${i + 1}`} placeholder={`Step ${i + 1}`} onChange={(e) => set({ ...data, steps: steps.map((x, n) => (n === i ? e.target.value : x)) })} onKeyDown={(e) => { if (e.key === 'Enter') set({ ...data, steps: [...steps, ''] }); }} /> : i < from || shown.includes(i) ? <span className="step-in">{s}</span> : <button className="step-gap" onClick={() => setShown([...shown, i])}>Do this step yourself, then look</button>}</li>)}</ol>
    <div className="tool-row">{edit ? <><button className="btn pale small" onClick={() => set({ ...data, steps: [...steps, ''] })}><Icon name="plus" />Step</button><button className="btn small" disabled={steps.filter(Boolean).length < 2} onClick={() => { set({ ...data, steps: steps.filter(Boolean), hide: 1 }); setEdit(false); }}>Start hiding steps</button></> : <><button className="btn clear small" onClick={() => setEdit(true)}>Change</button><span className="soft">{hide} of {steps.length} hidden</span>{hide > 0 && <button className="btn clear small" onClick={() => set({ ...data, hide: hide - 1 })}>Show one more</button>}<button className="btn pale small" disabled={hide >= steps.length} onClick={() => set({ ...data, hide: hide + 1 })}>Hide one more</button></>}</div></div>;
}

function Code({ data, set }: { data: any; set: (d: any) => void }) {
  const [out, setOut] = useState<string[] | null>(null), [busy, setBusy] = useState(false), stop = useRef<() => void>(undefined); useEffect(() => () => stop.current?.(), []);
  const run = () => {
    stop.current?.(); setBusy(true); const lines: string[] = [];
    // Runs in a frame of its own with no access to this page, the device's storage or the network, and is stopped after three seconds.
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.style.display = 'none';
    const end = (extra?: string) => { if (extra) lines.push(extra); clearTimeout(t); removeEventListener('message', hear); f.remove(); setOut(lines.length ? lines : ['Ran, and printed nothing']); setBusy(false); };
    const hear = (e: MessageEvent) => { if (e.source !== f.contentWindow) return; if (e.data?.done) end(e.data.bad); else if (lines.length < 200) lines.push(String(e.data?.line ?? '').slice(0, 2000)); };
    const t = setTimeout(() => end('Stopped after 3 seconds'), 3000); stop.current = () => { clearTimeout(t); removeEventListener('message', hear); f.remove(); }; addEventListener('message', hear);
    const worker = `const say=(...a)=>postMessage({line:a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')});console.log=console.info=console.warn=say;onmessage=async e=>{try{await (0,eval)('(async()=>{'+e.data+'\\n})()');postMessage({done:1})}catch(x){postMessage({done:1,bad:String(x)})}}`;
    f.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:"><script>const w=new Worker(URL.createObjectURL(new Blob([${JSON.stringify(worker).replace(/</g, '\\u003c')}])));w.onmessage=e=>parent.postMessage(e.data,'*');w.onerror=e=>parent.postMessage({done:1,bad:e.message},'*');w.postMessage(${JSON.stringify(data.code).replace(/</g, '\\u003c')})<\/script>`;
    document.body.append(f);
  };
  return <div className="code"><Grow aria-label="JavaScript" spellCheck={false} value={data.code} onText={(code) => set({ code })} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const t = e.currentTarget, a = t.selectionStart; set({ code: `${data.code.slice(0, a)}  ${data.code.slice(t.selectionEnd)}` }); requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2)); } }} />{out && <output aria-live="polite">{out.join('\n')}</output>}<div className="tool-row"><span className="soft">JavaScript</span><button className="btn pale small" disabled={busy} onClick={run}>{busy ? 'Running' : 'Run'}</button></div></div>;
}

function Table({ data, set }: { data: any; set: (d: any) => void }) {
  const { head, rows, cover }: { head: string[]; rows: string[][]; cover?: number } = data as any, [seen, setSeen] = useState<string[]>([]);
  return <div className="table"><div className="table-in"><table><thead><tr>{head.map((h, c) => <th key={c}><input aria-label={`Column ${c + 1}`} value={h} onChange={(e) => set({ ...data, head: head.map((x, i) => (i === c ? e.target.value : x)) })} /></th>)}</tr></thead><tbody>{rows.map((r, y) => <tr key={y}>{r.map((v, c) => <td key={c}>{cover === c && v && !seen.includes(`${y}`) ? <button className="step-gap" onClick={() => setSeen([...seen, `${y}`])}>Say it, then look</button> : <Grow aria-label={`${head[c] || `Column ${c + 1}`}, row ${y + 1}`} value={v} onText={(t) => set({ ...data, rows: rows.map((x, i) => (i === y ? x.map((z, j) => (j === c ? t : z)) : x)) })} />}</td>)}</tr>)}</tbody></table></div>
    <div className="tool-row"><button className="btn clear small" onClick={() => set({ ...data, rows: [...rows, head.map(() => '')] })}><Icon name="plus" />Row</button><button className="btn clear small" disabled={head.length > 5} onClick={() => set({ ...data, head: [...head, ''], rows: rows.map((r) => [...r, '']) })}><Icon name="plus" />Column</button><button className="btn pale small" onClick={() => { setSeen([]); set({ ...data, cover: cover === undefined ? head.length - 1 : cover > 0 ? cover - 1 : undefined }); }}>{cover === undefined ? 'Cover a column' : cover > 0 ? 'Cover another' : 'Uncover'}</button></div></div>;
}

function Order({ data, set }: { data: any; set: (d: any) => void }) {
  const items: string[] = data.items, good = items.filter(Boolean), [mix, setMix] = useState<number[] | null>(null), [done, setDone] = useState(false);
  const shuffle = () => { const m = good.map((_, i) => i); for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; } if (m.every((x, i) => x === i)) m.reverse(); setMix(m); setDone(false); };
  const swap = (i: number, by: number) => { const m = [...mix!], j = i + by; if (j < 0 || j >= m.length) return; [m[i], m[j]] = [m[j], m[i]]; setMix(m); setDone(false); };
  return <div className="order">{mix ? <ol>{mix.map((x, i) => <li key={x} className={done ? (x === i ? 'good' : 'off') : ''}><span>{good[x]}</span><button className="round" aria-label={`Move “${good[x]}” up`} disabled={!i} onClick={() => swap(i, -1)}><Icon name="up" /></button><button className="round" aria-label={`Move “${good[x]}” down`} disabled={i === mix.length - 1} onClick={() => swap(i, 1)}><Icon name="down" /></button></li>)}</ol> : <ol>{items.map((x, i) => <li key={i}><input value={x} aria-label={`Place ${i + 1}`} placeholder={['What came first?', 'And then?', 'And after that?'][i] ?? 'Next'} onChange={(e) => set({ items: items.map((y, n) => (n === i ? e.target.value : y)) })} onKeyDown={(e) => { if (e.key === 'Enter') set({ items: [...items, ''] }); }} /></li>)}</ol>}
    <div className="tool-row">{mix ? <><button className="btn clear small" onClick={() => setMix(null)}>Change</button><span className="soft" aria-live="polite">{done ? `${mix.filter((x, i) => x === i).length} of ${mix.length} in place` : ''}</span><button className="btn pale small" onClick={() => setDone(true)}>Check</button></> : <><button className="btn clear small" onClick={() => set({ items: [...items, ''] })}><Icon name="plus" />One more</button><button className="btn pale small" disabled={good.length < 3} onClick={shuffle}>Mix them up</button></>}</div></div>;
}

function Sketch({ data, set }: { data: any; set: (d: any) => void }) {
  const lines: number[][] = data.lines ?? [], [now, setNow] = useState<number[] | null>(null), box = useRef<SVGSVGElement>(null), d = (l: number[]) => { let s = `M${l[0]} ${l[1]}`; for (let i = 2; i < l.length - 2; i += 2) s += `Q${l[i]} ${l[i + 1]} ${(l[i] + l[i + 2]) / 2} ${(l[i + 1] + l[i + 3]) / 2}`; return l.length > 2 ? s : `${s}h.1`; };
  const p = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return [Math.round((e.clientX - b.left) / b.width * 6000) / 10, Math.round((e.clientY - b.top) / b.height * 3400) / 10]; };
  const end = () => { if (now) { set({ lines: [...lines, now] }); setNow(null); } };
  return <div className="sketch"><svg ref={box} viewBox="0 0 600 340" role="img" aria-label="Drawing" onPointerDown={(e) => { if (!e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); setNow(p(e)); }} onPointerMove={(e) => { if (now && e.isPrimary) setNow([...now, ...p(e)]); }} onPointerUp={end} onPointerCancel={end}>{[...lines, ...(now ? [now] : [])].map((l, i) => <path key={i} d={d(l)} />)}</svg><div className="tool-row"><span className="soft">{lines.length ? '' : 'Draw it from memory'}</span><button className="btn clear small" disabled={!lines.length} onClick={() => set({ lines: lines.slice(0, -1) })}>Undo</button><button className="btn clear small" disabled={!lines.length} onClick={() => set({ lines: [] })}>Clear</button></div></div>;
}

function Voice({ data, set }: { data: any; set: (d: any) => void }) {
  const takes: { at: number; sound: Blob }[] = data.takes ?? [], rec = useRef<MediaRecorder>(undefined), [on, setOn] = useState(false), [bad, setBad] = useState(''), [urls, setUrls] = useState<string[]>([]), latest = useRef(data); latest.current = data;
  useEffect(() => { const u = takes.map((t) => URL.createObjectURL(t.sound)); setUrls(u); return () => u.forEach((x) => URL.revokeObjectURL(x)); }, [takes.length]);
  useEffect(() => () => { rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);
  const start = async () => { setBad(''); try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(s), bits: Blob[] = []; rec.current = r; r.ondataavailable = (e) => bits.push(e.data); r.onstop = () => { s.getTracks().forEach((t) => t.stop()); setOn(false); set({ ...latest.current, takes: [...(latest.current.takes ?? []), { at: Date.now(), sound: new Blob(bits, { type: r.mimeType }) }].slice(-4) }); }; r.start(); setOn(true); } catch { setBad('The microphone isn’t available. Allow it in the browser and try again.'); } };
  return <div className="voice"><Grow className="tool-title" aria-label="What you will say" value={data.title} placeholder="What will you say?" onText={(title) => set({ ...data, title })} />{takes.map((t, i) => <div key={t.at} className="take"><span>Take {i + 1}</span><audio controls src={urls[i]} /></div>)}{bad && <p role="alert">{bad}</p>}<div className="tool-row"><span className="soft">Stays on this device</span><button className={`btn small ${on ? '' : 'pale'}`} onClick={() => (on ? rec.current?.stop() : void start())}>{on ? 'Stop' : takes.length ? 'Say it again' : 'Record'}</button></div></div>;
}

export const tools: Tool[] = [
  { id: 'plot', name: 'Graph', what: 'Type a formula and move its letters', for: 'Maths, physics', make: () => ({ text: 'ax² + bx + c', a: 1, b: 0, c: -2 }), View: Plot },
  { id: 'steps', name: 'Vanishing steps', what: 'A solved example that loses a step each time', for: 'Any method', make: () => ({ title: '', steps: ['', '', ''], hide: 0 }), View: Steps },
  { id: 'cards', name: 'Cards', what: 'Two sides, turned over one by one', for: 'Words, facts', make: () => ({ cards: [{ front: '', back: '' }] }), View: Cards },
  { id: 'table', name: 'Covered table', what: 'Compare things, then cover a column and say it', for: 'Comparing', make: () => ({ head: ['', '', ''], rows: [['', '', ''], ['', '', '']] }), View: Table },
  { id: 'order', name: 'Put in order', what: 'Mix up events or stages and rebuild them', for: 'History, processes', make: () => ({ items: ['', '', ''] }), View: Order },
  { id: 'voice', name: 'Say it out loud', what: 'Record yourself, listen, do it again', for: 'Languages, talks', make: () => ({ title: '', takes: [] }), View: Voice },
  { id: 'sketch', name: 'Draw it', what: 'A clean sheet for drawing from memory', for: 'Biology, geometry', make: () => ({ lines: [] }), View: Sketch },
  { id: 'code', name: 'Run code', what: 'Write a few lines and run them on the page', for: 'Programming', make: () => ({ code: 'const D = (a, b, c) => b * b - 4 * a * c;\nconsole.log(D(2, -3, -5));' }), View: Code },
];
export const toolOf = (tid: string) => tools.find((t) => t.id === tid);
