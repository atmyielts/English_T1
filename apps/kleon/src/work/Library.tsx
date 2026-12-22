// The company's own material: lessons, questions, tests, programmes, interview plans and offer
// letters. Nothing reaches an applicant before a named person approves it.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { BankQuestion, Library as Data } from '../types.ts';
import { Actions, Button, Choose, Dialog, Form, Go, Input, LOCALES, Tabs, Tag, Trouble, useAct, Wait } from '../ui.tsx';
import { Bring, type Way } from './Bring.tsx';
import { MediaList } from './Media.tsx';
import { Packs } from './Packs.tsx';
import { Nothing, Page, Panel, useRead, useWork } from './parts.tsx';
import { Paste } from './Paste.tsx';

export const KINDS = ['courses', 'programmes', 'lessons', 'articles', 'questions', 'tests', 'interviews', 'offers'] as const;
export type Kind = (typeof KINDS)[number];
const odd = (row: BankQuestion) => row.status === 'approved' && row.asked >= 15 && (row.earned / row.asked < .25 || row.earned / row.asked > .97);

export default function Library() {
  const { t, code, say, num, day } = useSpeak(), { to, hr, call } = useWork(), { query } = useLocation(), read = useRead<Data>('library'), act = useAct(), [open, setOpen] = useState<'' | 'packs' | 'draft' | 'paste' | 'bring'>(''), [find, setFind] = useState(''), [skill, setSkill] = useState('');
  const asked = query.get('tab'), media = asked === 'media', tab = (KINDS as readonly string[]).includes(asked ?? '') ? asked as Kind : 'courses', only = query.get('status'), go = (next: string, status?: string) => navigate(to(`library?tab=${next}${status ? `&status=${status}` : ''}`), { replace: true }), data = read.data;
  const has = (text: string) => !find || text.toLowerCase().includes(find.toLowerCase()), state = (row: { status: string }) => !only || only === 'odd' || row.status === only;
  const sources = data ? [...new Set([...data.lessons, ...data.questions, ...data.articles ?? []].filter((row) => row.status === 'draft' && row.source).map((row) => row.source!))] : [], skills = data ? [...new Set(data.questions.map((row) => row.skill))] : [];
  const approved = (row: { status: string }) => row.status === 'draft' ? <Tag tone="warn">{t('w.draft')}</Tag> : <Tag tone="good">{t('w.approved')}</Tag>;
  const rows: { id: string; name: string; note: string; tag?: React.ReactNode }[] = !data ? [] : {
    courses: () => data.courses.map((row) => { const items = row.sections.flatMap((section) => section.items), quizzes = items.filter((item) => item.kind === 'quiz').length; return { id: row.id, name: say(row.title), note: [t('course.lessons', { count: items.length - quizzes }), quizzes > 0 && t('course.quizzes', { count: quizzes }), row.certificate && t('paper.title')].filter(Boolean).join(' · ') }; }),
    programmes: () => data.programmes.map((row) => ({ id: row.id, name: row.name, note: [t(row.kind === 'hiring' ? 'w.vac.path' : 'w.nav.days'), t('w.items', { count: row.items.length }), row.kind === 'onboarding' && t('w.days', { count: row.duration_days })].filter(Boolean).join(' · ') })),
    lessons: () => data.lessons.filter(state).map((row) => ({ id: row.id, name: say(row.title), note: [t('ui.minutes', { count: row.minutes }), row.source].filter(Boolean).join(' · '), tag: approved(row) })),
    articles: () => (data.articles ?? []).filter(state).map((row) => ({ id: row.id, name: say(row.title), note: [row.source, day(row.updated_at.slice(0, 10))].filter(Boolean).join(' · '), tag: approved(row) })),
    questions: () => data.questions.filter((row) => state(row) && (only !== 'odd' || odd(row)) && (!skill || row.skill === skill)).map((row) => ({ id: row.id, name: say(row.item.stem), note: [code('skill', row.skill), code('type', row.type), row.asked > 0 && t('w.q.right', { percent: num(Math.round((row.earned / row.asked) * 100)), count: num(row.asked) })].filter(Boolean).join(' · '), tag: approved(row) })),
    tests: () => data.tests.map((row) => ({ id: row.id, name: say(row.title), note: [t('ui.minutes', { count: row.minutes }), row.skills.map((one) => `${code('skill', one.skill)} ${one.count}`).join(', ')].join(' · ') })),
    interviews: () => data.interviews.map((row) => ({ id: row.id, name: row.name, note: [t('ui.minutes', { count: row.minutes }), code('mode', row.mode), row.competencies.map((one) => one.name).join(', ')].join(' · ') })),
    offers: () => data.offers.map((row) => ({ id: row.id, name: row.name, note: t('w.days', { count: row.valid_days }) })),
  }[tab]().filter((row) => has(row.name));
  return <Page title={t('w.nav.library')} lead={t('w.lib.lead')} actions={<>{tab === 'questions' && !media && <Button onClick={() => setOpen('paste')}>{t('w.paste')}</Button>}{data?.articles && !media && (tab === 'lessons' || tab === 'articles') && <Button onClick={() => setOpen('bring')}>{t('bring.do')}</Button>}{hr && <Button onClick={() => setOpen('packs')}>{t('nav.packs')}</Button>}<Go to={to(`library/${tab}/new`)} tone="main">{t(`w.lib.new.${tab}`)}</Go></>}>
    <Trouble act={act}/>
    <Wait of={read}>{data && <>
      {sources.map((source) => { const lessons = data.lessons.filter((row) => row.source === source && row.status === 'draft').length, questions = data.questions.filter((row) => row.source === source && row.status === 'draft').length, pages = (data.articles ?? []).filter((row) => row.source === source && row.status === 'draft').length; return <div key={source} className="note w-ask"><p><strong>{source}</strong><br/>{[lessons + questions > 0 && t('w.lib.drafts', { lessons, questions }), pages > 0 && t('w.lib.drafts.book', { count: pages })].filter(Boolean).join(' ')}</p>
        <Actions><Button small onClick={() => go(lessons ? 'lessons' : questions ? 'questions' : 'articles', 'draft')}>{t('w.lib.read')}</Button>{source !== 'AI draft' && <Button small disabled={act.busy} onClick={() => void act.run(async () => { await call('library/approve', 'POST', { source }); await read.reload(); })}>{t('w.lib.approve.all')}</Button>}</Actions></div>; })}
      <Tabs label={t('w.nav.library')} value={media ? 'media' : tab} set={(next) => { setSkill(''); go(next); }} items={[...KINDS.filter((id) => data[id]).map((id) => [id, t(`w.lib.${id}`), data[id]!.length] as const), ['media', t('w.lib.media')] as const]}/>
      <div className="w-filters"><input type="search" aria-label={t('w.find')} placeholder={t('w.find')} value={find} onChange={(event) => setFind(event.target.value)}/>
        {!media && (tab === 'lessons' || tab === 'questions' || tab === 'articles') && <select aria-label={t('w.vac.state')} value={only ?? ''} onChange={(event) => go(tab, event.target.value)}><option value="">{t('ui.all')}</option><option value="draft">{t('w.draft')}</option><option value="approved">{t('w.approved')}</option>{tab === 'questions' && <option value="odd">{t('w.q.odd')}</option>}</select>}
        {tab === 'questions' && !media && <><select aria-label={t('w.skill')} value={skill} onChange={(event) => setSkill(event.target.value)}><option value="">{t('w.skill.all')}</option>{skills.map((id) => <option key={id} value={id}>{code('skill', id)}</option>)}</select><Button onClick={() => setOpen('draft')}>{t('w.ai')}</Button></>}</div>
      {media ? <MediaList find={find}/> : <Panel flush>{rows.length ? <ul className="w-list">{rows.map((row) => <li key={row.id}><Link to={to(`library/${tab}/${row.id}`)}><span><strong>{row.name}</strong><small>{row.note}</small></span>{row.tag}<i aria-hidden="true">→</i></Link></li>)}</ul> : <Nothing>{t('w.lib.none')}</Nothing>}</Panel>}
    </>}</Wait>
    {open === 'packs' && <Dialog title={t('nav.packs')} close={() => setOpen('')} wide><p className="hint">{t('packs.care')}</p><Packs talks={Boolean(data?.articles)} done={() => { setOpen(''); void read.reload(); }}/></Dialog>}
    {open === 'paste' && <Paste skills={skills} close={() => setOpen('')} done={async () => { await read.reload(); go('questions', 'draft'); setOpen(''); }}/>}
    {open === 'bring' && <Bring first={(tab === 'articles' ? 'pages' : 'lesson') as Way} close={() => setOpen('')} done={async () => { await read.reload(); go('articles', 'draft'); setOpen(''); }}/>}
    {open === 'draft' && <Draft skills={skills} close={() => setOpen('')} done={async () => { await read.reload(); go('questions', 'draft'); setOpen(''); }}/>}
  </Page>;
}

function Draft({ skills, close, done }: { skills: string[]; close: () => void; done: () => Promise<void> }) {
  const { t, code, locale } = useSpeak(), { call } = useWork(), act = useAct(), [form, setForm] = useState({ material: '', skill: skills[0] ?? '', count: '6', locale }), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('w.ai')} close={close} wide><p className="hint">{t('w.ai.text')}</p><Form act={act} onSubmit={async () => { await call('library/draft', 'POST', { ...form, count: Number(form.count) }); await done(); }}>
    <Input long={10} name="material" label={t('w.ai.material')} hint={t('w.ai.hint', { count: form.material.trim().length })} required value={form.material} set={set('material')}/><Input name="skill" label={t('w.skill')} hint={t('w.skill.hint')} list="skills" required value={form.skill} set={set('skill')}/><datalist id="skills">{skills.map((id) => <option key={id} value={id}>{code('skill', id)}</option>)}</datalist>
    <Input name="count" type="number" min={1} max={12} label={t('w.ai.count')} value={form.count} set={set('count')}/><Choose name="locale" label={t('locale.label')} value={form.locale} set={set('locale')} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy || form.material.trim().length < 200}>{t(act.busy ? 'ui.loading' : 'w.ai.go')}</Button></Actions></Form></Dialog>;
}
