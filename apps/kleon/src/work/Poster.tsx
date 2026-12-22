// One printed page for a door or a notice board: the job in a few words and a code that opens it.
import qrcode from 'qrcode-generator';
import React, { useMemo, useState } from 'react';
import { Wordmark } from '../mark.tsx';
import { catalogs, useSpeak } from '../i18n/index.ts';
import type { Locale, VacancyPage, Words } from '../types.ts';
import { Button, Choose, Wait } from '../ui.tsx';
import { lines, Page, useRead, useWork } from './parts.tsx';

/** Drawn as one path, so it prints sharp at any size. Error correction M survives a crease. */
function Code({ value, label }: { value: string; label: string }) {
  const [size, path] = useMemo(() => {
    const code = qrcode(0, 'M'); code.addData(value); code.make();
    const count = code.getModuleCount(); let d = '';
    for (let row = 0; row < count; row++) for (let at = 0; at < count; at++) if (code.isDark(row, at)) d += `M${at + 4} ${row + 4}h1v1h-1z`;
    return [count + 8, d];
  }, [value]);
  return <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff"/><path d={path} fill="#15101c"/></svg>;
}

export default function Poster({ id }: { id: string }) {
  const { t, code, locale, money } = useSpeak(), { to, org } = useWork(), read = useRead<VacancyPage>(`vacancies/${id}`), row = read.data?.vacancy, [chosen, setChosen] = useState<Locale | null>(null);
  if (!row) return <Wait of={read}/>;
  const lang = chosen ?? (row.languages.includes(locale) ? locale : row.languages[0] ?? locale), words = catalogs[lang], own = (value: Words | null | undefined) => value?.[lang] ?? value?.ru ?? value?.uz ?? value?.en ?? '', { about } = row;
  const url = `${location.origin}/j/${row.slug}?from=poster&lang=${lang}`, sum = (value: number) => money(value, row.currency).replace(t('money.UZS'), words['money.UZS']);
  const pay = about.pay_from ? about.pay_to ? `${sum(about.pay_from)} – ${sum(about.pay_to)}` : sum(about.pay_from) : '', duties = lines(own(about.duties)).slice(0, 4), short = own(about.summary);
  return <Page title={t('post.title')} back={[to(`vacancies/${id}`), row.title]} lead={t('post.lead')} actions={<><Choose label={t('locale.label')} value={lang} set={setChosen} options={row.languages.map((one) => [one, code('lang', one)] as const)}/><Button tone="main" onClick={() => print()}>{t('post.print')}</Button></>}>
    {row.status !== 'open' && <p className="note warn">{t('post.closed')}</p>}
    <article className="poster" lang={lang} aria-label={t('post.title')}>
      <header><strong>{org.name}</strong><span>{words['post.we']}</span></header>
      <div className="poster-job"><h2 className={row.title.length > 26 ? 'long' : undefined}>{row.title}</h2>{pay && <p className="poster-pay">{pay}</p>}{[row.branch, about.schedule].some(Boolean) && <p>{[row.branch, about.schedule].filter(Boolean).join(' · ')}</p>}{duties.length ? <ul>{duties.map((line) => <li key={line}>{line.replace(/^[-–•*]\s*/, '')}</li>)}</ul> : short && <p>{short}</p>}</div>
      <footer><div className="poster-code"><Code value={url} label={t('post.qr')}/></div><div><h3>{words['post.scan']}</h3><p>{words['post.scan.text']}</p><small>{`${location.host}/j/${row.slug}`}</small><Wordmark label="Kleon"/></div></footer>
    </article>
  </Page>;
}
