// Every film, picture, recording and file the library points at, and one place to move a link.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { FileView, Film, mediaOf, pictureOf } from '../media.tsx';
import { Link } from '../router.tsx';
import type { MediaRow } from '../types.ts';
import { Actions, Button, Dialog, Form, Input, Tag, useAct, Wait } from '../ui.tsx';
import { Nothing, Panel, useRead, useWork } from './parts.tsx';

export function MediaList({ find }: { find: string }) {
  const { t, say, code } = useSpeak(), { to, call } = useWork(), read = useRead<{ media: MediaRow[] }>('media'), act = useAct(), [look, setLook] = useState<MediaRow | null>(null), [move, setMove] = useState<MediaRow | null>(null), [next, setNext] = useState(''), [moved, setMoved] = useState<number | null>(null);
  const rows = (read.data?.media ?? []).filter((row) => !find || `${row.url} ${row.uses.map((one) => say(one.title)).join(' ')}`.toLowerCase().includes(find.toLowerCase()));
  return <Wait of={read}><p className="hint">{t('w.media.text')}</p>{moved !== null && <p className="note" role="status">{t('w.media.moved', { count: moved })}</p>}
    <Panel flush>{rows.length ? <ul className="w-media">{rows.map((row) => { const media = mediaOf(row.url); return <li key={row.url}><button type="button" className="w-media-look" onClick={() => setLook(row)} aria-label={`${t('w.lib.preview')}: ${row.url}`}>{row.type === 'picture' ? <img src={pictureOf(row.url)} alt="" loading="lazy" referrerPolicy="no-referrer"/> : media.kind === 'youtube' ? <img src={`https://i.ytimg.com/vi/${media.id}/mqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer"/> : <span>{code('block', row.type)}</span>}</button>
      <div><p><Tag>{code('block', row.type)}</Tag> <strong>{media.name}</strong></p><p className="w-media-url">{row.url}</p><small>{row.uses.map((one, index) => <React.Fragment key={one.id}>{index > 0 && ', '}<Link to={to(`library/${one.kind}/${one.id}`)}>{say(one.title)}</Link></React.Fragment>)}</small></div>
      <Button small onClick={() => { act.clear(); setNext(''); setMoved(null); setMove(row); }}>{t('w.media.move')}</Button></li>; })}</ul> : <Nothing>{t('w.media.none')}</Nothing>}</Panel>
    {look && <Dialog title={say(look.uses[0]?.title) || t('w.lib.preview')} close={() => setLook(null)} wide>{look.type === 'picture' ? <img className="w-seen" src={pictureOf(look.url)} alt="" referrerPolicy="no-referrer"/> : look.type === 'file' ? <FileView url={look.url} title={t('media.file')}/> : <Film url={look.url} title={say(look.uses[0]?.title)}/>}</Dialog>}
    {move && <Dialog title={t('w.media.move')} close={() => setMove(null)}><p>{t('w.media.move.text')}</p><p className="w-media-url">{move.url}</p><Form act={act} onSubmit={async () => { const { changed } = await call<{ changed: number }>('media/replace', 'POST', { from: move.url, to: next }); await read.reload(); setMoved(changed); setMove(null); }}><Input wide name="to" type="url" label={t('w.media.new')} required value={next} set={setNext} placeholder="https://"/><Actions><Button type="submit" tone="main" disabled={act.busy || !next.trim()}>{t('w.media.move')}</Button></Actions></Form></Dialog>}
  </Wait>;
}
