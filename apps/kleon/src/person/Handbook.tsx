// The company's handbook on the employee's own page: ask in your own words and read the
// company's own passage, or open a page. When it says nothing, the question goes to a person.
import React, { useState } from 'react';
import { api } from '../api.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link, useLocation } from '../router.tsx';
import type { Article, Found, PersonPage } from '../types.ts';
import { Button, Rich, Trouble, useAct, useLoad, Wait } from '../ui.tsx';

export function Handbook({ id, page, send }: { id: string; page: PersonPage; send: (path: string, body: unknown) => Promise<unknown> }) {
  const { t, say, day, locale } = useSpeak(), { query } = useLocation(), open = query.get('page'), base = `public/kleon/me/${encodeURIComponent(id)}/handbook`, at = `/c/${id}/my/handbook`;
  const list = useLoad<{ articles: Omit<Article, 'body'>[] }>(base, { auth: false }), one = useLoad<{ article: Article }>(open ? `${base}?page=${encodeURIComponent(open)}` : null, { auth: false });
  const act = useAct(), [question, setQuestion] = useState(''), [asked, setAsked] = useState(''), [found, setFound] = useState<Found[] | null>(null), [sent, setSent] = useState(false);
  if (open) return <><p><Link to={at} className="book-back">← {t('book.title')}</Link></p>{one.data ? <article className="book-page"><h1>{say(one.data.article.title)}</h1><p className="hush">{t('book.changed', { day: day(one.data.article.updated_at.slice(0, 10)) })}</p><Rich text={say(one.data.article.body)}/></article> : <Wait of={one}/>}</>;
  const ask = () => act.run(async () => { const words = question.trim(), answer = await api<{ found: Found[] }>(base, { method: 'POST', body: { question: words, locale }, auth: false }); setFound(answer.found); setAsked(words); setSent(false); });
  const waiting = page.requests.some((row) => row.kind === 'question' && !row.answered_at), sure = found?.[0]?.sure;
  return <><h1>{t('book.title')}</h1><p className="room-lead">{t('book.lead')}</p>
    <form className="book-ask" role="search" onSubmit={(event) => { event.preventDefault(); void ask(); }}><input type="search" aria-label={t('book.ask')} placeholder={t('book.ask')} required minLength={2} maxLength={300} value={question} onChange={(event) => setQuestion(event.target.value)}/><Button type="submit" tone="main" disabled={act.busy || question.trim().length < 2}>{t('book.find')}</Button></form>
    <Trouble act={act}/>
    <div aria-live="polite">{found && <section className="book-found">
      <h2>{t(!found.length ? 'book.none' : sure ? 'book.found' : 'book.near')}</h2>
      {found.map((row, index) => <article key={`${row.id}-${index}`} className="card">{row.heading && <h3>{row.heading}</h3>}<Rich text={row.text}/><p><Link to={`${at}?page=${row.id}`}>{t('book.from', { title: row.title })}</Link></p></article>)}
      <div className="book-person">{sent ? <p role="status">{t('book.sent')}</p> : waiting ? <p>{t('book.waiting')}</p> : <><p>{t(sure ? 'book.not_it' : 'book.person')}</p><Button disabled={act.busy || asked.length < 5} onClick={() => void act.run(async () => { await send('requests', { kind: 'question', body: asked }); setSent(true); })}>{t('book.send')}</Button></>}</div>
    </section>}</div>
    <section className="todo"><h2>{t('book.pages')}</h2>{list.data ? <ul className="book-list">{list.data.articles.map((row) => <li key={row.id}><Link to={`${at}?page=${row.id}`}><strong>{say(row.title)}</strong><i aria-hidden="true">→</i></Link></li>)}</ul> : <Wait of={list}/>}</section></>;
}
