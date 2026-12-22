import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { many, t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { compare, tally, type Token } from './speak-align';
import { Compared, Line, Seg, useLand, useNewest, whatSlipped } from './speak-kit';
import { guess } from './speak-lang';

type Spot = { id: string; /** From 0 to 1 across and down the picture. */ x: number; y: number; name: string };
type Rec = Record<string, { n: number; right: number }>;
const uid = () => crypto.randomUUID().slice(0, 8), KB = 300;
/** Makes a picture small enough to live on the page: at most 1400 px and about 300 KB. It never leaves the device. */
export async function shrink(file: Blob): Promise<{ pic: string; w: number; h: number }> {
  const img = await createImageBitmap(file); let by = Math.min(1, 1400 / Math.max(img.width, img.height));
  for (;;) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = Math.max(1, Math.round(img.width * by)); c.height = Math.max(1, Math.round(img.height * by));
    // A drawing with no background would turn black as a photo.
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [.88, .78, .66, .54]) { const pic = c.toDataURL('image/jpeg', q); if (pic.length * .75 <= KB * 1024 || by < .2 && q === .54) { img.close(); return { pic, w: c.width, h: c.height }; } }
    by *= .8;
  }
}

/** The learner's own diagram: points with names that hide, and have to be written or found again. */
export const Label: ToolView = ({ data, set, proof }) => {
  const spots: Spot[] = data.spots ?? [], named = spots.filter((s) => s.name.trim()), rec: Rec = data.rec ?? {}, mix: Record<string, number> = data.mix ?? {}, view: 'edit' | 'type' | 'find' = named.length > 1 ? data.view ?? 'edit' : 'edit', now = useNewest(data);
  const [bad, setBad] = useState(''), [over, setOver] = useState(false), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null), held = useRef<{ id: string; moved: boolean } | null>(null);
  const bring = async (f?: Blob | null) => { if (!f) return; setBad(''); setBusy(true); try { const p = await shrink(f); set({ ...now.current, ...p, spots: [], rec: {}, mix: {}, view: 'edit' }); } catch { setBad(t('This file could not be opened as a picture. Try a JPG or PNG.')); } setBusy(false); };
  const picker = (label: string, cls: string) => <label className={`btn ${cls} label-file`}>{label}<input type="file" accept="image/*" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ''; }} /></label>;
  if (!data.pic) return <div className="kit"><div className={`label-drop${over ? ' over' : ''}`} onDragOver={(e: DragEvent) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e: DragEvent) => { e.preventDefault(); setOver(false); void bring(e.dataTransfer.files[0]); }} onPaste={(e) => void bring([...e.clipboardData.files][0])} tabIndex={0} role="group" aria-label={t('A place for your picture')}><p>{t('Bring a diagram, a map or a photo of your own drawing.')}</p>{picker(busy ? t('Making it smaller') : t('Choose a picture'), 'small')}<p className="soft">{t('You can also drop it here or paste it. It is made smaller on this device.')}</p></div>{bad && <p className="bad" role="alert">{bad}</p>}</div>;
  const spotAt = (e: PointerEvent | React.MouseEvent) => { const b = box.current!.getBoundingClientRect(), r = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000; return { x: r((e.clientX - b.left) / b.width), y: r((e.clientY - b.top) / b.height) }; };
  const patch = (id: string, p: Partial<Spot>) => set({ ...now.current, spots: (now.current.spots as Spot[]).map((s) => (s.id === id ? { ...s, ...p } : s)) }), add = (x: number, y: number) => { const id = uid(); set({ ...now.current, spots: [...spots, { id, x, y, name: '' }] }); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-spot="${id}"]`)?.focus({ preventScroll: true })); };
  const nudge = (e: KeyboardEvent, s: Spot) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const by = e.shiftKey ? .05 : .01, k = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000; patch(s.id, { x: k(s.x + d[0] * by), y: k(s.y + d[1] * by) }); };
  const picture = <img src={data.pic} width={data.w} height={data.h} alt={t('Your picture')} draggable={false} />;
  const head = <div className="kit-head"><Seg label={t('What to do')} value={view} of={[['edit', t('Names')], ['type', t('Write them')], ['find', t('Find them')]]} onPick={(v) => { if (named.length > 1 || v === 'edit') set({ ...data, view: v }); }} />{view === 'edit' && picker(t('Another picture'), 'clear small')}</div>;
  if (view !== 'edit') return <div className="kit">{head}<Round key={view} mode={view} spots={named} rec={rec} mix={mix} picture={picture} onTry={(s, right, said, cause, took) => { const r = now.current.rec?.[s.id] ?? { n: 0, right: 0 }, k = `${s.id}>${took}`; set({ ...now.current, rec: { ...(now.current.rec ?? {}), [s.id]: { n: r.n + 1, right: r.right + Number(right) } }, mix: took ? { ...(now.current.mix ?? {}), [k]: (now.current.mix?.[k] ?? 0) + 1 } : now.current.mix ?? {} }); proof({ right, kind: 'recall', said, cause }); }} /></div>;
  return <div className="kit">{head}
    <div className="label-board" ref={box} onClick={(e) => { if ((e.target as HTMLElement).tagName === 'IMG') { const p = spotAt(e); add(p.x, p.y); } }}>{picture}{spots.map((s, i) => <button key={s.id} className={`label-spot${s.name.trim() ? '' : ' bare'}`} style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }} aria-label={t('Point {n}: {name}. Arrow keys move it.', { n: i + 1, name: s.name || t('no name yet') })}
      onPointerDown={(e) => { if (e.isPrimary && !e.button) { held.current = { id: s.id, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); } }} onPointerMove={(e) => { const h = held.current; if (h?.id !== s.id || !e.isPrimary) return; const p = spotAt(e), b = box.current!.getBoundingClientRect(); if (!h.moved && Math.hypot((p.x - s.x) * b.width, (p.y - s.y) * b.height) < 5) return; h.moved = true; patch(s.id, p); }} onPointerUp={() => { const h = held.current; held.current = null; if (h && !h.moved) document.querySelector<HTMLElement>(`[data-spot="${s.id}"]`)?.focus(); }} onPointerCancel={() => { held.current = null; }} onKeyDown={(e) => nudge(e, s)}>{i + 1}</button>)}</div>
    <p className="soft">{spots.length ? t('Press the picture to add a point. Drag a point to move it.') : t('Press the picture where something has a name.')}</p>
    <ol className="label-names">{spots.map((s, i) => { const r = rec[s.id]; return <li key={s.id}><b>{i + 1}</b><Line data-spot={s.id} aria-label={t('Name of point {n}', { n: i + 1 })} placeholder={t('What is here?')} value={s.name} onText={(name) => patch(s.id, { name })} />{r && <span className="soft">{t('{right} of {all}', { right: r.right, all: r.n })}</span>}<button className="round" aria-label={t('Remove point {n}', { n: i + 1 })} onClick={() => set({ ...data, spots: spots.filter((x) => x.id !== s.id) })}><Icon name="close" /></button></li>; })}</ol>
    <div><button className="btn pale small" onClick={() => add(.5, .5)}><Icon name="plus" />{t('Point')}</button></div>
    {bad && <p className="bad" role="alert">{bad}</p>}
    <div className="tool-row"><button className="btn small" disabled={named.length < 2} onClick={() => set({ ...data, spots: named, view: 'type' })}>{t('Hide the names')}</button></div>
  </div>;
};

/** Every point once, weakest first. One that went wrong comes back at the end until it is right. */
function Round({ mode, spots, rec, mix, picture, onTry }: { mode: 'type' | 'find'; spots: Spot[]; rec: Rec; mix: Record<string, number>; picture: React.ReactNode; onTry: (s: Spot, right: boolean, said: string, cause?: { id: string; says: string }, took?: string) => void }) {
  const order = () => { const v = (s: Spot) => { const r = rec[s.id]; return r ? r.right / r.n + r.n / 100 : .5; }; return [...spots].sort((a, b) => v(a) - v(b) || a.id.localeCompare(b.id)).map((s) => s.id); }, [queue, setQueue] = useState(order), [good, setGood] = useState<string[]>([]), [wrote, setWrote] = useState(''), [list, setList] = useState<Token[] | null>(null), [took, setTook] = useState('');
  const done = !!list || !!took, s = spots.find((x) => x.id === queue[0]), field = useLand<HTMLInputElement>(`${queue.length}${queue[0]}${done}`), next = useLand<HTMLButtonElement>(done), lang = guess(spots.map((x) => x.name).join(' ')), n = (x: Spot) => spots.indexOf(x) + 1, right = list ? tally(list).clean : took === s?.id;
  const board = (press?: (x: Spot) => void) => <div className="label-board still">{picture}{spots.map((x) => { const on = mode === 'type' ? x === s : done && x === s, cls = `label-spot${good.includes(x.id) ? ' good' : ''}${on ? ' now' : ''}${took === x.id && x !== s ? ' was' : ''}`, at = { left: `${x.x * 100}%`, top: `${x.y * 100}%` }; return press ? <button key={x.id} className={cls} style={at} disabled={done} aria-label={t('Point {n}', { n: n(x) })} onClick={() => press(x)}>{n(x)}</button> : <span key={x.id} className={cls} style={at} aria-hidden={!on}>{n(x)}</span>; })}</div>;
  if (!s) { const pairs = Object.entries(mix).map(([k, c]) => ({ a: spots.find((x) => x.id === k.split('>')[0]), b: spots.find((x) => x.id === k.split('>')[1]), c })).filter((x) => x.a && x.b).sort((a, b) => b.c - a.c).slice(0, 3); return <>
    {board()}<div className="kit-result"><p className="kit-big" role="status">{t('All {n} are right now', { n: spots.length })}</p><ul className="kit-list">{spots.map((x) => <li key={x.id}><span>{n(x)}. {x.name}</span><b>{t('{right} of {all}', { right: rec[x.id]?.right ?? 0, all: rec[x.id]?.n ?? 0 })}</b></li>)}</ul>{!!pairs.length && <p>{t('Taken for each other: {pairs}', { pairs: pairs.map((x) => `${x.a!.name} – ${x.b!.name}`).join(', ') })}</p>}<div className="tool-row"><button className="btn small" onClick={() => { setQueue(order()); setGood([]); setList(null); setTook(''); setWrote(''); }}>{t('Again, weakest first')}</button></div></div></>; }
  const check = () => { if (!wrote.trim() || done) return; const r = compare(s.name, wrote, lang), other = spots.find((x) => x !== s && tally(compare(x.name, wrote, lang)).clean); setList(r); onTry(s, tally(r).clean, wrote.trim(), tally(r).clean ? undefined : other ? { id: 'label.mixed', says: t('Took {a} for {b}', { a: s.name, b: other.name }) } : whatSlipped(r, 'label'), other?.id); };
  const press = (x: Spot) => { if (done) return; setTook(x.id); onTry(s, x === s, x.name, x === s ? undefined : { id: 'label.mixed', says: t('Took {a} for {b}', { a: x.name, b: s.name }) }, x === s ? undefined : x.id); };
  const on = () => { setQueue(right ? queue.slice(1) : [...queue.slice(1), s.id]); if (right) setGood([...good, s.id]); setWrote(''); setList(null); setTook(''); };
  return <>
    <p className="kit-say">{mode === 'type' ? t('What is number {n}?', { n: n(s) }) : t('Where is this? {name}', { name: s.name })}</p>
    {board(mode === 'find' ? press : undefined)}
    {mode === 'type' && !list && <Line ref={field} aria-label={t('Name of point {n}', { n: n(s) })} placeholder={t('Write its name')} value={wrote} onText={setWrote} onEnter={check} />}
    <div className="label-told" aria-live="polite">{list ? right ? <p className="kit-say">{t('Right: {name}', { name: s.name })}</p> : <><p>{t('This is {name}.', { name: s.name })}</p><Compared list={list} /></> : took ? <p className={right ? 'kit-say' : ''}>{right ? t('Right, that is it.') : t('You pressed {was}. {name} is number {n}.', { was: spots.find((x) => x.id === took)!.name, name: s.name, n: n(s) })}</p> : null}</div>
    <div className="tool-row"><span className="soft">{many(queue.length, 'point left', 'points left')}</span>{done ? <button ref={next} className="btn small" onClick={on}>{t('Next')}</button> : mode === 'type' && <button className="btn small" disabled={!wrote.trim()} onClick={check}>{t('Check')}</button>}</div>
  </>;
}
