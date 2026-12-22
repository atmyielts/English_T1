// The applicant's own room: one private address, with everything about this job in its place.
// Overview, steps and lessons, interviews, the offer, the first days, messages, own details.
import '../site/site.css';
import '../content.css';
import './person.css';
import './room.css';
import '../course.css';
import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { STORAGE_KEY, useI18n } from '../../../../packages/service-i18n/src/i18n.tsx';
import { useLength } from '../course.tsx';
import { useSpeak, type Key } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import { Top } from '../site/Top.tsx';
import type { CourseShort, PersonPage, Profile } from '../types.ts';
import { Button, Choose, Confirm, Copy, cx, Empty, Form, Go, Input, LOCALES, Prose, Tag, Tick, today, Trouble, useAct, useLoad, Wait } from '../ui.tsx';
import { Icon, type IconName } from '../work/icons.tsx';
import { FormFields, NOTHING, outgoing } from './Form.tsx';
import { Foot, Notice } from './Job.tsx';
import { Handbook } from './Handbook.tsx';
import { checkLink, Skills } from './Skills.tsx';
import { Ask, Days, Meeting, Now, OfferCard, post, type Post, stepLink } from './Me.tsx';

type Section = '' | 'steps' | 'learning' | 'skills' | 'handbook' | 'interviews' | 'offer' | 'days' | 'messages' | 'details';
interface Part { id: string; page: PersonPage; send: Post; reload: () => Promise<void> }
const ahead = (row: PersonPage['interviews'][number]) => row.status === 'scheduled' && Date.parse(row.ends_at) > Date.now();
const unread = (page: PersonPage) => page.messages.filter((row) => !row.read).length;

const TRACK = ['assessment', 'review', 'interview', 'decision', 'offer', 'contract', 'hired'] as const;
/** The whole way on one line, with the place they have reached. */
function Track({ page }: { page: PersonPage }) {
  const { t, code } = useSpeak(), stage = page.stage === 'applied' ? 'assessment' : page.stage, stages = TRACK.filter((one) => one !== 'interview' || stage === 'interview' || page.interviews.length || page.steps.some((step) => step.kind === 'interview')), at = stages.indexOf(stage as never);
  if (at < 0) return null;
  return <section className="track" aria-labelledby="track"><h2 id="track">{t('room.where')}</h2><ol>{stages.map((one, index) => <li key={one} className={cx(index < at && 'past', index === at && 'at')} aria-current={index === at ? 'step' : undefined}><i aria-hidden="true"/><span>{code('track', one)}</span></li>)}</ol></section>;
}

const Todo = ({ to, title, text, icon }: { to: string; title: string; text?: ReactNode; icon: IconName }) => <li><Link to={to}><Icon name={icon}/><span><strong>{title}</strong>{text && <small>{text}</small>}</span><span className="arrow" aria-hidden="true">→</span></Link></li>;

/** A course in short: what it is, how far they are, and one tap to go on. */
function CourseCard({ id, course }: { id: string; course: CourseShort }) {
  const { t, say, day } = useSpeak(), length = useLength(), ready = Boolean(course.finished_at), late = course.due_on && !ready && course.due_on < today(), ranOut = course.expires_on && course.expires_on < today();
  return <li><Link to={`/c/${id}/course/${course.id}`} className={cx('course-card', ready && 'ready')}><div><p>{[length(course.minutes), course.due_on && !ready && t(late ? 'course.late' : 'course.due', { day: day(course.due_on) })].filter(Boolean).join(' · ')}</p><h3>{say(course.title)}</h3></div>
    <div>{!ready && <span className="outline-bar" aria-hidden="true"><i style={{ width: `${course.total ? course.done / course.total * 100 : 0}%` }}/></span>}<p>{ready ? course.code && course.expires_on ? t(ranOut ? 'paper.ran_out' : 'paper.until', { day: day(course.expires_on) }) : t('course.done') : t('course.progress', { done: course.done, total: course.total })}</p><span className="course-go"><span>{t(ready ? course.code ? 'paper.title' : 'course.look_again' : course.started ? 'course.go_on' : 'course.start')}</span><span aria-hidden="true">→</span></span></div></Link></li>;
}
function Learning({ id, page }: Part) {
  const { t } = useSpeak(), groups = [['room.learning.now', page.courses.filter((row) => !row.finished_at)], ['room.learning.done', page.courses.filter((row) => row.finished_at)]] as const;
  return <><h1>{t('room.learning')}</h1><p className="room-lead">{t('room.learning.lead')}</p>{groups.map(([name, rows]) => rows.length > 0 && <section key={name} className="todo"><h2>{t(name)}</h2><ul className="course-cards">{rows.map((course) => <CourseCard key={course.id} id={id} course={course}/>)}</ul></section>)}</>;
}

function Overview({ id, page, send }: Part) {
  const { t, say, code, day, moment } = useSpeak(), at = `/c/${id}/my`, over = page.stage === 'rejected' || page.stage === 'withdrawn' || Boolean(page.left_on), needed = page.own.skills.filter((row) => row.target !== null);
  const step = over ? undefined : page.steps.find((row) => row.kind !== 'interview' && (row.recheck || row.state === 'open')), meet = page.interviews.find(ahead), news = unread(page), due = page.plan?.items.filter((item) => item.day && item.due_on <= today() && !item.done_at && !item.signoff).length ?? 0;
  const things = [
    page.offer?.status === 'sent' && <Todo key="offer" icon="offer" to={`${at}/offer`} title={t('room.todo.offer')} text={page.offer.expires_at && t('me.now.offer.text', { when: moment(page.offer.expires_at) })}/>,
    step && ['applied', 'assessment'].includes(page.stage) && <Todo key="step" icon="steps" to={stepLink(id, step)} title={say(step.title)} text={[code('step', step.kind), step.minutes ? t('ui.minutes', { count: step.minutes }) : ''].filter(Boolean).join(' · ')}/>,
    meet && !meet.confirmed && <Todo key="meet" icon="interviews" to={`${at}/interviews`} title={t('room.todo.meet')} text={moment(meet.starts_at)}/>,
    ...page.own.checks.map((row) => <Todo key={row.id} icon="skills" to={checkLink(id, row.id)} title={t('room.check')} text={[t('ui.minutes', { count: row.minutes }), row.due_on && t('course.due', { day: day(row.due_on) })].filter(Boolean).join(' · ')}/>),
    due > 0 && <Todo key="days" icon="days" to={`${at}/days`} title={t('room.todo.days', { count: due })}/>,
    !over && page.missing.length > 0 && <Todo key="form" icon="person" to={`${at}/details`} title={t('room.todo.form', { count: page.missing.length })} text={t('room.todo.form.text')}/>,
    news > 0 && <Todo key="news" icon="messages" to={`${at}/messages`} title={t('room.todo.messages', { count: news })} text={page.messages.find((row) => !row.read)?.subject}/>,
  ].filter(Boolean);
  return <>
    <Now page={page} id={id}/>
    {!page.added && !page.left_on && <Track page={page}/>}
    <section className="todo"><h2>{t('room.todo')}</h2>{things.length ? <ul>{things}</ul> : <p className="hush">{t('room.todo.none')}</p>}</section>
    {!over && page.courses.some((row) => !row.finished_at) && <section className="todo"><h2>{t('room.learning')}</h2><ul className="course-cards">{page.courses.filter((row) => !row.finished_at).map((course) => <CourseCard key={course.id} id={id} course={course}/>)}</ul></section>}
    {needed.length > 0 && <section className="todo"><h2>{t('room.skills')}</h2><ul><Todo icon="skills" to={`${at}/skills`} title={t('room.skills.count', { count: needed.filter((row) => row.state === 'ready').length, of: needed.length })} text={needed.filter((row) => row.state !== 'ready').map((row) => code('skill', row.skill)).join(', ')}/></ul></section>}
    {Boolean(page.handbook) && !over && <section className="todo"><h2>{t('book.title')}</h2><ul><Todo icon="book" to={`${at}/handbook`} title={t('book.lead.short')} text={t('book.ask')}/></ul></section>}
    {page.decision && <section className="card"><h2>{t('me.reasons')}</h2><Prose text={page.decision.reasons}/><p className="hush">{t('me.reasons.by', { name: page.decision.decided_name ?? page.company?.name ?? '', when: day(page.decision.created_at) })}</p><Ask page={page} send={send}/></section>}
    {over && <NextJobs page={page} send={send}/>}
    {meet?.confirmed && <Meeting id={id} meet={meet} send={send}/>}
  </>;
}

function Steps({ id, page }: Part) {
  const { t, say, code } = useSpeak(), over = page.stage === 'withdrawn' || page.stage === 'rejected';
  return <><h1>{t('room.steps')}</h1>
    <ol className="room-steps">{page.steps.map((step, index) => {
      const open = !over && (step.state === 'open' || step.recheck), done = step.state === 'done', again = done && !step.recheck && (step.kind === 'lesson' || step.kind === 'course' || step.kind === 'info'), result = page.results.filter((row) => row.step === step.id).at(-1);
      return <li key={step.id} className={cx(step.state, open && 'now-open')}><span className={cx('dot', done && 'done')} aria-hidden="true">{done ? '✓' : index + 1}</span>
        <div><h2>{say(step.title)}</h2><p>{[code('step', step.kind), step.minutes ? t('ui.minutes', { count: step.minutes }) : '', step.recheck ? t('me.step.office') : ''].filter(Boolean).join(' · ')}</p></div>
        {result && <strong>{result.level ? t('me.results.level', { level: result.level.toUpperCase() }) : `${Math.round(result.percent)}%`}</strong>}
        {open && step.kind !== 'interview' ? <Go to={stepLink(id, step)} tone="main" arrow>{t(step.page === null ? 'me.step.open' : 'room.go_on')}</Go> : again ? <Go small to={stepLink(id, step)}>{t('room.again')}</Go> : done ? <span className="visually-hidden">{t('me.step.done')}</span> : null}</li>;
    })}</ol>
    {page.results.length > 0 && <section className="card"><h2>{t('room.level')}</h2>{page.results.map((row, index) => <div key={index} className="result"><h3>{say(page.steps.find((step) => step.id === row.step)?.title)}{row.supervised && <small>{t('me.results.second')}</small>}<strong>{row.level ? t('me.results.level', { level: row.level.toUpperCase() }) : `${Math.round(row.percent)}%`}</strong></h3><ul>{row.skills.map((skill) => <li key={skill.skill}><span>{code('skill', skill.skill)}</span><meter min={0} max={100} value={skill.percent} aria-label={code('skill', skill.skill)}/><span>{Math.round(skill.percent)}%</span></li>)}</ul></div>)}</section>}
  </>;
}

/** Their choice, asked once it matters: when this application has ended, or among their own details. */
function NextJobs({ page, send }: Pick<Part, 'page' | 'send'>) {
  const { t, day } = useSpeak(), act = useAct(), company = page.company?.name ?? '', until = page.pool?.until;
  if (!page.pool || page.added || page.stage === 'hired') return null;
  return <section className="card"><h2>{t('pool.me', { company })}</h2><p>{until ? t('pool.me.on', { company, day: `${day(until)} ${until.slice(0, 4)}` }) : t('pool.me.text', { company })}</p><Trouble act={act}/>
    <Button tone={until ? 'quiet' : 'main'} disabled={act.busy} onClick={() => void act.run(() => send('pool', { on: !until }))}>{t(until ? 'pool.me.no' : 'pool.me.yes')}</Button></section>;
}

/** Everything said both ways, newest first. */
function Messages({ id, page, send }: Part) {
  const { t, code, moment, day } = useSpeak(), company = page.company?.name ?? '';
  // What was new stays marked while they look at it.
  const [fresh] = useState(() => new Set(page.messages.filter((row) => !row.read).map((row) => row.id)));
  useEffect(() => { if (fresh.size) void send('read', {}); }, []);
  const all = [
    ...page.messages.filter((row) => row.kind !== 'answer').map((row) => ({ key: row.id, at: row.at, mine: false, title: row.subject ?? '', body: row.body, tag: '', isNew: fresh.has(row.id), note: '' })),
    ...page.requests.flatMap((row) => [{ key: `${row.id}-q`, at: row.created_at, mine: true, title: code('request', row.kind), body: row.body ?? '', tag: '', isNew: false, note: row.answer ? '' : t('me.ask.due', { when: moment(row.due_at) }) }, ...row.answer ? [{ key: `${row.id}-a`, at: row.answered_at!, mine: false, title: t('me.ask.answered', { when: day(row.answered_at!) }), body: row.answer, tag: '', isNew: page.messages.some((message) => message.kind === 'answer' && fresh.has(message.id)), note: '' }] : []]),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return <><h1>{t('room.messages')}</h1><p className="room-lead">{t('room.messages.text', { company })}</p>{page.stage !== 'withdrawn' && <Ask page={page} send={send}/>}
    {all.length ? <ol className="talk">{all.map((row) => <li key={row.key} className={cx(row.mine && 'mine')}><header><strong>{row.mine ? t('room.you') : company}</strong><time dateTime={row.at}>{moment(row.at)}</time>{row.isNew && <Tag tone="accent">{t('room.new')}</Tag>}</header>{row.title && <h2>{row.title}</h2>}{row.body && <Prose text={row.body}/>}{row.note && <p className="hush">{row.note}</p>}</li>)}</ol> : <Empty title={t('room.messages.none')}/>}
  </>;
}

function Details({ id, page, send, leave }: Part & { leave: () => void }) {
  const { t, code, day } = useSpeak(), { setLocale } = useI18n(), act = useAct(), { person, form } = page, over = page.stage === 'withdrawn' || page.stage === 'rejected', contract = page.stage === 'contract' || page.stage === 'hired', company = page.company?.name ?? '';
  const [name, setName] = useState(person.name), [email, setEmail] = useState(person.email ?? ''), [channel, setChannel] = useState(person.channel), [locale, setLanguage] = useState(person.locale), [value, setValue] = useState<Profile>({ ...NOTHING, ...page.profile }), [saved, setSaved] = useState(false);
  const touch = <T,>(set: (next: T) => void) => (next: T) => { setSaved(false); set(next); };
  return <><h1>{t('room.details')}</h1>
    {over ? <section className="card"><p className="big">{person.name}</p><p>{person.phone}</p></section> : <Form act={act} className="card room-form" onSubmit={async () => { await send('profile', { name, email: email || null, channel, locale, profile: outgoing(form, value) }); setLocale(locale); setSaved(true); }}>
      <Input wide name="name" label={t('apply.name')} required value={name} set={touch(setName)} autoComplete="name"/>
      <Input name="phone" label={t('apply.phone')} type="tel" value={person.phone} set={() => undefined} readOnly hint={t('room.phone.fixed')}/>
      <Input name="email" label={t('apply.email')} type="email" required={channel === 'email'} value={email} set={touch(setEmail)} autoComplete="email"/>
      <Choose name="channel" label={t('apply.channel')} value={channel} set={touch(setChannel)} options={(['telegram', 'sms', 'email'] as const).map((one) => [one, code('channel', one)] as const)}/>
      <Choose name="locale" label={t('room.language')} value={locale} set={touch(setLanguage)} options={LOCALES.map((one) => [one, code('lang', one)] as const)}/>
      <FormFields heads form={form} value={value} set={touch(setValue)} phases={contract ? ['apply', 'room', 'contract'] : ['apply', 'room']}/>
      <div className="actions"><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button><span role="status">{saved && <Tag tone="good">{t('room.saved')}</Tag>}</span></div>
    </Form>}
    {!over && <NextJobs page={page} send={send}/>}
    <section className="card"><h2>{t('room.privacy')}</h2><p>{t('me.keep')}</p><Copy text={`${location.origin}/c/${id}`} label={t('me.copy')}/><Notice company={company} notice={page.notice} staff={page.added}/>
      <details className="fold"><summary>{t('me.history')}</summary><ol className="history">{page.events.map((event) => <li key={event.id}><time dateTime={event.created_at}>{day(event.created_at)}</time>{event.kind === 'stage' && typeof event.data.to === 'string' ? code('stage', event.data.to) : code('event', event.kind)}</li>)}</ol></details>
      {page.stage !== 'hired' && <Button tone="quiet" onClick={leave}>{t(over ? 'me.erase' : 'me.leave')}</Button>}</section>
  </>;
}

const NAMES: Record<Exclude<Section, ''> | 'home', readonly [long: Key, short: Key, icon: IconName]> = {
  home: ['room.home', 'room.home', 'home'], steps: ['room.steps', 'room.steps.short', 'steps'], learning: ['room.learning', 'room.learning', 'learning'], interviews: ['room.meets', 'room.meets.short', 'interviews'], offer: ['room.offer', 'room.offer.short', 'offer'],
  skills: ['room.skills', 'room.skills.short', 'skills'], handbook: ['room.book', 'room.book', 'book'], days: ['room.days', 'room.days', 'days'], messages: ['room.messages', 'room.messages', 'messages'], details: ['room.details', 'room.details.short', 'person'],
};

export default function Room({ id, section }: { id: string; section: string }) {
  const { t } = useSpeak(), { locale, setLocale } = useI18n(), page = useLoad<PersonPage>(`public/kleon/me/${encodeURIComponent(id)}`, { auth: false }), act = useAct();
  // A server from before the skills existed says nothing about them.
  const data = useMemo(() => page.data && { ...page.data, own: page.data.own ?? { job: null, skills: [], ratings: [], checks: [] } }, [page.data]);
  const [adult, setAdult] = useState(false), [agree, setAgree] = useState(false), [leaving, setLeaving] = useState<'leave' | 'erase' | null>(null), [erase, setErase] = useState(false), [gone, setGone] = useState(false);
  const company = data?.company?.name ?? '', over = data?.stage === 'withdrawn' || data?.stage === 'rejected';
  useEffect(() => { if (data) document.title = `${data.vacancy.title}, ${company}`; }, [data]);
  // The next step is one tap away, so its code is already here by then.
  useEffect(() => { void import('./Step.tsx'); }, []);
  // Until someone picks a language here, the page speaks the one on their application.
  useEffect(() => { let chosen = true; try { chosen = Boolean(localStorage.getItem(STORAGE_KEY)) || new URLSearchParams(location.search).has('lang'); } catch { /* keep the browser's */ } if (data && !chosen && data.person.locale !== locale) setLocale(data.person.locale); }, [Boolean(data)]);
  const send: Post = async (path, body) => { await post(id, path, body); await page.reload(); };
  const places = useMemo(() => {
    if (!data) return [];
    const all: (Section | false)[] = ['', Boolean(data.plan) && 'days', data.steps.length > 0 && 'steps', data.courses.length > 0 && 'learning', data.own.skills.length + data.own.checks.length + (data.own.reviews?.length ?? 0) > 0 && 'skills', Boolean(data.handbook) && 'handbook', Boolean(data.offer) && 'offer', !data.added && 'interviews', 'messages', 'details'];
    return all.filter((one): one is Section => one !== false);
  }, [data]);
  // A phone has room for five. What steps back there is still one tap away on the overview.
  const days = places.includes('days'), offer = places.includes('offer'), spare: Section[] = [...days || data?.stage === 'hired' ? ['steps', 'offer', 'interviews', 'skills'] as const : offer ? ['interviews', 'learning'] as const : data?.interviews.length ? ['learning'] as const : ['interviews'] as const];
  const tabs = places.filter((one) => { const at = spare.indexOf(one); return at < 0 || places.length - at <= 5; }).slice(0, 5);

  if (gone) return <div className="person"><main id="main" className="step step-over"><h1>{t('me.erased')}</h1><p>{t('me.erased.text')}</p></main></div>;
  if (!data) return <div className="person"><Top company={null}/><main id="main" className="step"><Wait of={page}/></main></div>;
  if (!data.consented) return <div className="person"><Top company={data.company}/><main id="main" className="step"><h1>{t('me.hello', { name: data.person.name })}</h1><p>{t(data.added ? 'staff.agree' : 'me.agree', { company })}</p>{data.vacancy.title !== company && <p><strong>{data.vacancy.title}</strong></p>}<Notice company={company} notice={data.notice} staff={data.added}/><div className="ticks"><Tick checked={adult} set={setAdult}>{t('apply.adult')}</Tick><Tick checked={agree} set={setAgree}>{t(data.added ? 'staff.agree.tick' : 'apply.agree', { company })}</Tick></div><Trouble act={act}/><Button tone="main" arrow disabled={!adult || !agree || act.busy} onClick={() => void act.run(() => send('consent', { adult, consent: agree, locale }))}>{t('me.start')}</Button></main><Foot/></div>;

  const here = (places as string[]).includes(section) ? section as Section : '', part: Part = { id, page: data, send, reload: page.reload }, count = (one: Section) => one === 'messages' ? unread(data) : one === 'details' && !over ? data.missing.length : 0;
  const link = (one: Section, short: boolean) => { const [long, brief, icon] = NAMES[one || 'home'], number = count(one); return <Link key={one || 'home'} to={one ? `/c/${id}/my/${one}` : `/c/${id}`} aria-current={here === one ? 'page' : undefined}><Icon name={icon}/><span>{t(short ? brief : long)}</span>{number > 0 && <b>{number}</b>}</Link>; };
  return <div className="person room"><Top company={data.company}/>
    <div className="room-body">
      <aside className="room-side"><p><strong>{data.person.name}</strong><small>{data.vacancy.title}</small></p><nav aria-label={t('room.menu')}>{places.map((one) => link(one, false))}</nav></aside>
      <main id="main" className={cx('room-main', !here && 'home')}>
        {here === 'steps' ? <Steps {...part}/> : here === 'learning' ? <Learning {...part}/> : here === 'skills' ? <Skills id={id} page={data}/> : here === 'handbook' ? <Handbook id={id} page={data} send={send}/> : here === 'messages' ? <Messages {...part}/> : here === 'details' ? <Details {...part} leave={() => { act.clear(); setErase(false); setLeaving(over ? 'erase' : 'leave'); }}/>
          : here === 'offer' && data.offer ? <><h1>{t('room.offer')}</h1><OfferCard offer={data.offer} send={send}/></> : here === 'days' && data.plan ? <Days id={id} plan={data.plan} reload={page.reload} send={send}/>
          : here === 'interviews' ? <><h1>{t('room.meets')}</h1>{data.interviews.length ? [...data.interviews].sort((a, b) => Number(ahead(b)) - Number(ahead(a))).map((meet) => <Meeting key={meet.id} id={id} meet={meet} send={send}/>) : <p className="room-lead">{t('room.meets.none')}</p>}</> : <Overview {...part}/>}
      </main>
    </div>
    <Foot/>
    <nav className="room-tabs" aria-label={t('room.menu')}>{tabs.map((one) => link(one, true))}</nav>
    {leaving && <Confirm title={t(leaving === 'erase' ? 'me.erase' : 'me.leave')} act={act} yes={t(leaving === 'erase' ? 'me.erase' : 'me.leave.yes')} close={() => setLeaving(null)} text={leaving === 'erase' ? t('me.erase.text') : <>{t('me.leave.text')}<Tick checked={erase} set={setErase}>{t('me.leave.erase')}</Tick></>} run={async () => { const all = erase || leaving === 'erase'; await post(id, 'withdraw', { erase: all }); if (all) setGone(true); else await page.reload(); }}/>}
  </div>;
}
