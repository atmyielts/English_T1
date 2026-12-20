// Signing in, choosing a workspace, opening a new one and accepting an invitation.
import './site.css';
import React, { useState, type ReactNode } from 'react';
import { INDUSTRIES, SIZE_BANDS } from '../../../../packages/company-core/src/mod.ts';
import { accountLink } from '../../../../packages/assessment-web/src/account-links';
import { supabase } from '../../../../packages/assessment-web/src/client';
import { api, type Org } from '../api.ts';
import { useSpeak } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Link, navigate } from '../router.tsx';
import { useSession } from '../session.tsx';
import { Button, Choose, Form, Go, Input, Trouble, useAct, useLoad, Wait } from '../ui.tsx';
import { Top } from './Top.tsx';

export const Gate = ({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) => <><Top plain/><main id="main" className="gate"><div className="gate-say"><h1>{title}</h1>{lead && <p>{lead}</p>}<div className="panel">{children}</div></div><div className="gate-art" aria-hidden="true"><Wordmark label=""/></div></main></>;

/** Kleon's own pages over the shared Schood account: the same people, rules and letters as every
    Schood service. Links in those letters open on schood.online, which brings the person back here. */
export function SignIn() {
  const { t } = useSpeak(), act = useAct(), [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin'), [wrong, setWrong] = useState(''), [sent, setSent] = useState('');
  const [form, setForm] = useState({ email: '', password: '', name: '', phone: '+998 ' }), set = (field: keyof typeof form) => (value: string) => setForm((before) => ({ ...before, [field]: value }));
  const go = (next: typeof mode) => { setMode(next); setWrong(''); setSent(''); };
  const submit = async () => {
    setWrong(''); setSent('');
    const auth = supabase!.auth, email = form.email.trim(), { password } = form;
    if (mode === 'signup' && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) return setWrong(t('in.weak'));
    const phone = form.phone.replace(/[^\d+]/g, ''), [first_name, ...rest] = form.name.trim().split(/\s+/), last_name = rest.join(' ');
    if (mode === 'signup' && phone.replace(/\D/g, '').length < 10) return setWrong(t('in.phone.bad'));
    const { error, ...answer } = mode === 'signin' ? await auth.signInWithPassword({ email, password }) : mode === 'forgot' ? await auth.resetPasswordForEmail(email, { redirectTo: accountLink('reset').replace(/&returnTo.*/, '') })
      : await auth.signUp({ email, password, options: { data: { first_name, ...(last_name ? { last_name } : {}), phone }, emailRedirectTo: accountLink('signin').replace('mode=signin&', '') } });
    // The sign-in service answers in English only.
    const code = (error as { code?: string } | null)?.code;
    if (error) return setWrong(t(code === 'invalid_credentials' ? 'in.bad' : code === 'email_not_confirmed' ? 'in.unconfirmed' : code === 'user_already_exists' ? 'in.exists' : code === 'weak_password' ? 'in.weak' : error.status === 429 ? 'error.too_many_requests' : 'error.other'));
    if (mode === 'forgot') setSent(t('in.forgot.sent'));
    // An address that already has an account comes back without any identity.
    else if (mode === 'signup') { const { user, session } = answer.data as { user: { identities?: unknown[] } | null; session: unknown }; if (user && !user.identities?.length) setWrong(t('in.exists')); else if (!session) setSent(t('in.sent', { email })); }
  };
  return <Gate title={t(mode === 'signup' ? 'in.create.title' : mode === 'forgot' ? 'in.forgot.title' : 'in.title')} lead={t(mode === 'forgot' ? 'in.forgot.lead' : 'in.lead')}>
    {sent ? <p className="note good" role="status">{sent}</p> : <Form key={mode} act={act} onSubmit={submit}>
      {mode === 'signup' && <><Input wide label={t('new.you')} required autoComplete="name" value={form.name} set={set('name')}/><Input wide label={t('apply.phone')} type="tel" required autoComplete="tel" value={form.phone} set={set('phone')}/></>}
      <Input wide label={t('in.email')} type="email" required autoComplete="username" value={form.email} set={set('email')}/>
      {mode !== 'forgot' && <Input wide label={t('in.password')} type="password" required hint={mode === 'signup' ? t('in.weak') : undefined} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={form.password} set={set('password')}/>}
      {wrong && <p className="note bad" role="alert">{wrong}</p>}
      <div className="actions"><Button type="submit" tone="main" arrow disabled={act.busy}>{t(mode === 'signup' ? 'in.create' : mode === 'forgot' ? 'in.forgot.send' : 'in.submit')}</Button></div>
    </Form>}
    <div className="actions">{mode === 'signin' ? <><Button small onClick={() => go('signup')}>{t('in.create')}</Button><Button small tone="quiet" onClick={() => go('forgot')}>{t('in.forgot')}</Button></> : <Button small onClick={() => go('signin')}>{t('in.have')}</Button>}<a className="btn small quiet" href={accountLink('signin')}>{t('in.social')}</a></div>
    <p className="gate-person">{t('in.person')} <Link to="/applicants">{t('in.person.go')}</Link></p>
  </Gate>;
}

/** Shows its children once someone is signed in and their workspaces are known. */
export function Signed({ children }: { children: ReactNode }) {
  const { t, problem } = useSpeak(), { user, me, error } = useSession();
  if (user === '') return <SignIn/>;
  if (error && !me) return <main className="gate"><p className="note bad" role="alert">{problem(error)}</p></main>;
  return me ? <>{children}</> : <p className="loading" role="status" style={{ padding: '3rem var(--edge)' }}>{t('ui.loading')}</p>;
}

export function Pick() {
  const { t, code } = useSpeak(), { me, signOut } = useSession();
  return <Signed><Gate title={t('pick.title')} lead={me && !me.workspaces.length ? t('pick.none') : undefined}>
    <div className="doors">{me?.workspaces.map(({ org, member }) => <Link key={org.id} to={`/w/${org.id}`}><span>{org.name}</span><span className="tag">{code('role', member.role)}</span></Link>)}</div>
    <div className="actions">{(me?.self_serve || me?.staff) && <Go to="/start" tone={me.workspaces.length ? 'plain' : 'main'} arrow={!me.workspaces.length}>{t('pick.new')}</Go>}<Button tone="quiet" onClick={() => void signOut()}>{t('w.signout')}</Button></div>
  </Gate></Signed>;
}

export function Start() {
  const { t, code, locale } = useSpeak(), act = useAct(), { refresh } = useSession();
  const [form, setForm] = useState({ name: '', full_name: '', industry: 'logistics', size_band: '1-50', city: '', contact_phone: '' }), set = (field: keyof typeof form) => (value: string) => setForm((before) => ({ ...before, [field]: value }));
  return <Signed><Gate title={t('new.title')} lead={t('new.lead')}>
    <Form act={act} onSubmit={async () => { const { org } = await api<{ org: Org }>('orgs', { method: 'POST', body: { ...form, locale } }); await refresh(); navigate(`/w/${org.id}`); }}>
      <Input wide name="name" label={t('new.company')} required value={form.name} set={set('name')} autoComplete="organization"/>
      <Input wide name="full_name" label={t('new.you')} required value={form.full_name} set={set('full_name')} autoComplete="name"/>
      <Choose name="industry" label={t('new.industry')} value={form.industry} set={set('industry')} options={INDUSTRIES.map((id) => [id, code('industry', id)] as const)}/>
      <Choose name="size_band" label={t('new.size')} value={form.size_band} set={set('size_band')} options={SIZE_BANDS.map((id) => [id, id] as const)}/>
      <Input name="city" label={t('new.city')} value={form.city} set={set('city')} autoComplete="address-level2"/>
      <Input name="contact_phone" label={t('new.phone')} type="tel" value={form.contact_phone} set={set('contact_phone')} autoComplete="tel"/>
      <div className="actions"><Button type="submit" tone="main" arrow disabled={act.busy}>{t('pick.new')}</Button></div>
    </Form>
  </Gate></Signed>;
}

export function Join({ token }: { token: string }) {
  const { t } = useSpeak(), { user, refresh } = useSession(), act = useAct(), [name, setName] = useState<string | null>(null);
  const invite = useLoad<{ state: string; org: { id?: string; name: string }; full_name?: string | null }>(user === undefined ? null : `join/${encodeURIComponent(token)}`, { auth: Boolean(user) }), data = invite.data;
  if (user === '') return <SignIn/>;
  return <Gate title={data ? t('join.title', { company: data.org.name }) : t('ui.loading')} lead={data?.state === 'open' ? t('join.lead') : undefined}>
    <Wait of={invite}>{data && (data.state === 'joined' ? <Go to={`/w/${data.org.id}`} tone="main" arrow>{t('site.open')}</Go> : data.state !== 'open' ? <p>{t('join.closed')}</p>
      : <Form act={act} onSubmit={async () => { const joined = await api<{ org_id: string }>(`join/${encodeURIComponent(token)}`, { method: 'POST', body: { consent: true, full_name: name ?? data.full_name } }); await refresh(); navigate(`/w/${joined.org_id}`); }}>
        <Input wide name="full_name" label={t('new.you')} required value={name ?? data.full_name ?? ''} set={setName} autoComplete="name"/>
        <div className="actions"><Button type="submit" tone="main" arrow disabled={act.busy}>{t('join.yes')}</Button></div>
      </Form>)}</Wait>
    <Trouble act={{ error: '' }}/>
  </Gate>;
}
