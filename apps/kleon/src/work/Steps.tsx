// The company's own programme, line by line: what happens, in which order, on which day, how long
// it takes and who confirms it. Used for hiring steps and for the first days.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { HiringStep, Library, OnboardingItem } from '../types.ts';
import { Button, Choose, Input, Tick, WordsInput } from '../ui.tsx';
import { ENGLISH_LEVELS } from './lists.ts';

const HIRING = ['course', 'lesson', 'test', 'english', 'interview', 'info'] as const;
const FIRST = ['course', 'lesson', 'document', 'task', 'session', 'checkin', 'quiz'] as const;
type Item = HiringStep | OnboardingItem;
/** Ids stay with their step: applicants' progress is kept under them. */
const fresh = (items: Item[], letter: string) => { let at = items.length + 1; while (items.some((row) => row.id === `${letter}${at}`)) at++; return `${letter}${at}`; };

export function StepsEditor({ kind, items, set, library, days = 30 }: { kind: 'hiring' | 'onboarding'; items: Item[]; set: (items: Item[]) => void; library: Library; days?: number }) {
  const { t, code, say } = useSpeak(), hiring = kind === 'hiring', group = hiring ? 'step' : 'item';
  const change = (index: number, patch: Partial<OnboardingItem & HiringStep>) => set(items.map((row, at) => at === index ? { ...row, ...patch } as Item : row)), move = (index: number, by: number) => { const next = [...items]; [next[index], next[index + by]] = [next[index + by], next[index]]; set(next); };
  const refs = (which: string) => which === 'course' ? library.courses.map((row) => [row.id, say(row.title)] as const) : which === 'lesson' ? library.lessons.map((row) => [row.id, `${say(row.title)}${row.status === 'draft' ? ` (${t('w.draft')})` : ''}`] as const) : which === 'test' || which === 'quiz' ? library.tests.map((row) => [row.id, say(row.title)] as const) : which === 'interview' ? library.interviews.map((row) => [row.id, row.name] as const) : null;
  const add = (which: string) => {
    const first = refs(which)?.[0], title = first && which === 'course' ? library.courses.find((row) => row.id === first[0])!.title : first && which === 'lesson' ? library.lessons.find((row) => row.id === first[0])!.title : first && (which === 'test' || which === 'quiz') ? library.tests.find((row) => row.id === first[0])!.title : {};
    set([...items, hiring ? { id: fresh(items, 's'), kind: which as HiringStep['kind'], title, ref: first?.[0] ?? null, due_days: null, ...(which === 'english' ? { level: 'b1' as const } : {}) }
      : { id: fresh(items, 'i'), kind: which as OnboardingItem['kind'], title, ref: first?.[0] ?? null, day: (items.at(-1) as OnboardingItem | undefined)?.day ?? 1, start_time: null, minutes: null, required: true, signoff: which === 'task' }]);
  };
  return <div className="wide w-editor">
    <ol>{items.map((row, index) => { const options = refs(row.kind), first = row as OnboardingItem, step = row as HiringStep; return <li key={row.id}><details open={!say(row.title) || undefined}>
      <summary><span className="w-dot" aria-hidden="true">{hiring ? index + 1 : first.day}</span><span><strong>{say(row.title) || code(group, row.kind)}</strong><small>{code(group, row.kind)}{!hiring && ` · ${t('w.day.n', { count: first.day })}`}{!hiring && first.start_time && ` · ${first.start_time}`}{!hiring && first.minutes && ` · ${t('ui.minutes', { count: first.minutes })}`}</small></span></summary>
      <div className="form">
        <WordsInput name={`items[${index}].title`} label={t('w.title')} value={row.title} set={(title) => change(index, { title })}/>
        {options && (options.length ? <Choose wide name={`items[${index}].ref`} label={t('w.from_library')} value={row.ref ?? ''} set={(ref) => change(index, { ref })} empty={t('w.choose')} options={options}/> : <p className="note">{t('w.from_library.none')}</p>)}
        {row.kind === 'english' && <Choose label={t('w.level')} value={step.level ?? 'b1'} set={(level) => change(index, { level })} options={ENGLISH_LEVELS.map((id) => [id, id.toUpperCase()] as const)}/>}
        {hiring ? <Input name={`items[${index}].due_days`} type="number" min={1} max={60} label={t('w.due')} value={String(step.due_days ?? '')} set={(value) => change(index, { due_days: value ? Number(value) : null })}/> : <>
          <Input name={`items[${index}].day`} type="number" min={1} max={days} label={t('w.day')} required value={String(first.day)} set={(value) => change(index, { day: Number(value) })}/>
          <Input name={`items[${index}].start_time`} type="time" label={t('w.clock')} value={first.start_time ?? ''} set={(value) => change(index, { start_time: value || null })}/>
          <Input name={`items[${index}].minutes`} type="number" min={1} max={720} label={t('w.minutes')} value={String(first.minutes ?? '')} set={(value) => change(index, { minutes: value ? Number(value) : null })}/></>}
        {(row.kind === 'info' || (!hiring && !['course', 'lesson', 'quiz'].includes(row.kind))) && <WordsInput long={4} name={`items[${index}].text`} label={t(row.kind === 'document' ? 'w.document' : 'w.text')} value={row.text} set={(text) => change(index, { text })}/>}
        {!hiring && <div className="full w-ticks"><Tick checked={first.required} set={(required) => change(index, { required })}>{t('w.required')}</Tick>{['task', 'session', 'checkin'].includes(row.kind) && <Tick checked={first.signoff} set={(signoff) => change(index, { signoff })}>{t('w.signoff')}</Tick>}</div>}
        <div className="actions"><Button small disabled={index === 0} onClick={() => move(index, -1)}>{t('ui.up')}</Button><Button small disabled={index === items.length - 1} onClick={() => move(index, 1)}>{t('ui.down')}</Button><Button small onClick={() => set(items.filter((_, at) => at !== index))}>{t('ui.remove')}</Button></div>
      </div></details></li>; })}</ol>
    <div className="w-adds"><span>{t('ui.add')}:</span>{(hiring ? HIRING : FIRST).map((id) => <Button key={id} small onClick={() => add(id)}>{code(group, id)}</Button>)}</div>
  </div>;
}
