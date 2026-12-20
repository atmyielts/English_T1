// Messages that wait for someone to send them, and the words the company uses.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import type { Locale, OutboxRow } from '../types.ts';
import { Actions, Button, Copy, Dialog, Form, Input, LOCALES, Prose, Tabs, Tag, Trouble, useAct, Wait } from '../ui.tsx';
import { Nothing, openMessage, Page, Panel, useRead, useWork } from './parts.tsx';

interface TextRow { kind: string; words: Record<Locale, { subject: string; body: string }>; changed: Locale[] }
export default function Messages() {
  const { t } = useSpeak(), { hr } = useWork(), [tab, setTab] = useState<'send' | 'texts'>('send'), box = useRead<{ messages: OutboxRow[] }>('outbox');
  return <Page title={t('w.nav.messages')} lead={t('w.msg.lead')}>
    {hr && <Tabs label={t('w.nav.messages')} value={tab} set={setTab} items={[['send', t('w.msg.waiting'), box.data?.messages.length], ['texts', t('w.msg.texts')]]}/>}
    {tab === 'send' ? <Wait of={box}>{box.data && <Outbox rows={box.data.messages} reload={box.reload}/>}</Wait> : <Texts/>}
  </Page>;
}

function Outbox({ rows, reload }: { rows: OutboxRow[]; reload: () => Promise<void> }) {
  const { t, code, moment } = useSpeak(), { call, to, home } = useWork(), act = useAct(), [opened, setOpened] = useState<string[]>([]);
  const mark = (row: OutboxRow, status: 'sent' | 'cancelled') => act.run(async () => { await call(`messages/${row.id}`, 'POST', { status }); await Promise.all([reload(), home.reload()]); });
  if (!rows.length) return <Nothing>{t('w.msg.none')}</Nothing>;
  return <><Trouble act={act}/><ul className="w-outbox">{rows.map((row) => { const href = openMessage(row, row.candidate), app = code('channel', row.channel), was = opened.includes(row.id); return <li key={row.id} className="w-panel">
    <header><div><Link to={to(`people/${row.candidate.id}`)}>{row.candidate.name}</Link><small>{code('text', row.kind)} · {row.vacancy} · {moment(row.created_at)}</small></div>{row.status === 'failed' ? <Tag tone="bad">{t('w.msg.failed')}</Tag> : <Tag>{app}</Tag>}</header>
    <div className="w-letter"><Prose text={row.body}/></div>
    <Actions>{href ? <a className={was ? 'btn small' : 'btn small main'} href={href} target="_blank" rel="noreferrer" onClick={() => setOpened([...opened, row.id])}>{t('w.msg.open', { app })}</a> : <span className="hint">{t('w.msg.noaddress')}</span>}<Copy text={row.body}/><Button small tone={was ? 'main' : 'plain'} disabled={act.busy} onClick={() => void mark(row, 'sent')}>{t('w.msg.done')}</Button><Button small tone="quiet" disabled={act.busy} onClick={() => void mark(row, 'cancelled')}>{t('w.msg.skip')}</Button></Actions>
  </li>; })}</ul></>;
}

function Texts() {
  const { t, code, locale } = useSpeak(), read = useRead<{ texts: TextRow[] }>('texts'), [edit, setEdit] = useState<TextRow | null>(null);
  return <Wait of={read}><Panel flush><ul className="w-list">{read.data?.texts.map((row) => <li key={row.kind}><button type="button" onClick={() => setEdit(row)}><span><strong>{code('text', row.kind)}</strong><small>{row.words[locale].body}</small></span>{row.changed.length > 0 && <Tag tone="accent">{t('w.msg.own')}</Tag>}<i aria-hidden="true">→</i></button></li>)}</ul></Panel>
    {edit && <EditText row={edit} close={() => setEdit(null)} done={read.reload}/>}</Wait>;
}
function EditText({ row, close, done }: { row: TextRow; close: () => void; done: () => Promise<void> }) {
  const { t, code, locale } = useSpeak(), { call } = useWork(), act = useAct(), [tab, setTab] = useState<Locale>(locale), [words, setWords] = useState(row.words), now = words[tab], set = (field: 'subject' | 'body') => (value: string) => setWords({ ...words, [tab]: { ...now, [field]: value } });
  const save = async (reset = false) => { await call(`texts/${row.kind}`, 'PUT', { locale: tab, ...(reset ? { reset: true } : now) }); await done(); close(); };
  return <Dialog title={code('text', row.kind)} close={close}><Tabs label={t('locale.label')} value={tab} set={setTab} items={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
    <Form act={act} onSubmit={() => save()}><Input wide name="subject" label={t('w.subject')} required value={now.subject} set={set('subject')}/><Input long={7} name="body" label={t('w.text')} hint={t('w.msg.fill')} required value={now.body} set={set('body')}/>
      <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button>{row.changed.includes(tab) && <Button disabled={act.busy} onClick={() => void act.run(() => save(true))}>{t('w.msg.reset')}</Button>}</Actions></Form></Dialog>;
}
