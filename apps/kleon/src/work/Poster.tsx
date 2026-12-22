// One printed page for a door or a notice board: the job in a few words and the address
// of its page, set large enough to type from. No QR code: QR libraries stay out of the apps
// (docs/assessment-cloud/CERTIFICATE_DOCUMENTS.md).
import React, { useState } from 'react';
import { Wordmark } from '../mark.tsx';
import { catalogs, useSpeak } from '../i18n/index.ts';
import type { Locale, VacancyPage, Words } from '../types.ts';
import { Button, Choose, Wait } from '../ui.tsx';
import { lines, Page, useRead, useWork } from './parts.tsx';

export default function Poster({ id }: { id: string }) {
  const { t, code, locale, money } = useSpeak(), { to, org } = useWork(), read = useRead<VacancyPage>(`vacancies/${id}`), row = read.data?.vacancy, [chosen, setChosen] = useState<Locale | null>(null);
  if (!row) return <Wait of={read}/>;
  const lang = chosen ?? (row.languages.includes(locale) ? locale : row.languages[0] ?? locale), words = catalogs[lang], own = (value: Words | null | undefined) => value?.[lang] ?? value?.ru ?? value?.uz ?? value?.en ?? '', { about } = row;
  const sum = (value: number) => money(value, row.currency).replace(t('money.UZS'), words['money.UZS']);
  const pay = about.pay_from ? about.pay_to ? `${sum(about.pay_from)} – ${sum(about.pay_to)}` : sum(about.pay_from) : '', duties = lines(own(about.duties)).slice(0, 4), short = own(about.summary);
  return <Page title={t('post.title')} back={[to(`vacancies/${id}`), row.title]} lead={t('post.lead')} actions={<><Choose label={t('locale.label')} value={lang} set={setChosen} options={row.languages.map((one) => [one, code('lang', one)] as const)}/><Button tone="main" onClick={() => print()}>{t('post.print')}</Button></>}>
    {row.status !== 'open' && <p className="note warn">{t('post.closed')}</p>}
    <article className="poster" lang={lang} aria-label={t('post.title')}>
      <header><strong>{org.name}</strong><span>{words['post.we']}</span></header>
      <div className="poster-job"><h2 className={row.title.length > 26 ? 'long' : undefined}>{row.title}</h2>{pay && <p className="poster-pay">{pay}</p>}{[row.branch, about.schedule].some(Boolean) && <p>{[row.branch, about.schedule].filter(Boolean).join(' · ')}</p>}{duties.length ? <ul>{duties.map((line) => <li key={line}>{line.replace(/^[-–•*]\s*/, '')}</li>)}</ul> : short && <p>{short}</p>}</div>
      <footer><h3>{words['post.type']}</h3><p className="poster-at">{location.host}/j/<span>{row.slug}</span></p><p>{words['post.free']}</p><Wordmark label="Kleon"/></footer>
    </article>
  </Page>;
}
