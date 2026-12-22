import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { known, levelName, type Idea, type Kind } from '../learn';
import { attempt, change, changePage, id, type Block, type Page, type Space } from '../store';
import { Grow, Icon } from '../parts';
import { t } from '../say';
import { kindList } from '../kinds';
import { toolOf } from '../tools';
import { blank, fromLines, insert, keepIdea } from './blocks';
import { finish } from './sums';
import { guess } from '../tools/speak-lang';
import { useReader } from '../tools/speak-voice';

type Act = { onTry: (idea: string, kind?: Kind) => void; onAdd: (after: string) => void; onOpen: (to: { page?: string; idea?: string }) => void };

/* ---- Links between pages and ideas: [[like this]] ---- */
export const linksIn = (s: string) => [...s.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((m) => m[1].trim());
const like = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const target = (space: Space, name: string) => { const p = space.pages.find((x) => like(x.title, name)); if (p) return { page: p.id }; const i = space.ideas.find((x) => like(x.name, name)); return i && { idea: i.id }; };
/** Pages that speak of this one, by name. */
export const mentions = (space: Space, page: Page) => { const names = [page.title, ...space.ideas.filter((i) => i.page === page.id).map((i) => i.name)].filter(Boolean); return space.pages.filter((p) => p.id !== page.id && p.blocks.some((b) => 'text' in b && linksIn(b.text).some((l) => names.some((n) => like(n, l))))); };

const MARK = /(\[\[[^\]\n]+\]\]|\*\*[^*\n]+\*\*|`[^`\n]+`|https?:\/\/[^\s)]+)/;
/** Written text with its links, bold words and code shown as what they are. */
function Rich({ text, space, onOpen }: { text: string; space: Space; onOpen: Act['onOpen'] }): ReactNode {
  return text.split(MARK).map((x, i) => { if (!(i % 2)) return <Fragment key={i}>{x}</Fragment>;
    if (x.startsWith('[[')) { const n = x.slice(2, -2).trim(), to = target(space, n); return <button key={i} className={`link${to ? '' : ' new'}`} title={to ? undefined : t('Make this page')} onClick={(e) => { e.stopPropagation(); if (to) return onOpen(to); const p: Page = { id: id(), title: n, blocks: [blank()] }; change(space.id, (s) => ({ pages: [...s.pages, p] })); onOpen({ page: p.id }); }}>{n}</button>; }
    if (x.startsWith('**')) return <strong key={i}>{x.slice(2, -2)}</strong>; if (x.startsWith('`')) return <code key={i}>{x.slice(1, -1)}</code>;
    return <a key={i} href={x} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{x.replace(/^https?:\/\/(www\.)?/, '')}</a>; });
}

type Text = Extract<Block, { text: string }>;
/** Lines pasted from somewhere else become the blocks they look like: headings, points, things to do. */

function Writing({ b, n, page, space, focus, setFocus, onAdd, onOpen, drop }: { b: Text; n: number; page: Page; space: Space; focus?: string; setFocus: (b?: string | ((was?: string) => string | undefined)) => void; drop: () => void } & Pick<Act, 'onAdd' | 'onOpen'>) {
  const set = (c: Partial<Text>) => changePage(space.id, page.id, (p) => ({ blocks: p.blocks.map((x) => (x.id === b.id ? ({ ...x, ...c, ...('text' in c && 'asks' in x ? { asks: undefined } : {}) } as Block) : x)) })), box = useRef<HTMLDivElement>(null), [pop, setPop] = useState<{ q: string; from: number; at: number; pick: number }>(), here = focus === b.id;
  const names = pop ? [...space.pages.filter((p) => p.id !== page.id).map((p) => p.title), ...space.ideas.map((i) => i.name)].filter((x, i, l) => x && l.indexOf(x) === i && x.toLowerCase().includes(pop.q.toLowerCase())).slice(0, 6) : [], offer = pop ? [...names, ...(pop.q.trim() && !names.some((x) => like(x, pop.q)) ? [pop.q.trim()] : [])] : [];
  const look = (v: string, at: number) => { const m = /\[\[([^\]\n]{0,60})$/.exec(v.slice(0, at)); setPop(m ? { q: m[1], from: at - m[1].length, at, pick: 0 } : undefined); };
  const link = (name: string) => { const v = `${b.text.slice(0, pop!.from)}${name}]]${b.text.slice(pop!.at).replace(/^\]\]/, '')}`, at = pop!.from + name.length + 2; set({ text: v }); setPop(undefined); requestAnimationFrame(() => { const e = box.current?.querySelector('textarea'); e?.focus(); e?.setSelectionRange(at, at); }); };
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const f = e.currentTarget, at = f.selectionStart;
    if (pop && offer.length) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); return setPop({ ...pop, pick: (pop.pick + (e.key === 'ArrowDown' ? 1 : -1) + offer.length) % offer.length }); } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return link(offer[pop.pick]); } if (e.key === 'Escape') { e.preventDefault(); return setPop(undefined); } }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if ((b.type === 'point' || b.type === 'todo') && !b.text) return set({ type: 'text' } as Partial<Text>); const nid = id(), l = b.text.slice(0, at), r = b.text.slice(f.selectionEnd), next = { id: nid, type: b.type === 'point' || b.type === 'todo' ? b.type : 'text', text: r } as Block; changePage(space.id, page.id, (p) => { const i = p.blocks.findIndex((x) => x.id === b.id); return { blocks: [...p.blocks.slice(0, i), { ...b, text: l }, next, ...p.blocks.slice(i + 1)] }; }); return setFocus(nid); }
    if (e.key === 'Backspace' && !at && !f.selectionEnd) { if (b.type !== 'text') { e.preventDefault(); return set({ type: 'text' } as Partial<Text>); } const prev = page.blocks[n - 1]; if (prev && 'text' in prev && prev.type !== 'quote') { e.preventDefault(); changePage(space.id, page.id, (p) => ({ blocks: p.blocks.filter((x) => x.id !== b.id).map((x) => (x.id === prev.id && 'text' in x ? ({ ...x, text: x.text + b.text } as Block) : x)) })); return setFocus(prev.id); } if (!b.text && page.blocks.length > 1) { e.preventDefault(); drop(); } return; }
    if (e.key === 'ArrowUp' && !e.altKey && !e.shiftKey && !b.text.slice(0, at).includes('\n') && at === 0) { const prev = page.blocks.slice(0, n).findLast((x) => 'text' in x && x.type !== 'quote'); if (prev) { e.preventDefault(); setFocus(prev.id); } }
    if (e.key === 'ArrowDown' && !e.altKey && !e.shiftKey && at === b.text.length) { const next = page.blocks.slice(n + 1).find((x) => 'text' in x && x.type !== 'quote'); if (next) { e.preventDefault(); setFocus(next.id); } }
  };
  const last = n === page.blocks.length - 1, name = b.type === 'head' ? t('Heading') : t('Text');
  // Shown as finished text while nobody is writing in it, and as plain text the moment somebody is.
  if (!here && MARK.test(b.text)) return <div className="rich" role="textbox" aria-label={name} tabIndex={0} onFocus={(e) => { if (e.target === e.currentTarget) setFocus(b.id); }} onClick={() => setFocus(b.id)}><Rich text={b.text} space={space} onOpen={onOpen} /></div>;
  return <div ref={box} className="writing"><Grow value={b.text} focus={here} aria-label={name} placeholder={b.type === 'head' ? t('Heading') : b.type === 'todo' ? t('Something to do') : last ? t('Write, or press / for tools') : ''} onFocus={() => !here && setFocus(b.id)} onBlur={() => setTimeout(() => { setPop(undefined); if (!box.current?.contains(document.activeElement)) setFocus((f?: string) => (f === b.id ? undefined : f)); }, 120)}
    onPaste={(e) => { const raw = e.clipboardData.getData('text/plain'); if (!/\n/.test(raw.trim())) return; e.preventDefault(); const made = fromLines(raw); if (!made.length) return; insert(space.id, page.id, b.id, ...made); setFocus(made.at(-1)!.id); }}
    onSelect={(e) => { const f = e.currentTarget; if (pop && f.selectionStart !== pop.at) look(f.value, f.selectionStart); }}
    onText={(v) => { if (b.type === 'text') { if (v === '/') return onAdd(b.id); const m = /^(#{1,3}\s|[-*]\s\[ ?\]\s|\[ ?\]\s|[-*]\s)/.exec(v); if (m) return set({ type: m[1].startsWith('#') ? 'head' : m[1].includes('[') ? 'todo' : 'point', text: v.slice(m[1].length) } as Partial<Text>); } if (b.type === 'point' && /^\[ ?\]\s/.test(v)) return set({ type: 'todo', text: v.replace(/^\[ ?\]\s/, '') } as Partial<Text>); const at = (box.current?.querySelector('textarea')?.selectionStart) ?? v.length, sum = at === v.length && v.length > b.text.length && v.endsWith('=') ? finish(v) : undefined; set({ text: sum ?? v }); look(v, at); }} onKeyDown={key} aria-expanded={pop ? !!offer.length : undefined} />
    {pop && !!offer.length && <ul className="link-pop" role="listbox" aria-label={t('Link to')}>{offer.map((o, i) => <li key={o} role="option" aria-selected={i === pop.pick}><button tabIndex={-1} onMouseDown={(e) => { e.preventDefault(); link(o); }}>{o}<span>{space.pages.some((p) => p.title === o) ? t('page') : space.ideas.some((x) => x.name === o) ? t('idea') : t('a new page')}</span></button></li>)}</ul>}</div>;
}

function IdeaBlock({ space, idea, onTry, onDrop }: { space: Space; idea: Idea; onTry: Act['onTry']; onDrop: () => void }) {
  const k = known(idea.id, space.attempts, Date.now()), [more, setMore] = useState(false), mine = space.questions.filter((q) => q.idea === idea.id), others = space.ideas.filter((i) => i.id !== idea.id && !idea.needs?.includes(i.id)), edit = (c: Partial<Idea>) => change(space.id, (s) => ({ ideas: s.ideas.map((i) => (i.id === idea.id ? { ...i, ...c } : i)) }));
  const [ask, setAsk] = useState(''), [answer, setAnswer] = useState(''), [kind, setKind] = useState<Kind>('recall'), name = (i: string) => space.ideas.find((x) => x.id === i)?.name || t('Unnamed idea');
  return <section className="idea" aria-label={idea.name}>
    <div className="idea-in"><div className="idea-mark"><span className="idea-full" aria-hidden="true"><i style={{ transform: `scaleX(${k.full})` }} /></span><Grow className="idea-name" aria-label={t('Idea')} placeholder={t('Name the idea')} value={idea.name} onText={(v) => edit({ name: v })} /></div><Grow className="idea-text" aria-label={t('The idea in one or two sentences')} placeholder={t('Say it in one or two sentences of your own')} value={idea.text} onText={(text) => edit({ text })} />
      <div className="idea-do"><span>{idea.likely && !k.tries ? t('Seems known') : t(levelName[k.level])}{k.lastWrong ? `, ${t('slipped')}` : k.tries && k.chance < .82 ? `, ${t('fading')}` : ''}</span><button onClick={() => onTry(idea.id)}>{t('Try it')}</button>{!!idea.problems?.length && <button onClick={() => onTry(idea.id, 'use')}>{t('Problems')}</button>}<button onClick={() => onTry(idea.id, 'explain')}>{t('Explain it')}</button><button aria-expanded={more} onClick={() => setMore(!more)}>{more ? t('Less') : t('More')}</button></div>
      {more && <div className="idea-more">
        {!!mine.length && <ul>{mine.map((q) => <li key={q.id}><span>{q.held ? t('Kept back: a question you haven’t seen') : q.ask.replace(/```/g, '').trim()}</span><button className="round" aria-label={t('Remove this question')} onClick={() => change(space.id, (s) => ({ questions: s.questions.filter((x) => x.id !== q.id) }))}><Icon name="close" /></button></li>)}</ul>}
        <div className="write-q"><input value={ask} onChange={(e) => setAsk(e.target.value)} aria-label={t('Your question')} placeholder={t('Write a question about it')} /><input value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label={t('The answer')} placeholder={t('The answer')} /><select value={kind} aria-label={t('What it shows')} onChange={(e) => setKind(e.target.value as Kind)}><option value="recall">{t('I remember it')}</option><option value="use">{t('I can use it')}</option></select><button className="btn pale small" disabled={!ask.trim() || !answer.trim()} onClick={() => { change(space.id, (s) => ({ questions: [...s.questions, { id: id(), idea: idea.id, kind, ask: ask.trim(), answer: answer.trim() }] })); setAsk(''); setAnswer(''); }}>{t('Keep')}</button></div>
        <div className="idea-links"><div className="stands"><span>{t('It stands on')}</span>{idea.needs?.map((x) => <button key={x} className="chip" aria-label={t('Remove {idea}', { idea: name(x) })} onClick={() => edit({ needs: idea.needs!.filter((y) => y !== x) })}>{name(x)}<Icon name="close" /></button>)}{!!others.length && <select value="" aria-label={t('Add an idea it stands on')} onChange={(e) => e.target.value && edit({ needs: [...(idea.needs ?? []), e.target.value] })}><option value="">{idea.needs?.length ? t('and…') : t('nothing here')}</option>{others.map((o) => <option key={o.id} value={o.id}>{o.name || t('Unnamed idea')}</option>)}</select>}</div>
          <label><span>{t('Endless problems')}</span><select value={idea.problems?.[0]?.kind ?? ''} onChange={(e) => { const x = kindList.find((y) => y.id === e.target.value); edit({ problems: x ? [{ kind: x.id, level: 1 }] : undefined }); }}><option value="">{t('none')}</option>{[...new Set(kindList.map((x) => x.topic))].map((topic) => <optgroup key={topic} label={t(topic)}>{kindList.filter((x) => x.topic === topic).map((x) => <option key={x.id} value={x.id}>{t(x.name)}</option>)}</optgroup>)}</select></label>
          <button onClick={onDrop}>{t('Remove this idea')}</button></div>
      </div>}</div></section>;
}

/** Reads a line aloud in the language it is written in, when the device has a voice for it. */
function Aloud({ text }: { text: string }) { const r = useReader(guess(text)); return r.voice ? <button onClick={() => (r.busy ? r.stop() : r.say(text))}>{r.busy ? t('Stop reading') : t('Read it aloud')}</button> : null; }
/** What can be done with one block: move it, turn it into something else, take it away. */
function Menu({ b, n, page, space, drop }: { b: Block; n: number; page: Page; space: Space; drop: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null), shut = () => { if (ref.current) ref.current.open = false; }, set = (f: (l: Block[]) => Block[]) => { changePage(space.id, page.id, (p) => ({ blocks: f(p.blocks) })); shut(); }, tool = b.type === 'tool' ? toolOf(b.tool) : undefined;
  const turn = (type: 'text' | 'head' | 'point' | 'todo') => set((l) => l.map((x) => (x.id === b.id && 'text' in x ? ({ id: x.id, type, text: x.text } as Block) : x)));
  return <details ref={ref} className="block-menu" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) shut(); }} onKeyDown={(e) => { if (e.key === 'Escape') { shut(); ref.current?.querySelector('summary')?.focus(); } }}><summary aria-label={t('Move or change this')}><Icon name="more" /></summary><div>
    {n > 0 && <button onClick={() => set((l) => shiftBlock(l, b.id, -1))}>{t('Move up')}</button>}{n < page.blocks.length - 1 && <button onClick={() => set((l) => shiftBlock(l, b.id, 1))}>{t('Move down')}</button>}
    {b.type !== 'idea' && <button onClick={() => set((l) => l.flatMap((x) => (x.id === b.id ? [x, { ...structuredClone(x), id: id() }] : [x])))}>{t('Copy it below')}</button>}
    {'text' in b && !!b.text.trim() && <Aloud text={b.text} />}
    {'text' in b && b.type !== 'quote' && <>{([['text', 'Plain text'], ['head', 'Heading'], ['point', 'Point'], ['todo', 'Something to do']] as const).filter(([x]) => x !== b.type).map(([x, w]) => <button key={x} onClick={() => turn(x)}>{t('Make it: {what}', { what: t(w).toLowerCase() })}</button>)}{b.text.trim() && <button onClick={() => { const iid = id(); change(space.id, (s) => ({ ideas: [...s.ideas, { id: iid, name: b.text.split(/\s+/).slice(0, 6).join(' ').replace(/[.,;:]$/, ''), text: b.text, page: page.id }] })); set((l) => l.map((x) => (x.id === b.id ? { id: x.id, type: 'idea', idea: iid } : x))); }}>{t('Keep it as an idea')}</button>}</>}
    {space.pages.length > 1 && <label>{t('Send to')}<select value="" onChange={(e) => { const to = e.target.value; if (!to) return; change(space.id, (s) => ({ pages: s.pages.map((p) => (p.id === page.id ? { ...p, blocks: p.blocks.length > 1 ? p.blocks.filter((x) => x.id !== b.id) : [blank()] } : p.id === to ? { ...p, blocks: [...p.blocks.filter((x, i, l) => i < l.length - 1 || !('text' in x) || x.text), b, blank()] } : p)), ...(b.type === 'idea' ? { ideas: s.ideas.map((i) => (i.id === b.idea ? { ...i, page: to } : i)) } : {}) })); shut(); }}><option value="">{t('another page')}</option>{space.pages.filter((p) => p.id !== page.id).map((p) => <option key={p.id} value={p.id}>{p.title || t('New page')}</option>)}</select></label>}
    {tool?.shows && !!space.ideas.length && <label>{t('Counts for')}<select value={(b as any).idea ?? ''} onChange={(e) => set((l) => l.map((x) => (x.id === b.id ? ({ ...x, idea: e.target.value || undefined } as Block) : x)))}><option value="">{t('no idea')}</option>{space.ideas.map((i) => <option key={i.id} value={i.id}>{i.name || t('Unnamed idea')}</option>)}</select></label>}
    <button onClick={() => { shut(); drop(); }}>{t('Take it off the page')}</button></div></details>;
}
export const shiftBlock = (l: Block[], b: string, by: number) => { const i = l.findIndex((x) => x.id === b), j = i + by; if (j < 0 || j >= l.length) return l; const m = [...l]; [m[i], m[j]] = [m[j], m[i]]; return m; };

export function Blocks({ space, page, focus, setFocus, onTry, onAdd, onOpen }: { space: Space; page: Page; focus?: string; setFocus: (b?: string | ((was?: string) => string | undefined)) => void } & Act) {
  const drop = (bid: string) => changePage(space.id, page.id, (p) => ({ blocks: p.blocks.length > 1 ? p.blocks.filter((b) => b.id !== bid) : [blank()] })), moved = useRef<string>(undefined), all = useRef<HTMLDivElement>(null);
  useEffect(() => { if (moved.current) { all.current?.querySelector<HTMLElement>(`[data-b="${moved.current}"] textarea`)?.focus({ preventScroll: true }); moved.current = undefined; } });
  return <div className="blocks" ref={all}>{page.blocks.map((b, n) => {
    const tool = b.type === 'tool' ? toolOf(b.tool) : undefined, idea = b.type === 'idea' ? space.ideas.find((i) => i.id === b.idea) : undefined, counts = b.type === 'tool' && b.idea ? space.ideas.find((i) => i.id === b.idea) : undefined, empty = 'text' in b && b.type === 'text' && !b.text, same = { b, n, page, space };
    const off = () => { if (idea) { if (!confirm(t('Remove “{idea}” and its history?', { idea: idea.name || t('Unnamed idea') }))) return; change(space.id, (s) => ({ ideas: s.ideas.filter((i) => i.id !== idea.id).map((i) => (i.needs?.includes(idea.id) ? { ...i, needs: i.needs.filter((x) => x !== idea.id) } : i)), questions: s.questions.filter((q) => q.idea !== idea.id), attempts: s.attempts.filter((a) => a.idea !== idea.id) })); } drop(b.id); };
    return <div key={b.id} data-b={b.id} className={`block ${b.type}${b.type === 'todo' && b.done ? ' done' : ''}`} onKeyDown={(e) => { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moved.current = b.id; changePage(space.id, page.id, (p) => ({ blocks: shiftBlock(p.blocks, b.id, e.key === 'ArrowUp' ? -1 : 1) })); } }}>
      {b.type === 'todo' && <button className={`tickbox${b.done ? ' done' : ''}`} role="checkbox" aria-checked={!!b.done} aria-label={b.text || t('Something to do')} onClick={() => changePage(space.id, page.id, (p) => ({ blocks: p.blocks.map((x) => (x.id === b.id ? { ...b, done: !b.done } : x)) }))}>{b.done && <Icon name="check" />}</button>}
      {'text' in b && b.type !== 'quote' ? <Writing {...same} b={b as Text} focus={focus} setFocus={setFocus} onAdd={onAdd} onOpen={onOpen} drop={() => drop(b.id)} />
        : b.type === 'quote' ? <figure><blockquote>{b.text}</blockquote><figcaption>{space.sources.find((s) => s.id === b.source)?.title ?? t('A source that isn’t here')}</figcaption></figure>
          : idea ? <IdeaBlock space={space} idea={idea} onTry={onTry} onDrop={off} />
            : tool && b.type === 'tool' ? <section className="tool" aria-label={t(tool.name)}><tool.View data={b.data} set={(data) => changePage(space.id, page.id, (p) => ({ blocks: p.blocks.map((x) => (x.id === b.id ? ({ ...x, data } as Block) : x)) }))} proof={(p) => { if (counts) attempt(space.id, { idea: counts.id, kind: p.kind, right: p.right, said: p.said?.slice(0, 1500), cause: p.right ? undefined : p.cause, helped: p.helped }); }} />{counts && <p className="counts">{t('Counts for {idea}', { idea: counts.name })}</p>}</section> : <p className="soft">{t('This piece isn’t here any more.')}</p>}
      {!empty && <Menu {...same} drop={off} />}
    </div>; })}</div>;
}
