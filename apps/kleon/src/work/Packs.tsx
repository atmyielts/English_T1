// Templates: whole jobs, conversations to practise and handbook pages. Each is added as a draft and
// then belongs to the company.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { PACKS } from '../packs/counts.ts';
import { LOAD, sourceOf, type PackId } from '../packs/load.ts';
import { Link, navigate } from '../router.tsx';
import type { Library } from '../types.ts';
import { Actions, Button, Dialog, Form, Input, Tag, Tick, Trouble, useAct, Wait } from '../ui.tsx';
import { Page, Panel, useRead, useWork } from './parts.tsx';

/** `has`: the sources already in the library. */
export function Packs({ has = [] }: { has?: readonly string[] }) {
  const { t, locale } = useSpeak(), { call, to, home } = useWork(), act = useAct();
  const add = (id: PackId) => void act.run(async () => {
    const [{ default: file }, { inLanguage }] = await Promise.all([LOAD[id](), import('../packs/make.ts')]);
    const { vacancy } = await call<{ vacancy: string | null }>('library/import', 'POST', inLanguage(file, locale));
    await home.reload();
    navigate(to(vacancy ? `vacancies/${vacancy}` : 'library?tab=lessons&status=draft'));
  });
  return <><ul className="w-packs">{PACKS.map(({ id, lessons, questions, days }) => <li key={id}><h3>{t(`packs.${id}`)}</h3><p>{t('packs.count', { lessons, questions, days })}</p>
    <Actions>{has.includes(sourceOf(id)) ? <Tag tone="good">{t('tpl.added')}</Tag> : <Button disabled={act.busy} onClick={() => add(id)}>{t('w.pack.add')}</Button>}<a className="btn quiet" href={`/packs/${id}`} target="_blank" rel="noopener">{t('tpl.look')}</a></Actions></li>)}</ul><Trouble act={act}/></>;
}

export default function Templates() {
  const { t } = useSpeak(), { to, call, hr } = useWork(), read = useRead<Library>('library'), act = useAct(), [open, setOpen] = useState(false), data = read.data;
  const has = data ? [...new Set([...data.lessons, ...data.articles ?? []].map((row) => row.source ?? ''))] : [];
  const talks = () => void act.run(async () => {
    const [{ default: file }, { inLanguage }] = await Promise.all([import('../packs/talks.ts'), import('../packs/make.ts')]);
    await call('library/import', 'POST', inLanguage(file, 'en'));
    navigate(to('library?tab=lessons&status=draft'));
  });
  return <Page title={t('nav.packs')} lead={t('tpl.lead')} back={[to('library'), t('w.nav.library')]}>
    <Wait of={read}>{data && <>
      <Panel title={t('tpl.jobs')}><p className="w-say">{t('tpl.jobs.text')}</p><Packs has={has}/><p className="hint">{t('packs.care')}</p></Panel>
      {data.articles && <Panel title={t('tpl.more')}><ul className="w-packs">
        <li><h3>{t('w.lib.articles')}</h3><p>{t('tpl.book.text')}</p><Actions>{has.includes('Kleon: handbook 1') ? <Tag tone="good">{t('tpl.added')}</Tag> : <Button disabled={!hr} onClick={() => setOpen(true)}>{t('tpl.book.do')}</Button>}</Actions></li>
        <li><h3>{t('packs.talks')}</h3><p>{t('packs.talks.text')}</p><Actions>{has.includes(sourceOf('talks')) ? <Tag tone="good">{t('tpl.added')}</Tag> : <Button disabled={act.busy || !hr} onClick={talks}>{t('w.pack.add')}</Button>}</Actions></li>
      </ul><Trouble act={act}/></Panel>}
      <Panel title={t('tpl.own')}><p className="w-say">{t('tpl.own.text')}</p><Actions><Link className="btn" to={to('library?bring=1')}>{t('bring.do')}</Link></Actions></Panel>
    </>}</Wait>
    {open && <Handbook close={() => setOpen(false)}/>}
  </Page>;
}

type Book = typeof import('../packs/handbook.ts');
/** Which pages, then only the blanks those pages have. */
function Handbook({ close }: { close: () => void }) {
  const { t, locale } = useSpeak(), { call, to } = useWork(), act = useAct(), [book, setBook] = useState<Book | null>(null), [off, setOff] = useState<string[]>([]), [answers, setAnswers] = useState<Record<string, string>>({});
  React.useEffect(() => { void act.run(async () => setBook(await import('../packs/handbook.ts'))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const at = locale === 'en' ? 0 : locale === 'ru' ? 1 : 2, chosen = book?.PAGES.filter(({ id }) => !off.includes(id)) ?? [], asked = book?.BLANKS.filter((blank) => chosen.some(({ body }) => book.needs(body).includes(blank))) ?? [], left = asked.filter(({ id }) => !answers[id]?.trim()).length;
  return <Dialog title={t('tpl.book.title')} close={close} wide>{book ? <Form act={act} onSubmit={async () => { await call('library/import', 'POST', book.handbook(chosen.map(({ id }) => id), answers)); navigate(to('library?tab=articles&status=draft')); }}>
    <fieldset className="wide tpl-pages"><legend className="label">{t('tpl.book.pages')}</legend>{book.PAGES.map(({ id, title }) => <Tick key={id} checked={!off.includes(id)} set={(on) => setOff((before) => on ? before.filter((one) => one !== id) : [...before, id])}>{title[at]}</Tick>)}</fieldset>
    {asked.length > 0 && <p className="wide hint">{t('tpl.book.blanks')}</p>}
    {asked.map(({ id, label, kind }) => <Input key={id} name={id} label={label[at]} type={kind} {...(kind === 'number' ? { min: 0, max: 365 } : { maxLength: 80 })} value={answers[id] ?? ''} set={(value) => setAnswers((before) => ({ ...before, [id]: value }))}/>)}
    <p className="wide hint">{left > 0 && `${t('tpl.book.left', { count: left })} `}{t('tpl.book.law')}</p>
    <Actions><Button type="submit" tone="main" disabled={act.busy || !chosen.length}>{t(act.busy ? 'ui.loading' : 'tpl.book.add')}</Button></Actions>
  </Form> : <Trouble act={act}/>}</Dialog>;
}
