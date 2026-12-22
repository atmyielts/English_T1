// Building a lesson: pages, films with questions at chosen seconds, cards, files, checks and
// written tasks. Films are links today; the same blocks take Kleon's own files later.
import React, { useState } from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
import { clockOf, FileView, Film, mediaOf, pictureOf } from '../media.tsx';
import type { Block, Check, Lesson, Stop, Turn, Words } from '../types.ts';
import { Button, Input, Tick, WordsInput } from '../ui.tsx';
import type { Draft } from './Editor.tsx';
import { Options } from './Options.tsx';

const two = () => [{ id: 'a', text: {} }, { id: 'b', text: {} }];
const MAKE: Record<Block['type'], () => Block> = {
  chapter: () => ({ type: 'chapter', text: {} }), text: () => ({ type: 'text', text: {} }), video: () => ({ type: 'video', url: '', text: {} }), picture: () => ({ type: 'picture', url: '', text: {} }), audio: () => ({ type: 'audio', url: '', text: {} }), file: () => ({ type: 'file', url: '', text: {} }),
  steps: () => ({ type: 'steps', items: [{}, {}] }), cards: () => ({ type: 'cards', items: [{ front: {}, back: {} }, { front: {}, back: {} }] }), compare: () => ({ type: 'compare', good: [{}], bad: [{}] }), warning: () => ({ type: 'warning', text: {} }),
  check: () => ({ type: 'check', stem: {}, options: two(), correct: 'a' }), talk: () => ({ type: 'talk', who: {}, turns: [{ id: 't1', stem: {}, options: two(), correct: 'a' }] }), ask: () => ({ type: 'ask', stem: {}, required: true }),
};
const swap = <T,>(rows: T[], index: number, by: number) => { const next = [...rows]; [next[index], next[index + by]] = [next[index + by], next[index]]; return next; };
const put = <T,>(rows: T[], index: number, row: T) => rows.map((one, at) => at === index ? row : one);
/** Reads 1:30 or 90 as seconds. */
const seconds = (text: string) => { const found = /^\s*(?:(\d+):)?(\d{1,4})\s*$/.exec(text); return found ? Number(found[1] ?? 0) * 60 + Number(found[2]) : null; };

function CheckFields({ at, check, set, talk }: { at: string; check: Check; set: (patch: Partial<Check>) => void; talk?: boolean }) {
  const { t } = useSpeak();
  return <><WordsInput name={`${at}.stem`} label={t(talk ? 'w.talk.says' : 'w.q.stem')} value={check.stem} set={(stem) => set({ stem })}/>
    <Options name={`${at}.options`} label={t(talk ? 'w.talk.replies' : 'w.q.options')} max={6} options={check.options} set={(options) => set({ options, correct: options.some((one) => one.id === check.correct) ? check.correct : options[0].id })} mark={(option) => <input type="radio" name={`${at}-right`} aria-label={t('w.q.correct')} checked={check.correct === option.id} onChange={() => set({ correct: option.id })}/>}/>
    <WordsInput name={`${at}.explain`} label={t('w.q.explain')} value={check.explain} set={(explain) => set({ explain })}/></>;
}
function Lines({ at, label, items, set }: { at: string; label?: string; items: Words[]; set: (items: Words[]) => void }) {
  const { t } = useSpeak();
  return <div className="w-blocks-lines">{label && <strong>{label}</strong>}{items.map((item, line) => <div key={line} className="w-line"><WordsInput name={`${at}[${line}]`} label={`${line + 1}`} value={item} set={(text) => set(put(items, line, text))}/>{items.length > 1 && <Button small tone="quiet" aria-label={`${t('ui.remove')}: ${line + 1}`} onClick={() => set(items.filter((_, one) => one !== line))}>×</Button>}</div>)}{items.length < 30 && <Button small onClick={() => set([...items, {}])}>{t('ui.add')}</Button>}</div>;
}
function StopFields({ at, stop, set, remove }: { at: string; stop: Stop; set: (stop: Stop) => void; remove: () => void }) {
  const { t } = useSpeak(), [time, setTime] = useState(clockOf(stop.at));
  return <fieldset className="w-stop"><div className="w-line"><Input name={`${at}.at`} label={t('w.stop.at')} hint={t('w.stop.at.hint')} required value={time} set={(next) => { setTime(next); const value = seconds(next); if (value) set({ ...stop, at: value }); }}/><Button small tone="quiet" aria-label={t('ui.remove')} onClick={remove}>×</Button></div><CheckFields at={at} check={stop} set={(patch) => set({ ...stop, ...patch })}/></fieldset>;
}

function TurnFields({ at, turn, count, set, remove }: { at: string; turn: Turn; count: number; set: (turn: Turn) => void; remove?: () => void }) {
  const { t, say } = useSpeak(), short = (text: string) => text.length > 40 ? `${text.slice(0, 38).trim()}…` : text;
  // An answer to a reply that is no longer there goes with it.
  const change = (patch: Partial<Check>) => { const next = { ...turn, ...patch }; set({ ...next, back: Object.fromEntries(Object.entries(next.back ?? {}).filter(([id]) => next.options.some((one) => one.id === id))) }); };
  return <fieldset className="w-stop"><div className="w-line"><strong>{t('w.talk.turn', { count })}</strong>{remove && <Button small tone="quiet" aria-label={`${t('ui.remove')}: ${count}`} onClick={remove}>×</Button>}</div><CheckFields talk at={at} check={turn} set={change}/>
    {turn.options.map((option, index) => <WordsInput key={option.id} name={`${at}.back.${option.id}`} label={t('w.talk.back', { text: short(say(option.text)) || String(index + 1) })} value={turn.back?.[option.id]} set={(text) => set({ ...turn, back: { ...turn.back, [option.id]: text } })}/>)}</fieldset>;
}

function Fields({ block, at, set }: { block: Block; at: string; set: (block: Block) => void }) {
  const { t, say } = useSpeak();
  switch (block.type) {
    case 'chapter': return <WordsInput name={`${at}.text`} label={t('w.block.page')} hint={t('w.block.page.hint')} value={block.text} set={(text) => set({ ...block, text })}/>;
    case 'text': return <WordsInput long={8} name={`${at}.text`} label={t('w.text')} hint={t('w.rich.hint')} value={block.text} set={(text) => set({ ...block, text })}/>;
    case 'warning': return <WordsInput long={3} name={`${at}.text`} label={t('w.text')} value={block.text} set={(text) => set({ ...block, text })}/>;
    case 'steps': return <Lines at={`${at}.items`} items={block.items} set={(items) => set({ ...block, items })}/>;
    case 'compare': return <><Lines at={`${at}.good`} label={t('lesson.do')} items={block.good} set={(good) => set({ ...block, good })}/><Lines at={`${at}.bad`} label={t('lesson.dont')} items={block.bad} set={(bad) => set({ ...block, bad })}/></>;
    case 'cards': return <div className="w-blocks-lines">{block.items.map((card, index) => <div key={index} className="w-line w-card2"><WordsInput name={`${at}.items[${index}].front`} label={t('w.card.front')} value={card.front} set={(front) => set({ ...block, items: put(block.items, index, { ...card, front }) })}/><WordsInput name={`${at}.items[${index}].back`} label={t('w.card.back')} value={card.back} set={(back) => set({ ...block, items: put(block.items, index, { ...card, back }) })}/>{block.items.length > 1 && <Button small tone="quiet" aria-label={`${t('ui.remove')}: ${index + 1}`} onClick={() => set({ ...block, items: block.items.filter((_, one) => one !== index) })}>×</Button>}</div>)}{block.items.length < 20 && <Button small onClick={() => set({ ...block, items: [...block.items, { front: {}, back: {} }] })}>{t('ui.add')}</Button>}</div>;
    case 'picture': case 'audio': case 'file': return <><Input wide name={`${at}.url`} type="url" label={t('w.url')} hint={t(`w.url.${block.type}`)} required value={block.url} set={(url) => set({ ...block, url })}/><WordsInput name={`${at}.text`} label={t('w.caption')} value={block.text} set={(text) => set({ ...block, text })}/>
      {block.url.startsWith('https://') && (block.type === 'picture' ? <img className="w-seen" src={pictureOf(block.url)} alt="" referrerPolicy="no-referrer"/> : block.type === 'audio' ? <Film url={block.url} title={say(block.text)}/> : <FileView url={block.url} title={say(block.text) || t('media.file')}/>)}</>;
    case 'video': { const stops = block.stops ?? [], media = block.url.startsWith('https://') ? mediaOf(block.url) : null; return <>
      <Input wide name={`${at}.url`} type="url" label={t('w.url.film')} hint={t('w.url.video')} required value={block.url} set={(url) => set({ ...block, url })}/>
      {media && <div className="w-seen"><Film url={block.url} title={say(block.text)}/></div>}
      {media && media.kind !== 'youtube' && media.kind !== 'film' && <p className="hint">{t(media.kind === 'link' ? 'w.url.outside' : 'w.url.frame')}</p>}
      <WordsInput name={`${at}.text`} label={t('w.film.name')} value={block.text} set={(text) => set({ ...block, text })}/>
      <Tick checked={Boolean(block.must)} set={(must) => set({ ...block, must })}>{t('w.film.must')}</Tick>
      <div className="w-blocks-lines"><strong>{t('w.stop.title')}</strong><p className="hint">{t('w.stop.text')}</p>{stops.map((stop, index) => <StopFields key={stop.id} at={`${at}.stops[${index}]`} stop={stop} set={(next) => set({ ...block, stops: put(stops, index, next) })} remove={() => set({ ...block, stops: stops.filter((one) => one.id !== stop.id) })}/>)}
        {stops.length < 20 && <Button small onClick={() => { let n = stops.length + 1; while (stops.some((one) => one.id === `s${n}`)) n++; set({ ...block, stops: [...stops, { id: `s${n}`, at: (stops.at(-1)?.at ?? 0) + 60, stem: {}, options: two(), correct: 'a' }] }); }}>{t('w.stop.add')}</Button>}</div>
      <details><summary>{t('w.film.script')}</summary><WordsInput long={8} name={`${at}.script`} label={t('lesson.script')} hint={t('w.film.script.hint')} value={block.script} set={(script) => set({ ...block, script })}/></details></>; }
    case 'check': return <CheckFields at={at} check={block} set={(patch) => set({ ...block, ...patch })}/>;
    case 'talk': return <><WordsInput name={`${at}.who`} label={t('w.talk.who')} value={block.who} set={(who) => set({ ...block, who })}/><WordsInput long={2} name={`${at}.text`} label={t('w.talk.scene')} value={block.text} set={(text) => set({ ...block, text })}/>
      <div className="w-blocks-lines">{block.turns.map((turn, index) => <TurnFields key={turn.id} at={`${at}.turns[${index}]`} count={index + 1} turn={turn} set={(next) => set({ ...block, turns: put(block.turns, index, next) })} remove={block.turns.length > 1 ? () => set({ ...block, turns: block.turns.filter((one) => one.id !== turn.id) }) : undefined}/>)}
        {block.turns.length < 12 && <Button small onClick={() => { let n = block.turns.length + 1; while (block.turns.some((one) => one.id === `t${n}`)) n++; set({ ...block, turns: [...block.turns, { id: `t${n}`, stem: {}, options: two(), correct: 'a' }] }); }}>{t('w.talk.add')}</Button>}</div>
      <WordsInput long={2} name={`${at}.end`} label={t('w.talk.end')} value={block.end} set={(end) => set({ ...block, end })}/></>;
    case 'ask': return <><WordsInput long={2} name={`${at}.stem`} label={t('w.ask.stem')} hint={t('w.ask.hint')} value={block.stem} set={(stem) => set({ ...block, stem })}/><Tick checked={block.required} set={(required) => set({ ...block, required })}>{t('w.ask.required')}</Tick></>;
  }
}

/** What a closed block says about itself. */
function Gist({ block }: { block: Block }) {
  const { say, t } = useSpeak(), text = block.type === 'talk' ? [say(block.who), say(block.turns[0]?.stem)].filter(Boolean).join(': ') : 'text' in block ? say(block.text) : 'stem' in block ? say(block.stem) : block.type === 'steps' ? block.items.map((one) => say(one)).filter(Boolean).join(', ') : block.type === 'cards' ? block.items.map((one) => say(one.front)).filter(Boolean).join(', ') : block.type === 'compare' ? block.good.map((one) => say(one)).filter(Boolean).join(', ') : '';
  return <small>{text.slice(0, 90) || ('url' in block ? block.url : '')}{block.type === 'video' && block.stops?.length ? ` · ${t('test.questions', { count: block.stops.length })}` : ''}</small>;
}

export function LessonForm({ value, set, library }: Draft) {
  const { t, code } = useSpeak(), row = value as unknown as Lesson, blocks = row.blocks ?? [], save = (next: Block[]) => set({ ...value, blocks: next });
  // Blocks are told apart by their own id; a new one gets its id at once, so it keeps its place.
  const name = (block: Block, index: number) => block.id ?? `b${index + 1}`, [open, setOpen] = useState<string | null>(value.id ? null : name(blocks[0], 0));
  const add = (type: Block['type']) => { const named = blocks.map((block, index) => ({ ...block, id: name(block, index) })); let n = named.length + 1; while (named.some((one) => one.id === `b${n}`)) n++; save([...named, { ...MAKE[type](), id: `b${n}` }]); setOpen(`b${n}`); };
  const button = (type: Block['type']) => <Button key={type} small onClick={() => add(type)}>{code('block', type)}</Button>;
  return <><WordsInput name="title" label={t('w.title')} value={row.title} set={(title) => set({ ...value, title })}/><Input name="minutes" type="number" min={1} max={240} label={t('w.minutes')} value={String(row.minutes)} set={(minutes) => set({ ...value, minutes: Number(minutes) })}/>
    <div className="wide w-blocks">{blocks.map((block, index) => { const id = name(block, index), here = open === id; return <section key={id} className={block.type === 'chapter' ? 'page' : undefined}><header><button type="button" className="w-block-open" aria-expanded={here} onClick={() => setOpen(here ? null : id)}><strong>{code('block', block.type)}</strong>{!here && <Gist block={block}/>}</button><span><Button small disabled={!index} aria-label={t('ui.up')} onClick={() => save(swap(blocks, index, -1))}>↑</Button><Button small disabled={index === blocks.length - 1} aria-label={t('ui.down')} onClick={() => save(swap(blocks, index, 1))}>↓</Button><Button small aria-label={t('ui.remove')} onClick={() => save(blocks.filter((_, one) => one !== index))}>×</Button></span></header>
      {here && <Fields block={block} at={`blocks[${index}]`} set={(next) => save(put(blocks, index, next))}/>}</section>; })}</div>
    <div className="wide w-addbox">{([['w.add.show', ['chapter', 'text', 'video', 'picture', 'audio', 'file']], ['w.add.explain', ['steps', 'cards', 'compare', 'warning']], ['w.add.check', ['check', 'talk', 'ask']]] as [Key, Block['type'][]][]).map(([label, types]) => <div key={label} className="w-adds"><span>{t(label)}</span>{types.filter((type) => type !== 'talk' || library.articles).map(button)}</div>)}</div></>;
}
