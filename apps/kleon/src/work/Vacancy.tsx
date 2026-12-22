// One vacancy: what is missing before it opens, the link to share, the job as applicants read it,
// the steps they take, and what it costs.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate } from '../router.tsx';
import type { About, HiringStep, Library, PersonRow, Vacancy as Row, VacancyPage } from '../types.ts';
import { Actions, Button, Choose, Copy, Dialog, Form, Go, Input, LOCALES, Prose, Tag, Tick, today, Trouble, useAct, Wait, WordsInput } from '../ui.tsx';
import { FormEditor, FormSummary } from './FormEditor.tsx';
import { COSTS, CURRENCIES, OPEN_STAGES, SOURCES } from './lists.ts';
import { Bars, Facts, Nothing, Page, Panel, PickPerson, useRead, useWork } from './parts.tsx';
import { StepsEditor } from './Steps.tsx';

type Open = '' | 'basics' | 'about' | 'steps' | 'form' | 'cost' | 'close';
const FIX: Record<string, Open> = { duties: 'about', pay: 'about', recruiter: 'basics', steps: 'steps', test: 'steps' };
const ABOUT = ['summary', 'duties', 'conditions', 'hard_parts'] as const;

export default function Vacancy({ id }: { id: string }) {
  const { t, code, say, day, money } = useSpeak(), { to, call, hr, nameOf, home } = useWork(), act = useAct();
  const read = useRead<VacancyPage>(`vacancies/${id}`), people = useRead<{ candidates: PersonRow[] }>(`candidates?vacancy=${id}`), [open, setOpen] = useState<Open>(''), [source, setSource] = useState('');
  if (!read.data) return <Wait of={read}/>;
  const { vacancy: row, problems, approvals, costs, progress, may } = read.data, { about } = row, close = () => setOpen(''), refresh = () => Promise.all([read.reload(), home.reload()]);
  const url = `${location.origin}/j/${row.slug}${source ? `?from=${encodeURIComponent(source)}` : ''}`, live = ['open', 'paused'].includes(row.status), round = approvals.filter((one) => one.round === Math.max(...approvals.map((entry) => entry.round)));
  const finalists = (['decision', 'interview'] as const).flatMap((stage) => people.data?.candidates.filter((one) => one.stage === stage) ?? []).slice(0, 4).map((one) => one.id);
  const status = (action: string) => act.run(async () => { await call(`vacancies/${id}/status`, 'POST', { action }); await refresh(); });
  const copy = () => act.run(async () => { const made = await call<{ vacancy: Row }>(`vacancies/${id}/copy`, 'POST', {}); navigate(to(`vacancies/${made.vacancy.id}`)); });
  const edit = (what: Open) => may.edit && <Button small onClick={() => setOpen(what)}>{t('ui.edit')}</Button>;
  const missing = (item: VacancyPage['problems'][number]) => code('missing', item.code).replace('{what}', item.code === 'questions' ? code('skill', item.what) : say(item.name) || (item.what ?? '')).replace('{need}', String(item.need ?? '')).replace('{have}', String(item.have ?? ''));
  return <Page title={row.title} back={[to('vacancies'), t('w.nav.vacancies')]} tag={<Tag tone={row.status === 'open' ? 'good' : undefined}>{code('vacancy', row.status)}</Tag>}
    lead={[row.branch, t('w.vac.hired', { hired: progress.hired, of: row.headcount }), row.target_date && t('w.until', { day: day(row.target_date) })].filter(Boolean).join(' · ')}
    actions={may.edit && <>
      {hr && <Button onClick={() => void copy()}>{t('w.vac.copy')}</Button>}
      {row.status === 'approval' && <Button onClick={() => void status('draft')}>{t('w.vac.back')}</Button>}
      {row.status === 'open' && <Button onClick={() => void status('pause')}>{t('w.vac.pause')}</Button>}
      {live && <Button onClick={() => setOpen('close')}>{t('w.vac.close')}</Button>}
      {['draft', 'paused', 'filled', 'closed'].includes(row.status) && <Button tone="main" disabled={act.busy || problems.length > 0} onClick={() => void status('open')}>{t(row.opened_at ? 'w.vac.reopen' : may.approve_first ? 'w.vac.ask' : 'w.vac.open')}</Button>}
    </>}>
    <Trouble act={act}/>
    {hr && act.error && [t('error.plan_needed'), t('error.plan_full')].includes(act.error) && <p><Go to={to('settings?tab=plan')} tone="main" arrow>{t('w.paid.choose')}</Go></p>}
    {problems.length > 0 && <Panel title={t('w.vac.missing')} flush><ul className="w-list">{problems.map((item, index) => <li key={index}>{FIX[item.code]
      ? <button type="button" disabled={!may.edit} onClick={() => setOpen(FIX[item.code])}><span>{missing(item)}</span><i aria-hidden="true">→</i></button>
      : <Link to={to(`library?tab=${item.code === 'lesson' ? 'lessons' : 'questions'}&status=draft`)}><span>{missing(item)}</span><i aria-hidden="true">→</i></Link>}</li>)}</ul></Panel>}
    {round.length > 0 && row.status !== 'open' && <Panel title={t('w.approvals')}><ul className="w-plain">{round.map((one) => <li key={one.id}><span>{nameOf(one.approver_id) ?? '–'}{one.note && <small>{one.note}</small>}</span><Tag tone={one.status === 'approved' ? 'good' : one.status === 'rejected' ? 'bad' : undefined}>{t(`w.approval.${one.status}`)}</Tag></li>)}</ul></Panel>}
    <div className="w-two wide-left">
      <div>
        {row.status === 'open' && <Panel title={t('w.share')}><p className="hint">{t('w.share.text')}</p><div className="w-share">
          <select aria-label={t('w.source')} value={source} onChange={(event) => setSource(event.target.value)}><option value="">{t('w.share.any')}</option>{SOURCES.map((one) => <option key={one} value={one}>{one}</option>)}</select>
          <p className="w-code">{url}</p><Copy text={url}/><a className="btn small" href={url} target="_blank" rel="noreferrer">{t('w.look')} ↗</a></div><p><Go small to={to(`vacancies/${id}/poster`)}>{t('post.make')}</Go></p></Panel>}
        <Panel title={t('w.vac.about')} action={edit('about')}>
          <Facts rows={[[t('w.vac.pay'), about.pay_from !== null && about.pay_from !== undefined && `${money(about.pay_from, row.currency)}${about.pay_to ? ` – ${money(about.pay_to, row.currency)}` : ''}`], [t('w.terms.schedule'), about.schedule]]}/>
          {ABOUT.map((field) => say(about[field]) && <div key={field} className="w-about"><h3>{t(`w.about.${field}`)}</h3><Prose text={say(about[field])}/></div>)}
          {about.requirements.length > 0 && <div className="w-about"><h3>{t('w.about.needs')}</h3><ul className="w-plain">{about.requirements.map((item, index) => <li key={index}><span>{say(item.text)}<small>{say(item.reason)}</small></span></li>)}</ul></div>}
        </Panel>
        <Panel title={t('w.vac.path')} action={edit('steps')} flush>{row.steps.length ? <ol className="w-steps">{row.steps.map((step, index) => <li key={step.id}><span className="w-dot" aria-hidden="true">{index + 1}</span><div><strong>{say(step.title)}</strong><small>{code('step', step.kind)}{step.level && ` · ${step.level.toUpperCase()}`}{step.due_days && ` · ${t('w.days', { count: step.due_days })}`}</small></div></li>)}</ol> : <Nothing>{t('w.vac.nosteps')}</Nothing>}</Panel>
        <Panel title={t('w.form')} action={edit('form')}><FormSummary form={row.form}/></Panel>
      </div>
      <div>
        <Panel title={t('w.nav.people')} action={<Link to={to(`people?vacancy=${id}`)}>{t('ui.open')}</Link>}>{people.data && <Bars label={t('w.nav.people')} rows={OPEN_STAGES.map((stage) => ({ key: stage, name: code('stage', stage), value: people.data!.candidates.filter((one) => one.stage === stage).length, to: to(`people?vacancy=${id}&stage=${stage}`) }))}/>}{finalists.length > 1 && <p><Go small to={to(`people/compare?ids=${finalists.join(',')}`)}>{t('cmp.finalists')}</Go></p>}</Panel>
        <Panel title={t('w.details')} action={edit('basics')}><Facts rows={[[t('w.vac.owner'), nameOf(row.owner_id)], [t('w.recruiter'), nameOf(row.recruiter_id)], [t('w.vac.manager'), nameOf(row.manager_id)], [t('w.vac.headcount'), String(row.headcount)], [t('w.vac.target'), row.target_date && day(row.target_date)], [t('w.vac.budget'), row.budget !== null && money(row.budget, row.currency)], [t('w.languages'), row.languages.map((one) => code('lang', one)).join(', ')]]}/></Panel>
        {may.edit && <Panel title={t('w.costs')} action={<Button small onClick={() => setOpen('cost')}>{t('ui.add')}</Button>}>
          <p><strong className="w-mean">{money(progress.spent, row.currency)}</strong>{row.budget !== null && <small> {t('w.costs.of', { sum: money(row.budget, row.currency) })}</small>}</p>
          {costs.length > 0 && <ul className="w-plain">{costs.map((one) => <li key={one.id}><span>{code('cost', one.category)}{one.source && ` · ${one.source}`}<small>{day(one.spent_on)}{one.note && ` · ${one.note}`}</small></span><b>{money(one.amount, row.currency)}</b><Button small tone="quiet" aria-label={`${t('ui.remove')}: ${code('cost', one.category)}`} onClick={() => void act.run(async () => { await call(`vacancies/${id}/costs/${one.id}`, 'DELETE'); await refresh(); })}>×</Button></li>)}</ul>}</Panel>}
      </div>
    </div>
    {open === 'basics' && <Basics row={row} close={close} done={refresh}/>}
    {open === 'about' && <Job row={row} close={close} done={refresh}/>}
    {open === 'steps' && <Path row={row} close={close} done={refresh}/>}
    {open === 'form' && <FormEditor row={row} close={close} done={refresh}/>}
    {open === 'cost' && <Spend id={id} currency={row.currency} close={close} done={refresh}/>}
    {open === 'close' && <Dialog title={t('w.vac.close')} close={close}><p>{t('w.vac.close.text')}</p><Trouble act={act}/><Actions>
      <Button tone="main" disabled={act.busy} onClick={() => void status('fill').then((ok) => { if (ok) close(); })}>{t('w.vac.filled')}</Button>
      <Button disabled={act.busy} onClick={() => void status('close').then((ok) => { if (ok) close(); })}>{t('w.vac.stop')}</Button></Actions></Dialog>}
  </Page>;
}

interface Editing { row: Row; close: () => void; done: () => unknown }
function Basics({ row, close, done }: Editing) {
  const { t, code } = useSpeak(), { call, departments, hr, lead } = useWork(), act = useAct(), library = useRead<Library>(lead ? 'library' : null), first = library.data?.programmes.filter((one) => one.kind === 'onboarding') ?? [];
  const [form, setForm] = useState({
    title: row.title, branch: row.branch ?? '', department_id: row.department_id ?? '', headcount: String(row.headcount), target_date: row.target_date ?? '', budget: row.budget === null ? '' : String(row.budget), currency: row.currency,
    owner_id: row.owner_id, recruiter_id: row.recruiter_id, manager_id: row.manager_id, onboarding_programme_id: row.onboarding_programme_id ?? '', languages: row.languages,
  });
  const set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('w.details')} close={close} wide><Form act={act} onSubmit={async () => {
    const { owner_id, budget, onboarding_programme_id, ...rest } = form;
    await call(`vacancies/${row.id}`, 'PATCH', {
      ...rest, department_id: form.department_id || null, headcount: Number(form.headcount), target_date: form.target_date || null,
      ...(hr ? { owner_id, budget: budget ? Number(budget) : null } : {}), ...(library.data ? { onboarding_programme_id: onboarding_programme_id || null } : {}),
    });
    await done(); close();
  }}>
    <Input wide name="title" label={t('w.vac.title')} required value={form.title} set={set('title')}/>
    <Input name="branch" label={t('w.vac.branch')} value={form.branch} set={set('branch')}/>
    {departments.length > 0 && <Choose name="department_id" label={t('w.vac.department')} value={form.department_id} set={set('department_id')} empty="–" options={departments.map((one) => [one.id, one.name] as const)}/>}
    <Input name="headcount" type="number" min={1} max={1000} label={t('w.vac.headcount')} value={form.headcount} set={set('headcount')}/>
    <Input name="target_date" type="date" label={t('w.vac.target')} value={form.target_date} set={set('target_date')}/>
    {hr && <PickPerson name="owner_id" label={t('w.vac.owner')} value={form.owner_id} set={set('owner_id')}/>}
    <PickPerson name="recruiter_id" label={t('w.recruiter')} value={form.recruiter_id} set={set('recruiter_id')}/>
    <PickPerson name="manager_id" label={t('w.vac.manager')} value={form.manager_id} set={set('manager_id')}/>
    {hr && <Input name="budget" type="number" min={0} label={t('w.vac.budget')} value={form.budget} set={set('budget')}/>}
    <Choose name="currency" label={t('w.currency')} value={form.currency} set={set('currency')} options={CURRENCIES.map((id) => [id, id] as const)}/>
    {first.length > 0 && <Choose name="onboarding_programme_id" label={t('w.nav.days')} value={form.onboarding_programme_id} set={set('onboarding_programme_id')} empty="–" options={first.map((one) => [one.id, one.name] as const)}/>}
    <fieldset className="field wide"><legend className="label">{t('w.languages')}</legend><div className="w-ticks">{LOCALES.map((id) => <Tick key={id} checked={form.languages.includes(id)} set={(on) => set('languages')(on ? [...form.languages, id] : form.languages.filter((one) => one !== id))}>{code('lang', id)}</Tick>)}</div></fieldset>
    <Actions><Button type="submit" tone="main" disabled={act.busy || !form.languages.length}>{t('ui.save')}</Button></Actions>
  </Form></Dialog>;
}

function Job({ row, close, done }: Editing) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [about, setAbout] = useState<About>({ ...row.about, requirements: row.about.requirements ?? [] }), [pay, setPay] = useState({ from: String(row.about.pay_from ?? ''), to: String(row.about.pay_to ?? '') });
  const set = <K extends keyof About>(field: K) => (value: About[K]) => setAbout((before) => ({ ...before, [field]: value })), need = (index: number, change: Partial<About['requirements'][number]>) => set('requirements')(about.requirements.map((item, at) => at === index ? { ...item, ...change } : item));
  return <Dialog title={t('w.vac.about')} close={close} wide><p className="hint">{t('w.about.hint')}</p><Form act={act} onSubmit={async () => {
    await call(`vacancies/${row.id}`, 'PATCH', { about: { ...about, pay_from: pay.from === '' ? null : Number(pay.from), pay_to: pay.to === '' ? null : Number(pay.to) } });
    await done(); close();
  }}>
    <Input name="about.pay_from" type="number" min={0} label={t('w.about.from', { currency: row.currency })} value={pay.from} set={(from) => setPay({ ...pay, from })}/>
    <Input name="about.pay_to" type="number" min={0} label={t('w.about.to', { currency: row.currency })} value={pay.to} set={(to) => setPay({ ...pay, to })}/>
    <Input wide name="about.schedule" label={t('w.terms.schedule')} value={about.schedule ?? ''} set={set('schedule')}/>
    {ABOUT.map((field) => <WordsInput key={field} name={`about.${field}`} label={t(`w.about.${field}`)} hint={field === 'hard_parts' ? t('w.about.hard.hint') : undefined} long={field === 'summary' ? 2 : 4} value={about[field]} set={set(field)}/>)}
    <h3>{t('w.about.needs')}</h3>
    {about.requirements.map((item, index) => <div key={index} className="wide w-item"><WordsInput name={`about.requirements[${index}].text`} label={t('w.about.need')} value={item.text} set={(text) => need(index, { text })}/><WordsInput name={`about.requirements[${index}].reason`} label={t('w.about.reason')} value={item.reason} set={(reason) => need(index, { reason })}/><Button small onClick={() => set('requirements')(about.requirements.filter((_, at) => at !== index))}>{t('ui.remove')}</Button></div>)}
    {about.requirements.length < 12 && <div className="full"><Button small onClick={() => set('requirements')([...about.requirements, { text: {}, reason: {} }])}>{t('w.about.need.add')}</Button></div>}
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions>
  </Form></Dialog>;
}

function Path({ row, close, done }: Editing) {
  const { t } = useSpeak(), { call, lead } = useWork(), act = useAct(), library = useRead<Library>(lead ? 'library' : null), [steps, setSteps] = useState<HiringStep[]>(row.steps), ready = library.data?.programmes.filter((one) => one.kind === 'hiring') ?? [];
  return <Dialog title={t('w.vac.path')} close={close} wide><p className="hint">{t('w.vac.path.hint')}</p>
    {!lead ? <p className="note">{t('error.forbidden')}</p> : <Wait of={library}>{library.data && <Form act={act} onSubmit={async () => { await call(`vacancies/${row.id}`, 'PATCH', { steps }); await done(); close(); }}>
      {ready.length > 0 && <Choose wide label={t('w.vac.take')} value="" set={(id) => { const one = ready.find((entry) => entry.id === id); if (one) setSteps(one.items as HiringStep[]); }} empty={t('w.choose')} options={ready.map((one) => [one.id, one.name] as const)}/>}
      <StepsEditor kind="hiring" library={library.data} items={steps} set={(items) => setSteps(items as HiringStep[])}/>
      <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions></Form>}</Wait>}
  </Dialog>;
}

function Spend({ id, currency, close, done }: { id: string; currency: string; close: () => void; done: () => unknown }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), [form, setForm] = useState({ category: 'advert' as (typeof COSTS)[number], source: '', amount: '', spent_on: today(), note: '' }), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('w.costs.add')} close={close}><Form act={act} onSubmit={async () => { await call(`vacancies/${id}/costs`, 'POST', { ...form, amount: Number(form.amount) }); await done(); close(); }}>
    <Choose name="category" label={t('w.costs.kind')} value={form.category} set={set('category')} options={COSTS.map((one) => [one, code('cost', one)] as const)}/>
    <Input name="amount" type="number" min={0} label={t('w.costs.sum', { currency })} required value={form.amount} set={set('amount')}/>
    <Input name="source" label={t('w.source')} hint={t('w.costs.source')} value={form.source} set={set('source')}/>
    <Input name="spent_on" type="date" max={today()} label={t('w.costs.day')} value={form.spent_on} set={set('spent_on')}/>
    <Input wide name="note" label={t('w.note')} value={form.note} set={set('note')}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.add')}</Button></Actions>
  </Form></Dialog>;
}
