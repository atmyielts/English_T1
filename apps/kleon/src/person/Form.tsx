// What a company asks about a person: the fields to fill in, and the same answers read back.
import React from 'react';
import { PROFILE_FIELDS, type FieldKind } from '../../../../supabase/functions/company/kleon/model.ts';
import { useSpeak, type Key, type Speak } from '../i18n/index.ts';
import type { ApplicationForm, FieldId, FormPhase, Profile } from '../types.ts';
import { Choose, Input } from '../ui.tsx';

export const FIELDS = PROFILE_FIELDS as Record<FieldId, FieldKind>;
export const FIELD_IDS = Object.keys(PROFILE_FIELDS) as FieldId[];
export const GROUPS = ['contact', 'work', 'terms', 'contract'] as const;
export const NOTHING: Profile = { fields: {}, answers: {} };
// Browsers fill in what they already know about the person.
const AUTO: Partial<Record<FieldId, string>> = { city: 'address-level2', birth_date: 'bday', address: 'street-address', phone2: 'tel' };
/** The choices of a ready field are texts named after the field, such as `experience.none`. */
export const choiceName = ({ code }: Speak, id: FieldId, value: string) => id === 'licence' && value.length === 1 ? value : code(id, value);

/** Several short choices at once, as chips. */
export function Chips({ label, name, options, value, set, one, hint }: { label: string; name?: string; options: readonly (readonly [string, string])[]; value: string[]; set: (value: string[]) => void; one?: boolean; hint?: string }) {
  return <fieldset className="field wide chips"><legend className="label">{label}</legend><div>{options.map(([id, text]) => <label key={id}><input type={one ? 'radio' : 'checkbox'} name={`${name}-chips`} checked={value.includes(id)} onChange={(event) => set(one ? [id] : event.target.checked ? [...value, id] : value.filter((entry) => entry !== id))}/><span>{text}</span></label>)}</div>{hint && <span className="hint">{hint}</span>}</fieldset>;
}

/** `phases`: which parts of the form to show now. Server errors land on the field by its name. */
export function FormFields({ form, value, set, phases, heads }: { form: ApplicationForm; value: Profile; set: (value: Profile) => void; phases: readonly FormPhase[]; heads?: boolean }) {
  const speak = useSpeak(), { t, say, code } = speak;
  const put = (part: 'fields' | 'answers', id: string, next: unknown) => set({ ...value, [part]: { ...value[part], [id]: next === '' || Array.isArray(next) && !next.length ? null : next } });
  const ask = (part: 'fields' | 'answers', id: string, type: string, label: string, required: boolean, choices: readonly (readonly [string, string])[], hint?: string) => {
    const name = `${part}.${id}`, now = (value[part] as Record<string, unknown>)[id], text = now === undefined || now === null ? '' : String(now), mark = required ? label : `${label} (${t('ui.optional').toLowerCase()})`;
    if (type === 'many') return <Chips key={name} name={name} label={mark} hint={hint} options={choices} value={(now as string[] | null) ?? []} set={(next) => put(part, id, next)}/>;
    if (type === 'yes_no') return <Chips key={name} one name={name} label={mark} hint={hint} options={[['yes', t('form.yes')], ['no', t('form.no')]]} value={now === true ? ['yes'] : now === false ? ['no'] : []} set={([next]) => put(part, id, next === 'yes')}/>;
    if (type === 'one') return <Choose key={name} name={name} label={mark} hint={hint} empty={t('q.pick')} value={text} set={(next) => put(part, id, next)} options={choices} wide={part === 'answers'}/>;
    const kind = { date: { type: 'date' }, phone: { type: 'tel', inputMode: 'tel' }, number: { inputMode: 'numeric' }, link: { type: 'url', placeholder: 'https://' } }[type] as object | undefined;
    return <Input key={name} name={name} label={mark} hint={hint} required={required} wide={part === 'answers' || type === 'link'} long={type === 'long' ? 3 : undefined} autoComplete={part === 'fields' ? AUTO[id as FieldId] : undefined} value={text} set={(next) => put(part, id, next)} {...kind}/>;
  };
  const shown = FIELD_IDS.filter((id) => form.fields[id] && phases.includes(form.fields[id]!.when)), own = form.questions.filter((row) => phases.includes(row.when));
  const field = (id: FieldId) => ask('fields', id, FIELDS[id].type, t(`form.${id}` as Key), form.fields[id]!.required, (FIELDS[id].options ?? []).map((option) => [option, choiceName(speak, id, option)] as const));
  const questions = own.map((row) => ask('answers', row.id, row.type, say(row.label), row.required, (row.options ?? []).map((option) => [option.id, say(option.text)] as const), say(row.hint) || undefined));
  if (!heads) return <>{shown.map(field)}{questions}</>;
  return <>{GROUPS.map((group) => { const mine = shown.filter((id) => FIELDS[id].group === group); return mine.length > 0 && <React.Fragment key={group}><h3 className="form-head">{code('form.group', group)}{group === 'contract' && <small>{t('form.contract.text')}</small>}</h3>{mine.map(field)}</React.Fragment>; })}
    {questions.length > 0 && <><h3 className="form-head">{t('form.group.own')}</h3>{questions}</>}</>;
}
/** What the browser holds as text goes out as what it means. */
export function outgoing(form: ApplicationForm, value: Profile): Profile {
  const tidy = (row: Record<string, unknown>, isNumber: (id: string) => boolean) => Object.fromEntries(Object.entries(row).map(([id, entry]) =>
    [id, typeof entry !== 'string' ? entry : !entry.trim() ? null : isNumber(id) ? Number(entry.replace(/\s/g, '').replace(',', '.')) : entry.trim()]));
  return { fields: tidy(value.fields, (id) => FIELDS[id as FieldId]?.type === 'number'), answers: tidy(value.answers, (id) => form.questions.find((row) => row.id === id)?.type === 'number') };
}

export interface ProfileRow { id: string; label: string; value: string; link?: string; group: string }
/** Everything the person told, in the order of the form. */
export function profileRows(speak: Speak, form: ApplicationForm, profile: Profile | null | undefined): ProfileRow[] {
  const { t, say, day, num } = speak, told = (value: unknown) => value !== undefined && value !== null;
  const show = (type: string, value: unknown, name: (id: string) => string): string => Array.isArray(value) ? value.map((one) => name(String(one))).join(', ') : typeof value === 'boolean' ? t(value ? 'form.yes' : 'form.no') : type === 'date' ? `${day(String(value))} ${String(value).slice(0, 4)}` : type === 'number' ? num(Number(value)) : type === 'one' ? name(String(value)) : String(value);
  const fields = FIELD_IDS.filter((id) => told(profile?.fields[id])).map((id): ProfileRow => {
    const value = profile!.fields[id];
    return { id, group: FIELDS[id].group, label: t(`form.${id}` as Key), value: show(FIELDS[id].type, value, (one) => choiceName(speak, id, one)), link: id === 'cv' ? String(value) : id === 'telegram' ? `https://t.me/${String(value).replace(/^(https?:\/\/)?(t\.me\/)?@?/, '')}` : undefined };
  });
  const answers = form.questions.filter((row) => told(profile?.answers[row.id])).map((row): ProfileRow => {
    const value = profile!.answers[row.id];
    return { id: `q-${row.id}`, group: 'own', label: say(row.label), value: show(row.type, value, (id) => say(row.options?.find((option) => option.id === id)?.text)), link: row.type === 'link' ? String(value) : undefined };
  });
  return [...fields, ...answers];
}
