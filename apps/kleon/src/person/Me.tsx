// The parts of the applicant's room: what is next, interviews, the offer, the first days and
// questions to the company. Room.tsx puts them together.
import '../site/site.css';
import '../content.css';
import './person.css';
import React, { useState, type ReactNode } from 'react';
import { api } from '../api.ts';
import { Quiz } from '../content.tsx';
import { useSpeak, type Key } from '../i18n/index.ts';
import { mediaOf, Film, FileView } from '../media.tsx';
import type { Offer, PersonPage, PlanItem, Request, Terms } from '../types.ts';
import { Actions, type Acting, Button, Choose, cx, Dialog, Form, Go, Input, Prose, Rich, Tag, Tick, Trouble, useAct, useLoad, Wait } from '../ui.tsx';

type Meet = PersonPage['interviews'][number];
export type Post = (path: string, body: unknown) => Promise<void>;
export const post = (id: string, path: string, body: unknown) => api(`public/kleon/me/${encodeURIComponent(id)}/${path}`, { method: 'POST', auth: false, body });

/** Where a step opens: a course has a page of its own. */
export const stepLink = (id: string, step: PersonPage['steps'][number]) => step.course ? `/c/${id}/course/${step.course}` : `/c/${id}/${step.id}`;

/** The headline: whose turn it is, in one line and one sentence. */
export function Now({ page, id }: { page: PersonPage; id: string }) {
  const { t, moment, day } = useSpeak(), company = page.company?.name ?? '', step = page.steps.find((row) => row.recheck) ?? page.steps.find((row) => row.state === 'open');
  const meeting = page.interviews.find((row) => row.status === 'scheduled' && Date.parse(row.ends_at) > Date.now()), { stage, offer } = page;
  let title: Key = 'me.now.review', text: ReactNode = t('me.now.review.text', { company }), action: ReactNode = null;
  if (page.steps.some((row) => row.recheck) || (stage === 'applied' || stage === 'assessment') && step) {
    title = 'me.now.step'; text = step!.minutes ? t('me.now.step.text', { minutes: step!.minutes }) : t('me.now.step.any');
    action = <Go to={stepLink(id, step!)} tone="main" arrow>{t(step!.page === null ? 'me.step.open' : 'room.go_on')}</Go>;
  } else if (stage === 'interview') { if (meeting) { title = 'me.now.interview'; text = t('me.now.interview.text', { when: moment(meeting.starts_at) }); } else if (page.interviews.some((row) => row.status === 'done' || row.status === 'scheduled')) text = t('me.now.interview.over'); }
  else if (stage === 'decision') { title = 'me.now.decision'; text = t('me.now.decision.text'); }
  else if (stage === 'offer') {
    const sent = offer?.status === 'sent', late = offer?.status === 'expired';
    title = sent ? 'me.now.offer' : late ? 'me.now.offer.late' : 'me.now.offer.wait'; text = sent ? t('me.now.offer.text', { when: offer!.expires_at ? moment(offer!.expires_at) : '' }) : late ? t('me.now.offer.late.text') : t('me.now.offer.wait.text', { company });
    if (sent) action = <Go to={`/c/${id}/my/offer`} tone="main" arrow>{t('me.offer')}</Go>;
  } else if (stage === 'contract') { title = 'me.now.contract'; text = <>{t('me.now.contract.text')}{offer?.briefing_on && <> {t('contract.briefing')}: {day(offer.briefing_on)}.</>}</>; }
  else if (page.left_on) { title = 'staff.left'; text = t('staff.left.text'); }
  else if (page.added) { title = 'staff.now'; text = t('staff.now.text'); }
  else if (stage === 'hired') { title = 'me.now.hired'; text = t(page.plan ? 'me.now.hired.text' : 'me.now.hired.wait'); }
  else if (stage === 'rejected') { title = 'me.now.rejected'; text = t('me.now.rejected.text', { company }); }
  else if (stage === 'withdrawn') { title = 'me.now.withdrawn'; text = t('me.now.withdrawn.text'); }
  return <section className={cx('now', stage)} aria-labelledby="now"><div><p className="now-hello">{t('me.hello', { name: page.person.name })}</p><h1 id="now">{t(title, { company })}</h1><p>{text}</p>{action}</div></section>;
}

function Slots({ id, meet, close, act, send }: { id: string; meet: Meet; close: () => void; act: Acting; send: Post }) {
  const { t, day, time, code } = useSpeak(), slots = useLoad<{ slots: string[] }>(`public/kleon/me/${encodeURIComponent(id)}/interviews/${meet.id}/slots`, { auth: false }), [picked, setPicked] = useState(''), [ask, setAsk] = useState(false), [note, setNote] = useState('');
  const days = [...new Set(slots.data?.slots.map((slot) => day(slot)))], none = slots.data && !slots.data.slots.length;
  return <Dialog title={t('me.meet.move')} close={close}><Wait of={slots}>
    {none || ask ? <Form act={act} onSubmit={async () => { await send(`interviews/${meet.id}`, { action: 'ask', note }); close(); }}>{none && <p>{t('me.meet.noslots')}</p>}<Input name="note" long={3} label={t('me.meet.ask.text')} required value={note} set={setNote}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.send')}</Button></Actions></Form>
      : <><p className="hush">{t('me.zone')}</p><div className="slots">{days.map((date) => <div key={date}><h2>{date}, {code('weekday', String(new Date(Date.parse(slots.data!.slots.find((slot) => day(slot) === date)!) + 5 * 3_600_000).getUTCDay() || 7))}</h2><div>{slots.data!.slots.filter((slot) => day(slot) === date).map((slot) => <button key={slot} type="button" aria-pressed={slot === picked} onClick={() => setPicked(slot)}>{time(slot)}</button>)}</div></div>)}</div>
        <Trouble act={act}/><Actions><Button tone="main" disabled={!picked || act.busy} onClick={() => void act.run(() => send(`interviews/${meet.id}`, { action: 'move', starts_at: picked })).then((ok) => { if (ok) close(); else void slots.reload(); })}>{picked ? `${day(picked)}, ${time(picked)}` : t('me.meet.move')}</Button><Button tone="quiet" onClick={() => setAsk(true)}>{t('me.meet.ask')}</Button></Actions></>}
  </Wait></Dialog>;
}

const stamp = (value: string) => new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '');
export function Meeting({ id, meet, send }: { id: string; meet: Meet; send: Post }) {
  const { t, code, moment } = useSpeak(), act = useAct(), [open, setOpen] = useState(false), ahead = meet.status === 'scheduled' && Date.parse(meet.ends_at) > Date.now(), link = meet.place?.startsWith('https://') ? meet.place : null;
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: meet.title, dates: `${stamp(meet.starts_at)}/${stamp(meet.ends_at)}`, location: meet.place ?? '' })}`;
  const file = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/company/public/kleon/me/${encodeURIComponent(id)}/interviews/${meet.id}/calendar`;
  return <section className="card"><h2>{meet.title}</h2><p className="big">{moment(meet.starts_at)}</p><p>{code('mode', meet.mode)}{meet.place && !link && `: ${meet.place}`} {!ahead && <Tag>{code('meeting', meet.status)}</Tag>}</p>
    {ahead && <>{meet.asked && <p className="note">{t('me.meet.asked')}</p>}<Trouble act={act}/>
      <Actions>{meet.confirmed ? <Tag tone="good">{t('me.meet.confirmed')}</Tag> : <Button tone="main" disabled={act.busy} onClick={() => void act.run(() => send(`interviews/${meet.id}`, { action: 'confirm' }))}>{t('me.meet.confirm')}</Button>}{link && <a className="btn" href={link} target="_blank" rel="noreferrer">{t('me.meet.join')} ↗</a>}{meet.can_move && <Button onClick={() => { act.clear(); setOpen(true); }}>{t('me.meet.move')}</Button>}</Actions>
      <p className="links"><a href={google} target="_blank" rel="noreferrer">{t('me.meet.google')}</a><a href={file}>{t('me.meet.file')}</a></p></>}
    {open && <Slots id={id} meet={meet} close={() => setOpen(false)} act={act} send={send}/>}
  </section>;
}

export function OfferFacts({ offer }: { offer: Pick<Offer, 'salary' | 'currency' | 'pay_period' | 'start_date'> & { terms: Terms } }) {
  const { t, money, code, day } = useSpeak(), { terms } = offer;
  const rows: [Key, string | undefined][] = [['me.offer.pay', `${money(offer.salary, offer.currency)} ${code('period', offer.pay_period)}`], ['me.offer.start', day(offer.start_date)], ['me.offer.schedule', terms.schedule], ['me.offer.place', terms.place], ['me.offer.bonus', terms.bonus], ['me.offer.benefits', terms.benefits], ['me.offer.probation', terms.probation_months ? t('me.offer.months', { count: terms.probation_months }) : undefined]];
  return <dl className="facts">{rows.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>;
}
export function OfferCard({ offer, send }: { offer: Offer; send: Post }) {
  const { t, code } = useSpeak(), act = useAct(), [ask, setAsk] = useState<'yes' | 'no' | null>(null), [note, setNote] = useState('');
  return <section className="card loud" id="offer"><h2>{t('me.offer')}: {offer.position}</h2><OfferFacts offer={offer}/><Prose text={offer.body}/>
    {offer.status === 'sent' ? <Actions><Button tone="main" arrow onClick={() => setAsk('yes')}>{t('me.offer.yes')}</Button><Button onClick={() => setAsk('no')}>{t('me.offer.no')}</Button></Actions> : <Tag tone={offer.status === 'accepted' ? 'good' : undefined}>{code('offer', offer.status)}</Tag>}
    {ask === 'yes' && <Dialog title={t('me.offer.sure')} close={() => setAsk(null)}><p>{t('me.offer.sure.text')}</p><Trouble act={act}/><Actions><Button autoFocus onClick={() => setAsk(null)}>{t('ui.cancel')}</Button><Button tone="main" disabled={act.busy} onClick={() => void act.run(() => send(`offer/${offer.id}`, { answer: 'accept' })).then((ok) => { if (ok) setAsk(null); })}>{t('me.offer.yes')}</Button></Actions></Dialog>}
    {ask === 'no' && <Dialog title={t('me.offer.refuse')} close={() => setAsk(null)}><Form act={act} onSubmit={async () => { await send(`offer/${offer.id}`, { answer: 'decline', note: note || null }); setAsk(null); }}><Input name="note" long={3} label={t('me.offer.why')} hint={t('ui.optional')} value={note} set={setNote}/><Actions><Button onClick={() => setAsk(null)}>{t('ui.cancel')}</Button><Button type="submit" tone="danger" disabled={act.busy}>{t('me.offer.no')}</Button></Actions></Form></Dialog>}
  </section>;
}

function Item({ id, item, reload }: { id: string; item: PlanItem; reload: () => Promise<void> }) {
  const { t, code, say, locale } = useSpeak(), act = useAct(), [agree, setAgree] = useState(false), [result, setResult] = useState<{ passed: boolean; percent: number; wrong: { id: string; explain: PlanItem['title'] | null }[] } | null>(null), { details } = item;
  const doIt = (body: object) => act.run(async () => { const answer = await api<{ done: boolean; result?: typeof result }>(`public/kleon/me/${encodeURIComponent(id)}/plan/${item.id}`, { method: 'POST', auth: false, body }); setResult(answer.result ?? null); if (answer.done) await reload(); });
  return <li><details className="fold" open={false}><summary><span className={cx('dot', item.done_at && 'done')} aria-hidden="true">{item.done_at ? '✓' : ''}</span><span>{say(item.title)}<small>{[code('item', item.kind), item.start_time?.slice(0, 5), item.minutes ? t('ui.minutes', { count: item.minutes }) : '', item.required ? '' : t('days.optional')].filter(Boolean).join(' · ')}</small></span>{item.done_at && <span className="visually-hidden">{t('me.step.done')}</span>}</summary>
    <div className="item">{details.text && <Rich text={say(details.text)}/>}{details.url && (mediaOf(details.url).kind === 'frame' && /docs\.google|\.pdf/i.test(details.url) ? <FileView url={details.url} title={say(item.title)}/> : <Film url={details.url} title={say(item.title)}/>)}
      {item.signed_name ? <p className="hush">{t('days.signed', { name: item.signed_name })}</p> : item.signoff && !item.done_at ? <p className="hush">{t('days.boss')}</p> : null}
      {result && <div className={cx('note', result.passed && 'good')} role="status"><p>{t(result.passed ? 'days.quiz.yes' : 'days.quiz.no', { percent: Math.round(result.percent) })}</p>{!result.passed && <ul className="dots">{result.wrong.map((row) => { const question = details.questions?.find((entry) => entry.id === row.id); return <li key={row.id}>{say(question?.item.stem)}{row.explain && <><br/><strong>{say(row.explain)}</strong></>}</li>; })}</ul>}</div>}
      <Trouble act={act}/>
      {!item.done_at && !item.signoff && (item.kind === 'quiz' && details.questions ? <Quiz questions={details.questions} label={t('days.check')} act={{ busy: act.busy, send: (responses) => void doIt({ responses }) }}/>
        : item.kind === 'document' ? <><Tick checked={agree} set={setAgree}>{t('days.agree')}</Tick><Button tone="main" disabled={!agree || act.busy} onClick={() => void doIt({ agree: true, locale })}>{t('ui.save')}</Button></>
        : !details.blocks && !details.course && <Button tone="main" disabled={act.busy} onClick={() => void doIt({})}>{t('days.mark')}</Button>)}
      {details.course && <Go to={`/c/${id}/course/${details.course}`} tone={item.done_at ? 'plain' : 'main'} arrow={!item.done_at}>{t(item.done_at ? 'room.again' : 'me.step.open')}</Go>}
      {details.blocks && <Go to={`/c/${id}/days/${item.id}`} tone={item.done_at ? 'plain' : 'main'} arrow={!item.done_at}>{t(item.done_at ? 'room.again' : item.evidence.learnt ? 'room.go_on' : 'me.step.open')}</Go>}
    </div></details></li>;
}
export function Days({ id, plan, reload, send }: { id: string; plan: NonNullable<PersonPage['plan']>; reload: () => Promise<void>; send: Post }) {
  const { t, day } = useSpeak(), days = [...new Set(plan.items.map((item) => item.day))], act = useAct(), [replies, setReplies] = useState<Record<string, string>>({});
  return <section className="days-list" id="days"><h1>{t('days.title')}</h1><p>{plan.status === 'ready' ? <strong>{t('days.ready')}</strong> : t('days.done', { done: plan.items.filter((item) => item.done_at).length, total: plan.items.length })}</p>
    {days.map((number) => { const items = plan.items.filter((item) => item.day === number); return <section key={number}><h3>{t('days.day', { day: number })}<small>{day(items[0].due_on)}</small></h3><ul>{items.map((item) => <Item key={item.id} id={id} item={item} reload={reload}/>)}</ul></section>; })}
    {plan.observations.length > 0 && <section><h3>{t('days.watch')}</h3>{plan.observations.map((row) => <article key={row.id} className="card"><p className="hush">{row.observer_name}, {day(row.created_at)}</p><ul className="checks">{row.checks.map((check, index) => <li key={index}><span>{check.text}</span><strong>{check.type === 'scale' ? `${check.value}/5` : check.value ? '✓' : '✗'}</strong></li>)}</ul>{row.went_well && <p>{row.went_well}</p>}{row.next_step && <p><strong>{t('days.next')}:</strong> {row.next_step}</p>}
      {row.reply ? <p className="note">{row.reply}</p> : <Form act={act} onSubmit={() => send(`observations/${row.id}`, { reply: replies[row.id] })}><Input name="reply" long={2} label={t('days.reply')} value={replies[row.id] ?? ''} set={(value) => setReplies({ ...replies, [row.id]: value })}/><Actions><Button type="submit" small disabled={act.busy || !replies[row.id]?.trim()}>{t('ui.send')}</Button></Actions></Form>}</article>)}</section>}
  </section>;
}

/** What is asked and answered stands with the messages; this is how to ask. */
export function Ask({ page, send }: { page: PersonPage; send: Post }) {
  const { t, code } = useSpeak(), act = useAct(), over = page.stage === 'rejected', [open, setOpen] = useState(false), [kind, setKind] = useState<Request['kind']>(over ? 'reasons' : 'question'), [body, setBody] = useState('');
  const kinds = (over ? ['reasons', 'objection', 'correction', 'question'] : ['question', 'correction']) as Request['kind'][];
  return <section className="card"><h2>{t('me.ask')}</h2>{over && <p>{t('me.ask.reasons')}</p>}
    {open ? <Form act={act} onSubmit={async () => { await send('requests', { kind, body: body || null }); setOpen(false); setBody(''); }}><Choose wide name="kind" label={t('me.ask.kind')} value={kind} set={setKind} options={kinds.map((id) => [id, code('request', id)] as const)}/><Input name="body" long={4} label={t('me.ask.text')} required={kind !== 'reasons'} value={body} set={setBody}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.send')}</Button><Button onClick={() => setOpen(false)}>{t('ui.cancel')}</Button></Actions></Form> : <Button onClick={() => setOpen(true)}>{t('me.ask')}</Button>}
  </section>;
}
