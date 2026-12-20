// Planning or moving an interview: who, when, where, and the invitation goes out. One window.
import React, { useMemo, useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { HiringStep, Interview, Library } from '../types.ts';
import { Actions, Button, Choose, Dialog, Field, Form, Input, today, useAct } from '../ui.tsx';
import { MODES } from './lists.ts';
import { PickPeople, useRead, useWork } from './parts.tsx';

type Mode = Interview['mode'];
/** A moment as a date-and-time field shows it, always in Tashkent. */
const local = (value: string) => new Date(Date.parse(value) + 5 * 3_600_000).toISOString().slice(0, 16);

export function Meet({ person, steps = [], before, close, done }: { person: { id: string; name: string | null }; steps?: HiringStep[]; before?: Interview; close: () => void; done: () => unknown }) {
  const { t, code, day, time, say } = useSpeak(), { call, member, team, lead } = useWork(), act = useAct(), library = useRead<Library>(lead && !before ? 'library' : null);
  const asked = steps.filter((row) => row.kind === 'interview'), plans = library.data?.interviews ?? [];
  const [step, setStep] = useState(asked[0]?.id ?? ''), [plan, setPlan] = useState<string | null>(null), [members, setMembers] = useState<string[]>(before ? before.people.map((row) => row.id) : member ? [member.id] : team.slice(0, 1).map((row) => row.id));
  const ref = plan ?? asked.find((row) => row.id === step)?.ref ?? '', template = plans.find((row) => row.id === ref);
  const [own, setOwn] = useState<{ mode?: Mode; minutes?: string; place: string; at: string; from: string }>({ place: before?.place ?? '', at: before ? local(before.starts_at) : '', from: today(), ...(before ? { mode: before.mode, minutes: String(Math.round((Date.parse(before.ends_at) - Date.parse(before.starts_at)) / 60_000)) } : {}) }), set = <K extends keyof typeof own>(field: K) => (value: (typeof own)[K]) => setOwn((old) => ({ ...old, [field]: value }));
  const mode = own.mode ?? template?.mode ?? 'onsite', minutes = own.minutes ?? String(template?.minutes ?? 45), good = Number(minutes) >= 10 && Number(minutes) <= 480;
  const slots = useRead<{ slots: string[] }>(members.length && good && own.from ? `slots?members=${members.join(',')}&from=${own.from}&days=7&minutes=${minutes}${before ? `&except=${before.id}` : ''}` : null);
  const days = useMemo(() => { const out = new Map<string, string[]>(); for (const slot of slots.data?.slots ?? []) { const key = local(slot).slice(0, 10); out.set(key, [...out.get(key) ?? [], slot]); } return [...out]; }, [slots.data]);
  return <Dialog title={t(before ? 'w.meet.move' : 'w.meet.title', { name: person.name ?? '' })} close={close} wide>
    <Form act={act} onSubmit={async () => {
      const body = { members, lead: members[0], starts_at: `${own.at}:00+05:00`, minutes: Number(minutes), mode, place: own.place };
      if (before) await call(`interviews/${before.id}`, 'PATCH', body);
      else await call('interviews', 'POST', { ...body, candidate_id: person.id, step_id: step || null, template_id: ref || null });
      await done(); close();
    }}>
      {!before && asked.length > 1 && <Choose label={t('w.step')} value={step} set={setStep} options={asked.map((row) => [row.id, say(row.title)] as const)}/>}
      {!before && plans.length > 0 && <Choose label={t('w.meet.plan')} value={ref} set={setPlan} empty={t('w.meet.plan.none')} options={plans.map((row) => [row.id, row.name] as const)}/>}
      <PickPeople label={t('w.meet.who')} name="members" value={members} set={setMembers} hint={members.length > 1 ? t('w.meet.lead') : undefined}/>
      <Choose name="mode" label={t('w.meet.mode')} value={mode} set={set('mode')} options={MODES.map((id) => [id, code('mode', id)] as const)}/>
      <Input name="minutes" label={t('w.minutes')} type="number" min={10} max={480} value={minutes} set={set('minutes')}/>
      {mode !== 'phone' && <Input wide name="place" label={t(mode === 'video' ? 'w.meet.link' : 'w.meet.place')} required type={mode === 'video' ? 'url' : undefined} value={own.place} set={set('place')}/>}
      <Field wide label={t('w.meet.week')}><input type="date" min={today()} value={own.from} onChange={(event) => set('from')(event.target.value)}/></Field>
      <div className="wide w-slots" aria-busy={!slots.data && !slots.error}>
        <p className="label">{t('w.meet.free')}</p>
        {slots.error ? <p className="note bad">{slots.error}</p> : !slots.data ? <p className="hint">{members.length ? t('ui.loading') : t('w.meet.pick')}</p> : !days.length ? <p className="hint">{t('w.meet.full')}</p>
          : <div>{days.map(([date, times]) => <section key={date}><h3>{code('weekday', String(new Date(`${date}T12:00:00Z`).getUTCDay() || 7))}, {day(date)}</h3><div>{times.map((slot) => <button type="button" key={slot} aria-pressed={local(slot) === own.at} onClick={() => set('at')(local(slot))}>{time(slot)}</button>)}</div></section>)}</div>}
      </div>
      <Field wide label={t('w.meet.at')} name="starts_at" hint={t('w.meet.at.hint')}><input type="datetime-local" required value={own.at} onChange={(event) => set('at')(event.target.value)}/></Field>
      <Actions><Button type="submit" tone="main" disabled={act.busy || !members.length || !own.at}>{t(before ? 'w.meet.save' : 'w.meet.send')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions>
    </Form>
  </Dialog>;
}
