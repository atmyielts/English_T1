// Writing one piece of the library. Each kind has its own form; all of them save, approve and
// archive the same way.
import React, { useState, type ReactNode } from 'react';
import { Lesson as LessonView, Question as QuestionView } from '../content.tsx';
import { useSpeak } from '../i18n/index.ts';
import { navigate } from '../router.tsx';
import type { BankQuestion, Block, Competency, InterviewPlan, Lesson, Library, OfferLetter, Option, Programme, QuestionType, Test, Words } from '../types.ts';
import { Actions, Button, Choose, Confirm, cx, Form, Input, Tag, Trouble, useAct, useLoad, Wait, WeekDays, WordsInput } from '../ui.tsx';
import { KINDS, type Kind } from './Library.tsx';
import { MODES, QUESTION_TYPES } from './lists.ts';
import { TermsFields } from './Offer.tsx';
import { Page, Panel, useRead, useWork } from './parts.tsx';
import { StepsEditor } from './Steps.tsx';

type Row = { id?: string; status?: string; kind?: string; title?: Words; name?: string; item?: { stem: Words } } & Record<string, unknown>;
interface Draft { value: Row; set: (value: Row) => void; library: Library }
const BLANK: Record<Kind, Row> = {
  lessons: { title: {}, minutes: 5, blocks: [{ type: 'text', text: {} }] },
  questions: { skill: '', type: 'single_choice', points: 1, item: { stem: {}, options: [{ id: 'a', text: {} }, { id: 'b', text: {} }, { id: 'c', text: {} }] }, answer: { correct: ['a'] } } as Row,
  tests: { title: {}, minutes: 15, skills: [], review_margin: 10 },
  programmes: { kind: 'hiring', name: '', description: '', duration_days: 10, work_days: [1, 2, 3, 4, 5], day_start: '09:00', day_end: '18:00', items: [] },
  interviews: { name: '', minutes: 45, mode: 'onsite', guide: '', competencies: [{ id: 'c1', name: '', weight: 1, question: '', low: '', high: '' }] },
  offers: { name: '', body: '', terms: {}, valid_days: 7 },
};

export default function Editor({ kind, id }: { kind: string; id: string }) {
  const { t } = useSpeak(), { org } = useWork(), known = (KINDS as readonly string[]).includes(kind), library = useRead<Library>('library'), row = useLoad<{ row: Row }>(known && id !== 'new' ? `orgs/${org.id}/kleon/library/${kind}/${id}` : null);
  if (!known) return <p className="w-nothing">{t('ui.missing')}</p>;
  if (!library.data || (id !== 'new' && !row.data)) return <Wait of={row.error ? row : library.error ? library : { ...library, data: null }}/>;
  return <Open kind={kind as Kind} before={row.data?.row} library={library.data}/>;
}

function Open({ kind, before, library }: { kind: Kind; before?: Row; library: Library }) {
  const { t, say } = useSpeak(), { to, call } = useWork(), act = useAct(), [value, setValue] = useState<Row>(before ?? { ...BLANK[kind], ...(kind === 'tests' ? { skills: [...new Set(library.questions.map((row) => row.skill))].slice(0, 1).map((skill) => ({ skill, count: 5, weight: 1, pass: 60 })) } : {}) }), [saved, setSaved] = useState(Boolean(before)), [remove, setRemove] = useState(false);
  const set = (next: Row) => { setValue(next); setSaved(false); }, checks = kind === 'lessons' || kind === 'questions', back = to(`library?tab=${kind}`), Fields = FORMS[kind];
  const save = async (approve: boolean) => { const { row } = await call<{ row: Row }>(`library/${kind}${before ? `/${before.id}` : ''}`, before ? 'PUT' : 'POST', { ...value, approve }); setSaved(true); if (before) setValue(row); else navigate(to(`library/${kind}/${row.id}`), { replace: true }); };
  return <Page title={(kind === 'questions' ? t(before ? 'w.lib.question' : 'w.lib.new.questions') : say(value.title) || value.name) || t(`w.lib.new.${kind}`)} back={[back, t('w.nav.library')]} tag={checks && before && <Tag tone={value.status === 'approved' ? 'good' : 'warn'}>{t(value.status === 'approved' ? 'w.approved' : 'w.draft')}</Tag>}>
    <div className={cx('w-write', checks && 'both')}>
      <Panel><Form act={act} onSubmit={() => save(checks)}><Fields value={value} set={set} library={library}/>
        {checks && <p className="hint">{t('w.lib.approve.hint')}</p>}
        <Actions><Button type="submit" tone="main" disabled={act.busy}>{t(saved && (!checks || value.status === 'approved') ? 'ui.saved' : checks ? 'w.lib.approve' : 'ui.save')}</Button>{checks && <Button disabled={act.busy} onClick={() => void act.run(() => save(false))}>{t(saved && value.status === 'draft' ? 'ui.saved' : 'w.lib.keep')}</Button>}{before && <Button tone="quiet" onClick={() => setRemove(true)}>{t('w.lib.archive')}</Button>}</Actions></Form></Panel>
      {checks && <aside><h2>{t('w.lib.preview')}</h2>{kind === 'lessons' ? <LessonView key={JSON.stringify(value.blocks)} blocks={value.blocks as Block[]}/> : <Try value={value as unknown as BankQuestion}/>}</aside>}
    </div>
    {remove && before && <Confirm title={t('w.lib.archive')} text={t('w.lib.archive.text')} yes={t('w.lib.archive')} act={act} close={() => setRemove(false)} run={async () => { await call(`library/${kind}/${before.id}/status`, 'POST', { status: 'archived' }); navigate(back); }}/>}
    <Trouble act={{ error: '' }}/>
  </Page>;
}
function Try({ value }: { value: BankQuestion }) {
  const [answer, setAnswer] = useState<unknown>(undefined);
  return <QuestionView key={value.type} question={{ id: 'preview', type: value.type, item: value.item, points: value.points }} value={answer} set={setAnswer}/>;
}

const FORMS: Record<Kind, (draft: Draft) => ReactNode> = {
  lessons: LessonForm, questions: QuestionForm, tests: TestForm, programmes: ProgrammeForm, interviews: InterviewForm, offers: OfferForm,
};
const LETTERS = 'abcdefghij';
const free = (options: Option[]) => [...LETTERS].find((letter) => !options.some((row) => row.id === letter)) ?? `o${options.length + 1}`;

/** Options with a mark beside the right one; what the mark means depends on the question. */
function Options({ name, label, options, set, mark, max = 10 }: { name: string; label: string; options: Option[]; set: (options: Option[]) => void; mark?: (option: Option, index: number) => ReactNode; max?: number }) {
  const { t } = useSpeak();
  return <fieldset className="wide w-options"><legend className="label">{label}</legend>{options.map((row, index) => <div key={row.id}>{mark?.(row, index)}<WordsInput name={`${name}[${index}].text`} label={`${index + 1}`} value={row.text} set={(text) => set(options.map((one, at) => at === index ? { ...one, text } : one))}/>{options.length > 2 && <Button small tone="quiet" aria-label={`${t('ui.remove')}: ${index + 1}`} onClick={() => set(options.filter((_, at) => at !== index))}>×</Button>}</div>)}{options.length < max && <Button small onClick={() => set([...options, { id: free(options), text: {} }])}>{t('ui.add')}</Button>}</fieldset>;
}

function LessonForm({ value, set }: Draft) {
  const { t, code } = useSpeak(), row = value as unknown as Lesson, blocks = row.blocks ?? [], put = (next: Block[]) => set({ ...value, blocks: next }), change = (index: number, block: Block) => put(blocks.map((one, at) => at === index ? block : one)), move = (index: number, by: number) => { const next = [...blocks]; [next[index], next[index + by]] = [next[index + by], next[index]]; put(next); };
  const make: Record<Block['type'], () => Block> = { text: () => ({ type: 'text', text: {} }), warning: () => ({ type: 'warning', text: {} }), steps: () => ({ type: 'steps', items: [{}, {}] }), picture: () => ({ type: 'picture', url: '', text: {} }), video: () => ({ type: 'video', url: '', text: {} }), check: () => ({ type: 'check', stem: {}, options: [{ id: 'a', text: {} }, { id: 'b', text: {} }], correct: 'a' }) };
  return <><WordsInput name="title" label={t('w.title')} value={row.title} set={(title) => set({ ...value, title })}/><Input name="minutes" type="number" min={1} max={240} label={t('w.minutes')} value={String(row.minutes)} set={(minutes) => set({ ...value, minutes: Number(minutes) })}/>
    <div className="wide w-blocks">{blocks.map((block, index) => { const at = `blocks[${index}]`; return <section key={index}><header><strong>{code('block', block.type)}</strong><span><Button small disabled={!index} aria-label={t('ui.up')} onClick={() => move(index, -1)}>↑</Button><Button small disabled={index === blocks.length - 1} aria-label={t('ui.down')} onClick={() => move(index, 1)}>↓</Button><Button small aria-label={t('ui.remove')} onClick={() => put(blocks.filter((_, one) => one !== index))}>×</Button></span></header>
      {(block.type === 'picture' || block.type === 'video') && <Input name={`${at}.url`} type="url" label={t('w.url')} hint={t('w.url.hint')} required value={block.url} set={(url) => change(index, { ...block, url })}/>}
      {'text' in block && <WordsInput long={block.type === 'text' ? 5 : 2} name={`${at}.text`} label={t(block.type === 'picture' || block.type === 'video' ? 'w.caption' : 'w.text')} value={block.text} set={(text) => change(index, { ...block, text })}/>}
      {block.type === 'steps' && <>{block.items.map((item, line) => <div key={line} className="w-line"><WordsInput name={`${at}.items[${line}]`} label={`${line + 1}`} value={item} set={(text) => change(index, { ...block, items: block.items.map((one, n) => n === line ? text : one) })}/>{block.items.length > 1 && <Button small tone="quiet" aria-label={t('ui.remove')} onClick={() => change(index, { ...block, items: block.items.filter((_, n) => n !== line) })}>×</Button>}</div>)}<Button small onClick={() => change(index, { ...block, items: [...block.items, {}] })}>{t('ui.add')}</Button></>}
      {block.type === 'check' && <><WordsInput name={`${at}.stem`} label={t('w.q.stem')} value={block.stem} set={(stem) => change(index, { ...block, stem })}/><Options name={`${at}.options`} label={t('w.q.options')} max={6} options={block.options} set={(options) => change(index, { ...block, options, correct: options.some((one) => one.id === block.correct) ? block.correct : options[0].id })} mark={(option) => <input type="radio" name={`${at}-right`} aria-label={t('w.q.correct')} checked={block.correct === option.id} onChange={() => change(index, { ...block, correct: option.id })}/>}/><WordsInput name={`${at}.explain`} label={t('w.q.explain')} value={block.explain} set={(explain) => change(index, { ...block, explain })}/></>}
    </section>; })}</div>
    <div className="wide w-adds"><span>{t('ui.add')}:</span>{(Object.keys(make) as Block['type'][]).map((type) => <Button key={type} small onClick={() => put([...blocks, make[type]()])}>{code('block', type)}</Button>)}</div></>;
}

function QuestionForm({ value, set, library }: Draft) {
  const { t, code } = useSpeak(), row = value as unknown as BankQuestion, { item, answer, type } = row, put = (patch: Partial<BankQuestion>) => set({ ...value, ...patch } as unknown as Row), setItem = (patch: Partial<typeof item>) => put({ item: { ...item, ...patch } }), setAnswer = (patch: Partial<typeof answer>) => put({ answer: { ...answer, ...patch } });
  const options = item.options ?? [], keep = { stem: item.stem, ...(item.case ? { case: item.case } : {}) }, two: Option[] = options.length >= 2 ? options : [{ id: 'a', text: {} }, { id: 'b', text: {} }], explain = answer.explain ? { explain: answer.explain } : {};
  // Another type keeps the words already written and starts its own key.
  const change = (next: QuestionType) => { const own: Partial<BankQuestion> = next === 'true_false' ? { item: keep, answer: { value: true } } : next === 'numeric' ? { item: keep, answer: { value: 0, tolerance: 0 } } : next === 'short_answer' ? { item: keep, answer: { accept: [''] } } : next === 'written' ? { item: keep, answer: { rubric: [{ id: 'r1', text: '', points: 2 }] } }
    : next === 'matching' ? { item: { ...keep, left: [{ id: 'l1', text: {} }, { id: 'l2', text: {} }], right: [{ id: 'r1', text: {} }, { id: 'r2', text: {} }] }, answer: { pairs: { l1: 'r1', l2: 'r2' } } } : { item: { ...keep, options: two }, answer: next === 'ordering' ? { order: two.map((one) => one.id) } : next === 'scenario' ? { scores: Object.fromEntries(two.map((one, index) => [one.id, index ? 0 : 100])) } : { correct: [two[0].id] } }; put({ type: next, ...own, answer: { ...own.answer, ...explain } }); };
  const setOptions = (next: Option[]) => { const ids = next.map((one) => one.id); put({ item: { ...item, options: next }, answer: { ...answer, ...(type === 'ordering' ? { order: ids } : type === 'scenario' ? { scores: Object.fromEntries(ids.map((id) => [id, answer.scores?.[id] ?? 0])) } : { correct: (answer.correct ?? []).filter((id) => ids.includes(id)) }) } }); };
  const pair = (side: 'left' | 'right', index: number, text: Words) => setItem({ [side]: (item[side] ?? []).map((one, at) => at === index ? { ...one, text } : one) }), pairs = item.left ?? [], rubric = answer.rubric ?? [], skills = [...new Set(library.questions.map((one) => one.skill))];
  return <><Choose name="type" label={t('w.q.type')} value={type} set={change} options={QUESTION_TYPES.map((id) => [id, code('type', id)] as const)}/><Input name="skill" label={t('w.skill')} hint={t('w.skill.hint')} list="skills" required value={row.skill} set={(skill) => put({ skill })}/><datalist id="skills">{skills.map((id) => <option key={id} value={id}>{code('skill', id)}</option>)}</datalist><Input name="points" type="number" min={1} max={100} label={t('w.q.points')} value={String(row.points)} set={(points) => put({ points: Number(points) })}/>
    <WordsInput long={3} name="item.stem" label={t('w.q.stem')} value={item.stem} set={(stem) => setItem({ stem })}/>
    {(type === 'single_choice' || type === 'multi_choice') && <Options name="item.options" label={t('w.q.options')} options={options} set={setOptions} mark={(option) => <input type={type === 'multi_choice' ? 'checkbox' : 'radio'} name="right" aria-label={t('w.q.correct')} checked={answer.correct?.includes(option.id) ?? false} onChange={(event) => setAnswer({ correct: type === 'single_choice' ? [option.id] : event.target.checked ? [...answer.correct ?? [], option.id] : (answer.correct ?? []).filter((id) => id !== option.id) })}/>}/>}
    {type === 'ordering' && <Options name="item.options" label={t('w.q.order')} options={options} set={setOptions}/>}
    {type === 'scenario' && <Options name="item.options" label={t('w.q.scores')} options={options} set={setOptions} mark={(option) => <input className="w-score" type="number" min={0} max={100} aria-label={t('w.q.score')} value={answer.scores?.[option.id] ?? 0} onChange={(event) => setAnswer({ scores: { ...answer.scores, [option.id]: Number(event.target.value) } })}/>}/>}
    {type === 'true_false' && <Choose label={t('w.answer.right')} value={String(answer.value)} set={(next) => setAnswer({ value: next === 'true' })} options={[['true', t('q.true')], ['false', t('q.false')]]}/>}
    {type === 'numeric' && <><Input name="answer.value" type="number" label={t('w.answer.right')} required value={String(answer.value)} set={(next) => setAnswer({ value: next === '' ? undefined : Number(next) })}/><Input name="answer.tolerance" type="number" min={0} label={t('w.q.tolerance')} value={String(answer.tolerance ?? 0)} set={(next) => setAnswer({ tolerance: Number(next) })}/><Input name="item.unit" label={t('w.q.unit')} value={item.unit ?? ''} set={(unit) => setItem({ unit: unit || undefined })}/></>}
    {type === 'short_answer' && <Input long={3} name="answer.accept" label={t('w.q.accept')} hint={t('w.q.accept.hint')} required value={(answer.accept ?? []).join('\n')} set={(next) => setAnswer({ accept: next.split('\n') })}/>}
    {type === 'matching' && <fieldset className="wide w-options"><legend className="label">{t('w.q.pairs')}</legend>{pairs.map((left, index) => { const right = item.right?.[index]; return <div key={left.id} className="w-pair"><WordsInput name={`item.left[${index}].text`} label={`${index + 1}`} value={left.text} set={(text) => pair('left', index, text)}/><WordsInput name={`item.right[${index}].text`} label="→" value={right?.text} set={(text) => pair('right', index, text)}/>{pairs.length > 2 && <Button small tone="quiet" aria-label={t('ui.remove')} onClick={() => { const left_ = pairs.filter((_, at) => at !== index), right_ = (item.right ?? []).filter((_, at) => at !== index); put({ item: { ...item, left: left_, right: right_ }, answer: { ...answer, pairs: Object.fromEntries(left_.map((one, at) => [one.id, right_[at].id])) } }); }}>×</Button>}</div>; })}
      {pairs.length < 8 && <Button small onClick={() => { let n = pairs.length + 1; while (pairs.some((one) => one.id === `l${n}`)) n++; put({ item: { ...item, left: [...pairs, { id: `l${n}`, text: {} }], right: [...item.right ?? [], { id: `r${n}`, text: {} }] }, answer: { ...answer, pairs: { ...answer.pairs, [`l${n}`]: `r${n}` } } }); }}>{t('ui.add')}</Button>}</fieldset>}
    {type === 'written' && <fieldset className="wide w-options"><legend className="label">{t('w.q.rubric')}</legend>{rubric.map((line, index) => <div key={line.id}><Input wide label={t('w.q.rubric.line')} required value={line.text} set={(text) => setAnswer({ rubric: rubric.map((one, at) => at === index ? { ...one, text } : one) })}/><input className="w-score" type="number" min={1} max={20} aria-label={t('w.q.points')} value={line.points} onChange={(event) => setAnswer({ rubric: rubric.map((one, at) => at === index ? { ...one, points: Number(event.target.value) } : one) })}/>{rubric.length > 1 && <Button small tone="quiet" aria-label={t('ui.remove')} onClick={() => setAnswer({ rubric: rubric.filter((_, at) => at !== index) })}>×</Button>}</div>)}<Button small onClick={() => { let n = rubric.length + 1; while (rubric.some((one) => one.id === `r${n}`)) n++; setAnswer({ rubric: [...rubric, { id: `r${n}`, text: '', points: 1 }] }); }}>{t('ui.add')}</Button></fieldset>}
    <details className="wide"><summary>{t('w.more')}</summary><div className="form"><WordsInput long={4} name="item.case" label={t('w.q.case')} value={item.case} set={(text) => setItem({ case: Object.keys(text).length ? text : undefined })}/><Input wide name="item.picture" type="url" label={t('w.q.picture')} hint={t('w.url.hint')} value={item.picture ?? ''} set={(picture) => setItem({ picture: picture || undefined })}/></div></details>
    <WordsInput long={2} name="answer.explain" label={t('w.q.explain')} value={answer.explain} set={(text) => setAnswer({ explain: text })}/></>;
}

function TestForm({ value, set, library }: Draft) {
  const { t, code } = useSpeak(), row = value as unknown as Test, have = (skill: string) => library.questions.filter((one) => one.skill === skill && one.status === 'approved').length, all = [...new Set([...library.questions.map((one) => one.skill), ...row.skills.map((one) => one.skill)])], put = (skills: Test['skills']) => set({ ...value, skills }), change = (index: number, patch: Partial<Test['skills'][number]>) => put(row.skills.map((one, at) => at === index ? { ...one, ...patch } : one)), rest = all.filter((skill) => !row.skills.some((one) => one.skill === skill));
  return <><WordsInput name="title" label={t('w.title')} value={row.title} set={(title) => set({ ...value, title })}/><Input name="minutes" type="number" min={1} max={240} label={t('w.minutes')} value={String(row.minutes)} set={(minutes) => set({ ...value, minutes: Number(minutes) })}/><Input name="review_margin" type="number" min={0} max={40} label={t('w.test.margin')} hint={t('w.test.margin.hint')} value={String(row.review_margin)} set={(margin) => set({ ...value, review_margin: Number(margin) })}/>
    <fieldset className="wide w-options"><legend className="label">{t('w.test.skills')}</legend>{row.skills.map((one, index) => <div key={one.skill} className="w-skill"><strong>{code('skill', one.skill)}<small className={cx(have(one.skill) < one.count && 'bad')}>{t('w.test.have', { count: have(one.skill) })}</small></strong><Input name={`skills[${index}].count`} type="number" min={1} max={40} label={t('w.test.count')} value={String(one.count)} set={(count) => change(index, { count: Number(count) })}/><Input name={`skills[${index}].pass`} type="number" min={1} max={100} label={t('w.test.pass')} value={String(one.pass)} set={(pass) => change(index, { pass: Number(pass) })}/><Input name={`skills[${index}].weight`} type="number" min={1} max={10} label={t('w.test.weight')} value={String(one.weight)} set={(weight) => change(index, { weight: Number(weight) })}/><Button small tone="quiet" aria-label={t('ui.remove')} onClick={() => put(row.skills.filter((_, at) => at !== index))}>×</Button></div>)}
      {rest.length > 0 ? <select aria-label={t('w.test.add')} value="" onChange={(event) => put([...row.skills, { skill: event.target.value, count: 5, weight: 1, pass: 60 }])}><option value="">{t('w.test.add')}</option>{rest.map((skill) => <option key={skill} value={skill}>{code('skill', skill)} ({have(skill)})</option>)}</select> : !all.length && <p className="hint">{t('w.test.none')}</p>}</fieldset></>;
}

function ProgrammeForm({ value, set, library }: Draft) {
  const { t } = useSpeak(), row = value as unknown as Programme, put = (patch: Partial<Programme>) => set({ ...value, ...patch } as unknown as Row);
  return <>{!value.id && <Choose name="kind" label={t('w.kind')} value={row.kind} set={(kind) => put({ kind, items: [] })} options={[['hiring', t('w.vac.path')], ['onboarding', t('w.nav.days')]]}/>}<Input wide name="name" label={t('w.title')} required value={row.name} set={(name) => put({ name })}/><Input long={2} name="description" label={t('w.note')} value={row.description ?? ''} set={(description) => put({ description })}/>
    {row.kind === 'onboarding' && <><Input name="duration_days" type="number" min={1} max={365} label={t('w.prog.length')} hint={t('w.prog.length.hint')} value={String(row.duration_days)} set={(days) => put({ duration_days: Number(days) })}/><Input name="day_start" type="time" label={t('w.prog.start')} value={row.day_start} set={(day_start) => put({ day_start })}/><Input name="day_end" type="time" label={t('w.prog.end')} value={row.day_end} set={(day_end) => put({ day_end })}/><WeekDays label={t('w.prog.days')} value={row.work_days} set={(work_days) => put({ work_days })}/></>}
    <h3>{t(row.kind === 'hiring' ? 'w.steps.title' : 'w.prog.plan')}</h3><StepsEditor kind={row.kind} library={library} items={row.items} set={(items) => put({ items })} days={row.duration_days}/></>;
}

function InterviewForm({ value, set }: Draft) {
  const { t, code } = useSpeak(), row = value as unknown as InterviewPlan, put = (patch: Partial<InterviewPlan>) => set({ ...value, ...patch } as unknown as Row), change = (index: number, patch: Partial<Competency>) => put({ competencies: row.competencies.map((one, at) => at === index ? { ...one, ...patch } : one) });
  const add = () => { let n = row.competencies.length + 1; while (row.competencies.some((one) => one.id === `c${n}`)) n++; put({ competencies: [...row.competencies, { id: `c${n}`, name: '', weight: 1, question: '', low: '', high: '' }] }); };
  return <><Input wide name="name" label={t('w.title')} required value={row.name} set={(name) => put({ name })}/><Choose name="mode" label={t('w.meet.mode')} value={row.mode} set={(mode) => put({ mode })} options={MODES.map((id) => [id, code('mode', id)] as const)}/><Input name="minutes" type="number" min={10} max={480} label={t('w.minutes')} value={String(row.minutes)} set={(minutes) => put({ minutes: Number(minutes) })}/><Input long={3} name="guide" label={t('w.guide')} hint={t('w.guide.hint')} value={row.guide ?? ''} set={(guide) => put({ guide })}/>
    <h3>{t('w.comp.title')}</h3>{row.competencies.map((one, index) => { const at = `competencies[${index}]`; return <fieldset key={one.id} className="wide w-item form"><Input name={`${at}.name`} label={t('w.comp.name')} required value={one.name} set={(name) => change(index, { name })}/><Input name={`${at}.weight`} type="number" min={1} max={5} label={t('w.test.weight')} value={String(one.weight)} set={(weight) => change(index, { weight: Number(weight) })}/><Input wide name={`${at}.question`} label={t('w.comp.ask')} value={one.question} set={(question) => change(index, { question })}/><Input name={`${at}.low`} label={t('w.comp.low')} value={one.low} set={(low) => change(index, { low })}/><Input name={`${at}.high`} label={t('w.comp.high')} value={one.high} set={(high) => change(index, { high })}/>{row.competencies.length > 1 && <div className="full"><Button small onClick={() => put({ competencies: row.competencies.filter((_, n) => n !== index) })}>{t('ui.remove')}</Button></div>}</fieldset>; })}
    {row.competencies.length < 10 && <div className="full"><Button small onClick={add}>{t('ui.add')}</Button></div>}</>;
}

function OfferForm({ value, set }: Draft) {
  const { t } = useSpeak(), row = value as unknown as OfferLetter, put = (patch: Partial<OfferLetter>) => set({ ...value, ...patch } as unknown as Row);
  return <><Input name="name" label={t('w.title')} required value={row.name} set={(name) => put({ name })}/><Input name="valid_days" type="number" min={1} max={90} label={t('w.offer.valid')} value={String(row.valid_days)} set={(days) => put({ valid_days: Number(days) })}/><Input long={12} name="body" label={t('w.offer.letter')} hint={t('w.offer.fill')} required value={row.body} set={(body) => put({ body })}/><TermsFields value={row.terms} set={(terms) => put({ terms })}/></>;
}
