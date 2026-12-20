// What this vacancy asks people about themselves: ready fields, when each is asked, and the
// company's own questions. Personal papers can be asked only for the contract.
import React, { useState } from 'react';
import { FORM_TYPES } from '../../../../supabase/functions/company/kleon/model.ts';
import { useSpeak, type Key } from '../i18n/index.ts';
import { FIELD_IDS, FIELDS, FormFields, GROUPS, NOTHING } from '../person/Form.tsx';
import type { ApplicationForm, FieldId, FormPhase, FormQuestion, Vacancy } from '../types.ts';
import { Actions, Button, Choose, Dialog, Form, Tick, useAct, WordsInput } from '../ui.tsx';
import { Options } from './Options.tsx';
import { useWork } from './parts.tsx';

export function FormSummary({ form }: { form: ApplicationForm }) {
  const { t, say } = useSpeak(), rows = (['apply', 'room', 'contract'] as const).map((when) => [when, [...FIELD_IDS.filter((id) => form.fields[id]?.when === when).map((id) => [t(`form.${id}` as Key), form.fields[id]!.required] as const), ...form.questions.filter((row) => row.when === when).map((row) => [say(row.label), row.required] as const)]] as const);
  return <dl className="w-facts w-asks"><div><dt>{t('w.form.always')}</dt><dd>{t('w.form.always.what')}</dd></div>{rows.map(([when, asked]) => asked.length > 0 && <div key={when}><dt>{t(`w.form.${when}`)}</dt><dd>{asked.map(([name, must]) => must ? `${name} *` : name).join(', ')}</dd></div>)}</dl>;
}

export function FormEditor({ row, close, done }: { row: Vacancy; close: () => void; done: () => unknown }) {
  const { t, code } = useSpeak(), { call, hr } = useWork(), act = useAct(), [form, setForm] = useState<ApplicationForm>(row.form), [all, setAll] = useState(false), [try_, setTry] = useState(NOTHING), [look, setLook] = useState(false);
  const field = (id: FieldId, next: { when: FormPhase; required: boolean } | null) => { const fields = { ...form.fields }; if (next) fields[id] = next; else delete fields[id]; setForm({ ...form, fields }); };
  const ask = (index: number, patch: Partial<FormQuestion>) => setForm({ ...form, questions: form.questions.map((one, at) => at === index ? { ...one, ...patch } : one) });
  const add = () => { let n = form.questions.length + 1; while (form.questions.some((one) => one.id === `q${n}`)) n++; setForm({ ...form, questions: [...form.questions, { id: `q${n}`, type: 'text', label: {}, required: false, when: 'apply' }] }); };
  const when = (value: 'apply' | 'room', set: (value: 'apply' | 'room') => void, label: string) => <select aria-label={`${label}: ${t('w.form.when')}`} value={value} onChange={(event) => set(event.target.value as 'room')}><option value="apply">{t('w.form.apply')}</option><option value="room">{t('w.form.room')}</option></select>;
  return <Dialog title={t('w.form')} close={close} wide><p className="hint">{t('w.form.text')}</p><Form act={act} onSubmit={async () => { await call(`vacancies/${row.id}`, 'PATCH', { form, ...(all ? { form_default: true } : {}) }); await done(); close(); }}>
    <div className="wide w-formlist">{GROUPS.map((group) => <section key={group}><h3>{code('form.group', group)}</h3>{group === 'contract' && <p className="hint">{t('w.form.contract.text')}</p>}{FIELD_IDS.filter((id) => FIELDS[id].group === group).map((id) => { const now = form.fields[id], name = t(`form.${id}` as Key); return <div key={id} className={now ? 'on' : undefined}><Tick checked={Boolean(now)} set={(on) => field(id, on ? { when: group === 'contract' ? 'contract' : 'room', required: false } : null)}>{name}</Tick>{now && <>{now.when !== 'contract' && when(now.when, (value) => field(id, { ...now, when: value }), name)}<Tick checked={now.required} set={(required) => field(id, { ...now, required })}>{t('w.form.required')}</Tick></>}</div>; })}</section>)}</div>
    <h3>{t('w.form.own')}</h3>
    {form.questions.map((one, index) => { const choose = one.type === 'one' || one.type === 'many'; return <div key={one.id} className="wide w-item form"><WordsInput name={`form.questions[${index}].label`} label={t('w.q.stem')} value={one.label} set={(label) => ask(index, { label })}/><Choose name={`form.questions[${index}].type`} label={t('w.form.type')} value={one.type} set={(type) => ask(index, { type, options: type === 'one' || type === 'many' ? one.options ?? [{ id: 'a', text: {} }, { id: 'b', text: {} }] : undefined })} options={FORM_TYPES.map((id) => [id, code('form.type', id)] as const)}/><Choose name={`form.questions[${index}].when`} label={t('w.form.when')} value={one.when} set={(value) => ask(index, { when: value })} options={[['apply', t('w.form.apply')], ['room', t('w.form.room')]]}/>
      {choose && <Options name={`form.questions[${index}].options`} label={t('w.form.choices')} max={15} options={one.options ?? []} set={(options) => ask(index, { options })}/>}<div className="full w-ticks"><Tick checked={one.required} set={(required) => ask(index, { required })}>{t('w.form.required')}</Tick><Button small onClick={() => setForm({ ...form, questions: form.questions.filter((_, at) => at !== index) })}>{t('ui.remove')}</Button></div></div>; })}
    {form.questions.length < 20 && <div className="full"><Button small onClick={add}>{t('w.form.add')}</Button></div>}
    <div className="full"><Button small aria-expanded={look} onClick={() => setLook(!look)}>{t(look ? 'ui.close' : 'w.lib.preview')}</Button></div>
    {look && <div className="wide w-item form"><FormFields heads form={form} value={try_} set={setTry} phases={['apply', 'room']}/></div>}
    {hr && <div className="full"><Tick checked={all} set={setAll}>{t('w.form.default')}</Tick></div>}
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}
