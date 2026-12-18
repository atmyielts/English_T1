import { useState, type FormEvent, type ReactNode } from 'react';
import { COACH_FEATURES, COACH_PACK_OF } from '../../../../../packages/ai-core/src/catalog.ts';
import { coachName } from '../../pricing/coaches.ts';
import { useI18n, useT } from '../i18n/index.ts';
import { Button, Field, TextInput } from '../ui.tsx';
import { accessLines, endOfDay, type AccessLine } from './access.ts';
import { adminApi } from './api.ts';
import { AdminError, Notice } from './shared.tsx';

// What support makes by hand: a centre for an owner (with a contract, or using the plan the owner
// holds) and a Coach Team without an order. Both say when access really starts: before launch, not yet.

const EMPTY_CENTRE = { name: '', owner: '', until: '' }, EMPTY_TEAM = { name: '', manager: '', packs: [] as string[], seats: '5', days: '30' };

export function CreateCentre({ onCreated }: { onCreated(): void }) {
  const t = useT(), [form, setForm] = useState(EMPTY_CENTRE);
  return <CreateForm title={t('admin.create.centre')} lead={t('admin.create.centre.lead')} ready={!!form.name.trim() && !!form.owner.trim()}
    create={async () => {
      const until = endOfDay(form.until);
      const made = await adminApi.createCentre({ name: form.name.trim(), owner_user_id: form.owner.trim(), ...(until ? { contract_until: until } : {}) });
      setForm(EMPTY_CENTRE);
      onCreated();
      return { name: made.workspace.name, lines: accessLines(made.access, !!until) };
    }}>
    <Field label={t('admin.create.name')}>{(id) => <TextInput id={id} required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/>}</Field>
    <Field label={t('admin.create.owner')}>{(id) => <TextInput id={id} required maxLength={36} className="font-mono" value={form.owner} onChange={(event) => setForm({ ...form, owner: event.target.value })}/>}</Field>
    <Field label={t('admin.create.contract')}>{(id) => <TextInput id={id} type="date" value={form.until} onChange={(event) => setForm({ ...form, until: event.target.value })}/>}</Field>
  </CreateForm>;
}

export function CreateTeam() {
  const t = useT(), { locale } = useI18n(), [form, setForm] = useState(EMPTY_TEAM);
  return <CreateForm title={t('admin.create.team')} lead={t('admin.create.team.lead')} ready={form.name.trim().length > 1 && !!form.manager.trim() && form.packs.length > 0}
    create={async () => {
      const made = await adminApi.createTeam({ name: form.name.trim(), manager_id: form.manager.trim(), packs: form.packs, seats: Number(form.seats), days: Number(form.days) });
      setForm(EMPTY_TEAM);
      return { name: made.team.name, lines: accessLines(made.access) };
    }}>
    <Field label={t('admin.create.name')}>{(id) => <TextInput id={id} required minLength={2} maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/>}</Field>
    <Field label={t('admin.create.manager')}>{(id) => <TextInput id={id} required maxLength={36} className="font-mono" value={form.manager} onChange={(event) => setForm({ ...form, manager: event.target.value })}/>}</Field>
    <Field label={t('admin.create.seats')}>{(id) => <TextInput id={id} type="number" required min={5} max={10000} value={form.seats} onChange={(event) => setForm({ ...form, seats: event.target.value })}/>}</Field>
    <Field label={t('admin.create.days')}>{(id) => <TextInput id={id} type="number" required min={1} max={400} value={form.days} onChange={(event) => setForm({ ...form, days: event.target.value })}/>}</Field>
    <fieldset className="m-0 border-0 p-0 md:col-span-2">
      <legend className="mb-1.5 p-0 text-sm font-semibold text-gray-800">{t('admin.create.coaches')}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">{COACH_FEATURES.map((feature) => {
        const pack = COACH_PACK_OF[feature];
        return <label key={feature} className="inline-flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={form.packs.includes(pack)}
          onChange={(event) => setForm({ ...form, packs: event.target.checked ? [...form.packs, pack] : form.packs.filter((row) => row !== pack) })}/>{coachName(feature, locale)}</label>;
      })}</div>
    </fieldset>
  </CreateForm>;
}

function CreateForm({ title, lead, ready, create, children }: { title: string; lead: string; ready: boolean; create(): Promise<{ name: string; lines: AccessLine[] }>; children: ReactNode }) {
  const t = useT(), { date } = useI18n();
  const [state, setState] = useState<{ busy: boolean; error: unknown; made: { name: string; lines: AccessLine[] } | null }>({ busy: false, error: null, made: null });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setState({ busy: true, error: null, made: null });
    try { setState({ busy: false, error: null, made: await create() }); } catch (error) { setState({ busy: false, error, made: null }); }
  };
  return <details className="mb-4 rounded-3xl border border-navy-line bg-white/85 p-5">
    <summary className="cursor-pointer font-display text-lg font-bold">{title}</summary>
    <p className="mb-4 mt-2 max-w-3xl text-sm text-gray-700">{lead}</p>
    {state.made && <Notice><span className="block font-semibold">{t('admin.create.done', { name: state.made.name })}</span>
      {state.made.lines.map((line) => <span key={line.key} className="mt-1 block">{t(line.key, line.date ? { date: date(line.date, { dateStyle: 'long' }) } : undefined)}</span>)}</Notice>}
    {state.error !== null && <div className="mb-4"><AdminError error={state.error}/></div>}
    <form onSubmit={(event) => void submit(event)} className="grid gap-3 md:grid-cols-2">
      {children}
      <div className="md:col-span-2"><Button type="submit" disabled={state.busy || !ready}>{t('admin.create.submit')}</Button></div>
    </form>
  </details>;
}
