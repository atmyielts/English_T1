// The offer and, kept apart from it, the contract. An accepted offer is not a signed contract.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { Library, Offer, PersonFile, Terms } from '../types.ts';
import { Actions, Button, Choose, Confirm, cx, Dialog, Form, Input, Prose, Tag, today, Trouble, useAct } from '../ui.tsx';
import { CURRENCIES, PERIODS } from './lists.ts';
import { Facts, Panel, useRead, useWork } from './parts.tsx';

const PATH = ['preparing', 'briefing', 'sent', 'signed'] as const;
const SIGN = ['paper', 'e_imzo', 'didox', 'other'] as const;
export const TERMS = ['schedule', 'place', 'bonus', 'benefits'] as const;

export function Offers({ file, refresh, again }: { file: PersonFile; refresh: () => unknown; again: () => void }) {
  const { t, code, day, money } = useSpeak(), { call, nameOf } = useWork(), act = useAct();
  const [ask, setAsk] = useState<Offer | null>(null), [contract, setContract] = useState<Offer | null>(null), [edit, setEdit] = useState<Offer | null>(null);
  const go = (row: Offer, action: string) => act.run(async () => { await call(`offers/${row.id}/action`, 'POST', { action }); await refresh(); });
  return <>
    {file.offers.map((row, index) => {
      const last = index === 0, open = ['draft', 'approval', 'approved', 'sent'].includes(row.status), step = PATH.indexOf(row.contract_status as 'sent');
      const body = <>
        <Facts rows={[[t('w.offer.position'), row.position], [t('w.offer.salary'), `${money(row.salary, row.currency)} ${code('period', row.pay_period)}`], [t('w.offer.start'), day(row.start_date)], [t('w.offer.until'), row.expires_at && day(row.expires_at)], [t('w.offer.said'), row.answer_note]]}/>
        <details><summary>{t('w.offer.letter')}</summary><div className="w-letter"><Prose text={row.body}/></div></details>
        {row.approvals && row.approvals.length > 0 && <ul className="w-plain">{row.approvals.map((one) => <li key={one.id}><span>{nameOf(one.approver_id) ?? '–'}{one.note && <small>{one.note}</small>}</span><Tag tone={one.status === 'approved' ? 'good' : one.status === 'rejected' ? 'bad' : undefined}>{t(`w.approval.${one.status}`)}</Tag></li>)}</ul>}
        {row.status === 'accepted' && <div className="w-contract"><h3>{t('w.contract')} <Tag tone={row.contract_status === 'signed' ? 'good' : undefined}>{code('contract', row.contract_status)}</Tag></h3>
          <ol className="w-path">{PATH.map((id, at) => <li key={id} className={cx(at <= step && 'done')}>{code('contract', id)}{id === 'briefing' && row.briefing_on && <small>{day(row.briefing_on)}, {row.briefing_by}</small>}{id === 'signed' && row.contract_signed_on && <small>{day(row.contract_signed_on)} · {code('sign', row.signing_provider)}{row.contract_number && ` · ${row.contract_number}`}</small>}</li>)}</ol></div>}
      </>;
      return <Panel key={row.id} title={t('w.offer.n', { count: row.revision })} action={<Tag tone={row.status === 'accepted' ? 'good' : row.status === 'declined' || row.status === 'expired' ? 'bad' : row.status === 'sent' ? 'accent' : undefined}>{code('offer', row.status)}</Tag>}>
        {last ? body : <details><summary>{t('w.details')}</summary>{body}</details>}
        {last && file.may.offer && <Actions>
          {row.status === 'draft' && <><Button tone="main" disabled={act.busy} onClick={() => void go(row, 'submit')}>{t('w.offer.submit')}</Button><Button onClick={() => setEdit(row)}>{t('ui.edit')}</Button></>}
          {row.status === 'approved' && <Button tone="main" disabled={act.busy} onClick={() => void go(row, 'send')}>{t('w.offer.send')}</Button>}
          {['approval', 'approved', 'sent'].includes(row.status) && <Button onClick={again}>{t('w.offer.again')}</Button>}
          {open && <Button tone="danger" onClick={() => setAsk(row)}>{t('w.offer.withdraw')}</Button>}
          {row.status === 'accepted' && !['signed', 'cancelled'].includes(row.contract_status) && <Button tone="main" onClick={() => setContract(row)}>{t('w.contract.next')}</Button>}
        </Actions>}
        {last && <Trouble act={act}/>}
      </Panel>;
    })}
    {ask && <Confirm title={t('w.offer.withdraw')} text={t('w.offer.withdraw.text')} yes={t('w.offer.withdraw')} act={act} close={() => setAsk(null)} run={async () => { await call(`offers/${ask.id}/action`, 'POST', { action: 'withdraw' }); await refresh(); }}/>}
    {contract && <Contract row={contract} close={() => setContract(null)} done={refresh}/>}
    {edit && <WriteOffer file={file} before={edit} close={() => setEdit(null)} done={refresh}/>}
  </>;
}

export function WriteOffer({ file, before, close, done }: { file: PersonFile; before?: Offer; close: () => void; done: () => unknown }) {
  const { t, code } = useSpeak(), { call, lead } = useWork(), act = useAct(), library = useRead<Library>(lead ? 'library' : null), letters = library.data?.offers ?? [], old = before ?? file.offers[0], [letter, setLetter] = useState('');
  const [form, setForm] = useState({
    position: old?.position ?? file.vacancy.title, salary: String(old?.salary ?? file.vacancy.about.pay_from ?? ''), currency: old?.currency ?? file.vacancy.currency, pay_period: old?.pay_period ?? 'month' as Offer['pay_period'],
    start_date: old?.start_date && old.start_date >= today() ? old.start_date : today(7), valid_days: String(old?.valid_days ?? 7), body: old?.body ?? '', terms: (old?.terms ?? (file.vacancy.about.schedule ? { schedule: file.vacancy.about.schedule } : {})) as Terms,
  });
  const set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((now) => ({ ...now, [field]: value })), body = form.body || (letters.find((row) => row.id === letter) ?? letters[0])?.body || '';
  const pick = (id: string) => { const row = letters.find((one) => one.id === id); setLetter(id); if (row) setForm((now) => ({ ...now, body: row.body, valid_days: String(row.valid_days), terms: { ...row.terms, ...now.terms } })); };
  return <Dialog title={t('w.offer.write')} close={close} wide><Form act={act} onSubmit={async () => {
    const sent = { ...form, body, salary: Number(form.salary), valid_days: Number(form.valid_days) };
    if (before) await call(`offers/${before.id}`, 'PUT', sent); else await call(`candidates/${file.candidate.id}/offers`, 'POST', sent);
    await done(); close();
  }}>
    <Input name="position" label={t('w.offer.position')} required value={form.position} set={set('position')}/>
    <Input name="start_date" type="date" min={today()} label={t('w.offer.start')} required value={form.start_date} set={set('start_date')}/>
    <Input name="salary" type="number" min={1} label={t('w.offer.salary')} required value={form.salary} set={set('salary')}/>
    <Choose name="currency" label={t('w.currency')} value={form.currency} set={set('currency')} options={CURRENCIES.map((id) => [id, id] as const)}/>
    <Choose name="pay_period" label={t('w.offer.per')} value={form.pay_period} set={set('pay_period')} options={PERIODS.map((id) => [id, code('period', id)] as const)}/>
    <Input name="valid_days" type="number" min={1} max={90} label={t('w.offer.valid')} value={form.valid_days} set={set('valid_days')}/>
    <TermsFields value={form.terms} set={set('terms')}/>
    {letters.length > 0 && <Choose wide label={t('w.offer.template')} value={letter || letters[0].id} set={pick} options={letters.map((row) => [row.id, row.name] as const)}/>}
    <Input long={10} name="body" label={t('w.offer.letter')} hint={t('w.offer.fill')} required value={body} set={set('body')}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('w.offer.save')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions>
  </Form></Dialog>;
}

export function TermsFields({ value, set }: { value: Terms; set: (value: Terms) => void }) {
  const { t } = useSpeak();
  return <>
    {TERMS.map((id) => <Input key={id} name={`terms.${id}`} label={t(`w.terms.${id}`)} value={value[id] ?? ''} set={(text) => set({ ...value, [id]: text || undefined })}/>)}
    <Input name="terms.probation_months" type="number" min={0} max={3} label={t('w.terms.probation')} hint={t('w.terms.probation.hint')} value={String(value.probation_months ?? '')} set={(text) => set({ ...value, probation_months: text === '' ? undefined : Number(text) })}/>
  </>;
}

function Contract({ row, close, done }: { row: Offer; close: () => void; done: () => unknown }) {
  const { t, code } = useSpeak(), { call, member } = useWork(), act = useAct(), next = PATH[Math.min(PATH.length - 1, PATH.indexOf(row.contract_status as 'sent') + 1)];
  const [status, setStatus] = useState<(typeof PATH)[number] | 'cancelled'>(next);
  const [form, setForm] = useState({ briefing_on: row.briefing_on ?? '', briefing_by: row.briefing_by ?? member?.full_name ?? '', number: row.contract_number ?? '', signed_on: today(), provider: 'paper' as (typeof SIGN)[number], reference: '' });
  const set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((now) => ({ ...now, [field]: value })), briefed = status === 'briefing' || status === 'sent' || status === 'signed';
  return <Dialog title={t('w.contract')} close={close}><p className="hint">{t('w.contract.text')}</p><Form act={act} onSubmit={async () => {
    await call(`offers/${row.id}/contract`, 'POST', { status, ...(briefed ? { briefing_on: form.briefing_on || null, briefing_by: form.briefing_by } : {}), number: form.number, ...(status === 'signed' ? { signed_on: form.signed_on, provider: form.provider, reference: form.reference } : {}) });
    await done(); close();
  }}>
    <Choose wide name="status" label={t('w.contract.step')} value={status} set={setStatus} options={[...PATH, 'cancelled' as const].map((id) => [id, code('contract', id)] as const)}/>
    {briefed && <><Input name="briefing_on" type="date" label={t('w.contract.briefed')} required={status !== 'briefing'} value={form.briefing_on} set={set('briefing_on')}/><Input name="briefing_by" label={t('w.contract.trainer')} required={status !== 'briefing'} value={form.briefing_by} set={set('briefing_by')}/></>}
    {status !== 'cancelled' && <Input name="number" label={t('w.contract.number')} value={form.number} set={set('number')}/>}
    {status === 'signed' && <><Input name="signed_on" type="date" label={t('w.contract.signed')} required value={form.signed_on} set={set('signed_on')}/><Choose name="provider" label={t('w.contract.how')} value={form.provider} set={set('provider')} options={SIGN.map((id) => [id, code('sign', id)] as const)}/><Input name="reference" label={t('w.contract.ref')} value={form.reference} set={set('reference')}/></>}
    <Actions><Button type="submit" tone={status === 'cancelled' ? 'danger' : 'main'} disabled={act.busy}>{t('ui.save')}</Button></Actions>
  </Form></Dialog>;
}
