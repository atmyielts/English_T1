// What the company already has, brought in: a file or pasted text becomes handbook pages or a
// lesson in its own words, or an AI draft from them. A person approves all of it first.
import React, { useMemo, useState, type DragEvent } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { navigate } from '../router.tsx';
import { Actions, Button, Choose, cx, Dialog, Form, Input, LOCALES, useAct } from '../ui.tsx';
import { FileTrouble, lessonFrom, pagesFrom, readFile } from './gather.ts';
import { useWork } from './parts.tsx';

const WAYS = ['pages', 'lesson', 'short', 'talk'] as const;
export type Way = (typeof WAYS)[number];
const AI_MOST = 12_000, AI_LEAST = 200;

export function Bring({ first, close, done }: { first: Way; close: () => void; done: () => Promise<void> }) {
  const { t, code, locale, num } = useSpeak(), { call, to } = useWork(), act = useAct(), [way, setWay] = useState<Way>(first), [title, setTitle] = useState(''), [text, setText] = useState(''), [file, setFile] = useState(''), [language, setLanguage] = useState(locale), [wrong, setWrong] = useState(''), [reading, setReading] = useState(false), [over, setOver] = useState(false);
  const ai = way === 'short' || way === 'talk', length = text.trim().length, pages = useMemo(() => way === 'pages' ? pagesFrom(title.trim(), text.trim()) : [], [way, title, text]), fits = ai ? length >= AI_LEAST && length <= AI_MOST : length >= 20 && Boolean(title.trim()) && length <= 200_000;
  const take = async (picked?: File | null) => {
    if (!picked) return;
    setReading(true); setWrong('');
    try { const read = await readFile(picked); setTitle(read.title); setText(read.text); setFile(picked.name.slice(0, 120)); }
    catch (cause) { setWrong(t(`bring.${cause instanceof FileTrouble ? cause.why : 'broken'}`)); } finally { setReading(false); }
  };
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); void take(event.dataTransfer.files[0]); };
  const save = async () => {
    const say = (value: string) => ({ [language]: value }), source = file || null;
    if (ai) { const { lesson } = await call<{ lesson: string }>('library/draft', 'POST', { make: way === 'short' ? 'lesson' : 'talk', material: text.trim(), locale: language }); navigate(to(`library/lessons/${lesson}`)); return; }
    if (way === 'lesson') { const { row } = await call<{ row: { id: string } }>('library/lessons', 'POST', { title: say(title.trim()), ...lessonFrom(text.trim(), language), source }); navigate(to(`library/lessons/${row.id}`)); return; }
    let made = '';
    for (const page of pages) made = (await call<{ row: { id: string } }>('library/articles', 'POST', { title: say(page.title), body: say(page.text), source })).row.id;
    if (pages.length === 1) navigate(to(`library/articles/${made}`)); else await done();
  };
  return <Dialog title={t('bring.title')} close={close} wide><Form act={act} onSubmit={save}>
    <label className={cx('w-drop wide', over && 'over')} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <input type="file" accept=".pdf,.docx,.txt,.md" disabled={reading} onChange={(event) => { void take(event.target.files?.[0]); event.target.value = ''; }}/>
      <strong>{reading ? t('ui.loading') : file || t('bring.file')}</strong><span>{t('bring.file.text')}</span></label>
    {wrong && <p className="late wide" role="alert">{wrong}</p>}
    <Input long={file ? 9 : 6} name="text" label={t('bring.text')} hint={t(ai ? 'bring.count.ai' : 'bring.count', { count: num(length) })} required value={text} set={setText}/>
    <fieldset className="wide w-ways"><legend className="label">{t('bring.way')}</legend>{WAYS.map((id) => <label key={id}><input type="radio" name="way" checked={way === id} onChange={() => setWay(id)}/><span><strong>{t(`bring.${id}`)}</strong><small>{t(`bring.${id}.text`)}</small></span></label>)}</fieldset>
    {!ai && <Input wide name="title" label={t('w.title')} required value={title} set={(next) => setTitle(next.slice(0, 160))}/>}
    <Choose name="locale" label={t('bring.locale')} value={language} set={setLanguage} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
    <p className="hint wide">{ai ? t('bring.ai.care') : pages.length > 1 ? t('bring.many', { count: pages.length }) : t('bring.draft')}</p>
    <Actions><Button type="submit" tone="main" disabled={act.busy || reading || !fits}>{t(act.busy ? 'ui.loading' : ai ? 'w.ai.go' : 'bring.go')}</Button></Actions></Form></Dialog>;
}
