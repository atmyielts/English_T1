import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { useI18n, useT } from '../i18n/index.ts';
import { Button, Field, TextInput } from '../ui.tsx';
import { adminApi } from './api.ts';
import { refundLines, type RefundAnswer, type RefundPaymentView } from './refund.ts';
import { AdminError } from './shared.tsx';

// A payment whose money a person has returned in the Click cabinet: first what would stop, then, with
// a reason and a confirmation, it stops. No money moves here, and what other payments gave stays.

export function RefundPanel() {
  const t = useT(), { number, date } = useI18n();
  const [id, setId] = useState(''), [reason, setReason] = useState(''), [sure, setSure] = useState(false);
  const [found, setFound] = useState<{ payment: RefundPaymentView; refund: RefundAnswer; done: boolean } | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: unknown }>({ busy: false, error: null });
  const act = async (work: () => Promise<void>) => {
    setState({ busy: true, error: null });
    try { await work(); setState({ busy: false, error: null }); } catch (error) { setState({ busy: false, error }); }
  };
  const look = (event: FormEvent) => {
    event.preventDefault();
    setFound(null); setReason(''); setSure(false);
    void act(async () => { setFound({ ...await adminApi.refundPreview(id.trim()), done: false }); });
  };
  const stop = (event: FormEvent) => {
    event.preventDefault();
    if (found) void act(async () => { setFound({ ...found, refund: await adminApi.refund(found.payment.id, reason.trim()), done: true }); });
  };
  const lines = found && <ul className="m-0 mt-2 list-disc space-y-1 pl-5 text-sm">{refundLines(found.refund).map((line) =>
    <li key={line.key}>{t(line.key, { ...Object.fromEntries(Object.entries(line.params ?? {}).map(([name, value]) => [name, number(value)])), ...(line.date ? { date: date(line.date, { dateStyle: 'long' }) } : {}) })}</li>)}</ul>;
  return <details className="mb-4 rounded-3xl border border-navy-line bg-white/85 p-5">
    <summary className="cursor-pointer font-display text-lg font-bold">{t('admin.refund.title')}</summary>
    <p className="mb-4 mt-2 max-w-3xl text-sm text-gray-700">{t('admin.refund.lead')}</p>
    <form onSubmit={look} className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-[1_1_18rem]"><Field label={t('admin.refund.payment')}>{(field) => <TextInput id={field} required maxLength={36} className="font-mono" value={id} onChange={(event) => setId(event.target.value)}/>}</Field></div>
      <Button type="submit" variant="secondary" disabled={state.busy || !id.trim()} icon={<Search size={14} aria-hidden="true"/>}>{t('admin.refund.look')}</Button>
    </form>
    {state.error !== null && <div className="mt-4"><AdminError error={state.error}/></div>}
    {found && <div className="mt-4">
      <p className="m-0 text-sm font-semibold"><code>{found.payment.plan}</code> · {number(found.payment.amount)} {found.payment.currency} · {date(found.payment.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</p>
      {found.payment.credit_amount > 0 && <p className="m-0 mt-1 text-sm text-gray-700">{t('admin.refund.schoodCredit', { amount: `${number(found.payment.credit_amount)} ${found.payment.currency}` })}</p>}
      {found.done || found.refund.already
        ? <div role="status" className="mt-3 rounded-2xl border border-green-200 bg-green-50 p-3 text-sm text-green-800"><p className="m-0 font-semibold">{t(found.done ? 'admin.refund.done' : 'admin.refund.already')}</p>{lines}</div>
        : <>
          <h3 className="mb-0 mt-3 text-sm font-semibold">{t('admin.refund.stops')}</h3>
          {lines}
          <form onSubmit={stop} className="mt-4 grid gap-3">
            <Field label={t('admin.refund.reason')}>{(field) => <TextInput id={field} required minLength={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)}/>}</Field>
            <label className="inline-flex items-start gap-2 text-sm"><input type="checkbox" required className="mt-0.5 h-4 w-4 shrink-0" checked={sure} onChange={(event) => setSure(event.target.checked)}/>{t('admin.refund.confirm')}</label>
            <div><Button type="submit" variant="danger" disabled={state.busy || !sure || reason.trim().length < 3}>{t('admin.refund.submit')}</Button></div>
          </form>
        </>}
    </div>}
  </details>;
}
