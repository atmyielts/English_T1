// A company's open jobs, one vacancy, and applying for it.
import '../site/site.css';
import '../content.css';
import './person.css';
import React, { useEffect, useState } from 'react';
import { SITE } from '../address.ts';
import { api } from '../api.ts';
import { useSpeak, type Speak } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Link, navigate, useLocation } from '../router.tsx';
import { Top } from '../site/Top.tsx';
import type { Brand, Channel, Front, Notice as NoticeInfo, PublicVacancy } from '../types.ts';
import { Button, Choose, Empty, Form, Go, Input, Rich, Tick, useAct, useLoad, Wait } from '../ui.tsx';
import { FormFields, NOTHING, outgoing } from './Form.tsx';

export const pay = ({ t, num, money }: Speak, { about, currency }: Pick<Front, 'about' | 'currency'>) => {
  const { pay_from: from, pay_to: to } = about;
  if (from !== null && to !== null && from !== to) return t('job.pay.range', { from: num(from), to: money(to, currency) });
  return from !== null ? t('job.pay.from', { from: money(from, currency) }) : to !== null ? money(to, currency) : '';
};
export const Foot = () => { const { t } = useSpeak(); return <footer className="person-foot"><Link to="/" className="logo"><Wordmark/></Link><span>{t('notice.7')}</span></footer>; };

/** `staff`: for someone the company added as a colleague, not an applicant. */
export function Notice({ company, notice, staff }: { company: string; notice: NoticeInfo; staff?: boolean }) {
  const { t } = useSpeak();
  return <details className="fold"><summary>{t('notice.title')}</summary><ul className="dots"><li>{t(staff ? 'staff.notice.1' : 'notice.1', { company })}</li><li>{t(staff ? 'staff.notice.2' : 'notice.2')}</li><li>{t('notice.3')}</li><li>{t(staff ? 'staff.notice.3' : 'notice.4', { months: notice.retention_months })}</li><li>{t('notice.5')}</li>{notice.contact && <li>{t('notice.6', { contact: notice.contact })}</li>}{!staff && <li>{t('notice.7')}</li>}</ul></details>;
}

export function Jobs({ company }: { company: string }) {
  const speak = useSpeak(), { t, say } = speak, page = useLoad<{ company: Brand | null; vacancies: Front[] }>(`public/kleon/jobs/${encodeURIComponent(company)}`, { auth: false }), data = page.data;
  useEffect(() => { if (data?.company) document.title = `${t('jobs.title')}: ${data.company.name}`; }, [data, t]);
  return <div className="person"><Top company={data?.company ?? null}/><main id="main" className="jobs"><Wait of={page}>{data && <>
    <h1>{t('jobs.title')}</h1>
    {data.vacancies.length ? <ul>{data.vacancies.map((vacancy) => <li key={vacancy.slug}><Link to={`/j/${vacancy.slug}`}><h2>{vacancy.title}</h2><p>{[vacancy.branch, vacancy.about.schedule, pay(speak, vacancy)].filter(Boolean).join(' · ')}</p>{vacancy.about.summary && <p>{say(vacancy.about.summary)}</p>}</Link></li>)}</ul> : <Empty title={t('jobs.title')}>{t('jobs.none')}</Empty>}
  </>}</Wait></main><Foot/></div>;
}

function Apply({ page }: { page: PublicVacancy }) {
  const { t, code, locale } = useSpeak(), act = useAct(), { query } = useLocation(), company = page.company?.name ?? '';
  const [form, setForm] = useState({ name: '', phone: '+998 ', email: '', support: '' }), [channel, setChannel] = useState<Channel>('telegram'), [adult, setAdult] = useState(false), [consent, setConsent] = useState(false), [profile, setProfile] = useState(NOTHING);
  const set = (field: keyof typeof form) => (value: string) => setForm((before) => ({ ...before, [field]: value }));
  return <section id="apply" className="apply" aria-labelledby="apply-title"><div><h2 id="apply-title">{t('apply.title')}</h2><p>{t('apply.lead')}</p></div>
    <Form act={act} onSubmit={async () => {
      const { key } = await api<{ key: string }>(`public/kleon/vacancies/${encodeURIComponent(page.vacancy.slug)}/apply`, { method: 'POST', auth: false, body: { ...form, email: form.email || null, support: form.support || null, profile: outgoing(page.form, profile), channel, locale, adult, consent, source: query.get('from') } });
      navigate(`/c/${key}`, { replace: true });
    }}>
      <Input wide name="name" label={t('apply.name')} required value={form.name} set={set('name')} autoComplete="name"/>
      <Input name="phone" label={t('apply.phone')} required type="tel" value={form.phone} set={set('phone')} autoComplete="tel"/>
      <Choose name="channel" label={t('apply.channel')} value={channel} set={setChannel} options={(['telegram', 'sms', 'email'] as const).map((id) => [id, code('channel', id)] as const)}/>
      {channel === 'email' && <Input wide name="email" label={t('apply.email')} required type="email" value={form.email} set={set('email')} autoComplete="email"/>}
      <FormFields form={page.form} value={profile} set={setProfile} phases={['apply']}/>
      <Input name="support" long={2} label={t('apply.support')} hint={t('ui.optional')} value={form.support} set={set('support')}/>
      <div className="full"><Notice company={company} notice={page.notice}/></div>
      <div className="full ticks"><Tick checked={adult} set={setAdult}>{t('apply.adult')}</Tick><Tick checked={consent} set={setConsent}>{t('apply.agree', { company })}</Tick></div>
      <div className="actions"><Button type="submit" tone="main" arrow disabled={act.busy || !adult || !consent}>{t('apply.send')}</Button></div>
    </Form>
  </section>;
}

/** A search result of its own: the job and the employer, and for job search the facts we are sure of. */
function useSearch(page: PublicVacancy | null) {
  const { t, say } = useSpeak();
  useEffect(() => {
    if (!page) return;
    const { vacancy: { title, branch, about, currency, opened_at, slug }, company, open } = page, employer = company?.name ?? '', meta = document.querySelector('meta[name=description]') ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'description' }));
    document.title = [title, employer, branch].filter(Boolean).join(', ');
    meta.setAttribute('content', (say(about.summary) || `${title}. ${employer}`).slice(0, 170));
    const canonical = document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical', href: `${SITE}/j/${slug}` })), facts = document.createElement('script');
    // Only an open vacancy whose place and first day we know: anything guessed would mislead people.
    if (open && employer && branch && opened_at && currency === 'UZS') {
      const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;'), part = (name: string, text: string) => text ? `<p><b>${safe(name)}</b></p><p>${safe(text).replace(/\n+/g, '<br>')}</p>` : '';
      facts.type = 'application/ld+json';
      facts.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title, datePosted: opened_at.slice(0, 10), directApply: true, hiringOrganization: { '@type': 'Organization', name: employer }, jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: branch, addressCountry: 'UZ' } },
        description: `<p>${safe(say(about.summary))}</p>${part(t('job.duties'), say(about.duties))}${part(t('job.conditions'), say(about.conditions))}${part(t('job.hard'), say(about.hard_parts))}${part(t('job.need'), about.requirements.map((row) => say(row.text)).join('\n'))}` });
      document.head.append(facts);
    }
    return () => { canonical.remove(); facts.remove(); };
  }, [page, t, say]);
}

export function Job({ slug }: { slug: string }) {
  const speak = useSpeak(), { t, say } = speak, page = useLoad<PublicVacancy>(`public/kleon/vacancies/${encodeURIComponent(slug)}`, { auth: false }), data = page.data;
  useSearch(data);
  const { about } = data?.vacancy ?? {}, facts = data ? [['job.pay', pay(speak, data.vacancy)], ['job.schedule', about?.schedule], ['job.place', data.vacancy.branch]] as const : [];
  return <div className="person"><Top company={data?.company ?? null}/><main id="main"><Wait of={page}>{data && about && <>
    <header className="job-top"><h1>{data.vacancy.title}</h1>{about.summary && <p>{say(about.summary)}</p>}
      <dl>{facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
      {data.open ? <a className="btn main go" href="#apply"><span className="lbl">{t('apply.title')}</span><span className="arrow" aria-hidden="true">↓</span></a> : <p className="note">{t('job.closed')}</p>}
    </header>
    <div className="job-body">
      {([['job.duties', about.duties], ['job.conditions', about.conditions], ['job.hard', about.hard_parts]] as const).map(([label, body]) => body && say(body) && <section key={label}><h2>{t(label)}</h2><Rich text={say(body)}/></section>)}
      {about.requirements.length > 0 && <section><h2>{t('job.need')}</h2><ul className="needs">{about.requirements.map((row, index) => <li key={index}><strong>{say(row.text)}</strong><span>{say(row.reason)}</span></li>)}</ul></section>}
      <section><h2>{t('job.path')}</h2><ol className="path">{data.steps.map((step, index) => <li key={index}><strong>{say(step.title)}</strong>{step.minutes ? <span>{t('ui.minutes', { count: step.minutes })}</span> : null}</li>)}</ol><p>{t('job.path.text')}</p></section>
    </div>
    {data.open && <Apply page={data}/>}
    <p className="more"><Go to={`/jobs/${data.company_id}`}>{t('job.others', { company: data.company?.name ?? '' })}</Go></p>
  </>}</Wait></main><Foot/></div>;
}
