import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, FileText, Settings2 } from 'lucide-react';
import { LOCALE_NAMES, SUPPORTED_LOCALES, type Locale } from '../../../../../packages/service-i18n/src/format.ts';
import { ApiError, Link, navigate, signInUrl, useI18n, useLocation, useSession } from '../../core/index.ts';
import { useTelegramLink } from '../pages/common.tsx';
import { launch } from '../telegram.ts';
import { insideTelegram, openOutside, retrySignIn, telegramEvent } from '../telegram-session.ts';
import { oneApi, type Grade, type Overview, type ReviewCard, type Topic } from './api.ts';
import { NoText, readFile } from './file.ts';
import { useOneT, type OneText } from './text.ts';
import './one.css';

// Schood Coach's app, opened from the bot's menu button: the learner's topics and the path
// through each, today's cards, a text to learn from, settings. The lessons are in the chat;
// "Continue" leads back there. It has its own frame (areas.ts `bare`), light or dark as
// Telegram or the phone is.

const HOME = '/coach/any';

export function CoachOne() {
  const session = useSession(), t = useOneT();
  return <Frame>
    {session.status === 'signed_in' ? <Coach key={session.userId}/> : session.status === 'loading' ? <Waiting label={t('loading')}/> : <SignIn/>}
  </Frame>;
}

/** The phone's or Telegram's own light or dark; the window around the page takes the page's colour. */
function Frame({ children }: { children: ReactNode }) {
  const [system, setSystem] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches), dark = launch?.dark ?? system;
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)'), changed = () => setSystem(query.matches);
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement, meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'), before = meta?.content, color = dark ? '#0b1120' : '#f8f5ef';
    root.classList.add('one-page');
    root.dataset.one = dark ? 'dark' : 'light';
    if (meta) meta.content = color;
    if (insideTelegram()) for (const event of ['web_app_set_header_color', 'web_app_set_background_color', 'web_app_set_bottom_bar_color']) telegramEvent(event, { color });
    return () => { root.classList.remove('one-page'); delete root.dataset.one; if (meta && before) meta.content = before; };
  }, [dark]);
  return <main id="main" tabIndex={-1} className="one">{children}</main>;
}

const Waiting = ({ label }: { label: string }) => <div className="one-wait" role="status"><span className="one-sr">{label}</span><i/><i/><i/></div>;

function SignIn() {
  const t = useOneT(), link = useTelegramLink();
  if (!insideTelegram()) return <Message title={t('signin_title')}><a className="one-go" href={signInUrl()}>{t('signin_button')}</a></Message>;
  if (link.state === 'failed') {
    // Telegram alone never opens a Schood staff account; their browser does, and usually they are signed in there.
    if (link.code === 'session_not_allowed') return <Message title={t('staff_title')} lead={t('staff_lead')}><button type="button" className="one-go" onClick={() => openOutside(signInUrl('login', `${location.origin}${HOME}`))}>{t('staff_button')}</button></Message>;
    if (link.code === 'telegram_invalid') return <Message title={t('signin_failed')}/>;
    return <Message title={t('failed')}><button type="button" className="one-go" onClick={retrySignIn}>{t('retry')}</button></Message>;
  }
  if (link.state !== 'unlinked') return <Waiting label={t('loading')}/>;
  return <Message title={t('link_title')} lead={t('link_lead')}>{link.linkUrl && <button type="button" className="one-go" onClick={() => openOutside(link.linkUrl!)}>{t('link_button')}</button>}</Message>;
}

const Message = ({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) =>
  <div className="one-message"><h1>{title}</h1>{lead && <p>{lead}</p>}{children}</div>;

/** Back to the chat, at a topic (`u_<id>`) or at the text just added (`m`). */
function toChat(bot: string, start?: string) {
  if (!start && insideTelegram()) { telegramEvent('web_app_close'); return; }
  openOutside(start ? `${bot}?start=${start}` : bot);
  if (insideTelegram()) telegramEvent('web_app_close');
}

function Coach() {
  const t = useOneT(), { locale, setLocale } = useI18n(), { path } = useLocation();
  const [data, setData] = useState<Overview | null>(null), [failed, setFailed] = useState(false), followed = useRef(false);
  const load = useCallback(async () => {
    setFailed(false);
    try { setData(await oneApi.overview()); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Inside Telegram the app speaks the language of the chat.
  useEffect(() => {
    if (!data || followed.current) return;
    followed.current = true;
    if (insideTelegram() && data.locale !== locale) setLocale(data.locale);
  }, [data, locale, setLocale]);

  if (failed && !data) return <Message title={t('failed')}><button type="button" className="one-go" onClick={() => void load()}>{t('retry')}</button></Message>;
  if (!data) return <Waiting label={t('loading')}/>;
  const [view, id] = path.slice(HOME.length + 1).split('/');
  if (view === 'topic') return <TopicPage data={data} topic={data.subjects.find((topic) => topic.id === id)} reload={load}/>;
  if (view === 'cards') return <CardsPage done={load}/>;
  if (view === 'add') return <AddPage data={data} forTopic={id ?? null} reload={load}/>;
  if (view === 'settings') return <SettingsPage data={data} reload={load}/>;
  return <HomePage data={data}/>;
}

const Bar = ({ title, children }: { title: string; children?: ReactNode }) => {
  const t = useOneT();
  return <header className="one-bar"><Link to={HOME} className="one-icon" aria-label={t('back')}><ArrowLeft size={20} aria-hidden="true"/></Link><span>{title}</span>{children}</header>;
};

const stepOf = (t: ReturnType<typeof useOneT>, topic: Topic) =>
  !topic.steps.length ? t('no_steps') : topic.finished ? t('all_done', { total: topic.steps.length }) : t('step_of', { n: topic.step + 1, total: topic.steps.length });
const Path = ({ topic }: { topic: Topic }) =>
  <span className="one-path" aria-hidden="true">{topic.steps.map((step, index) => <i key={index} data-at={step.done || index < topic.step ? 'done' : index === topic.step ? 'now' : 'next'}/>)}</span>;

// --- home ---------------------------------------------------------------------------------------------------

function HomePage({ data }: { data: Overview }) {
  const t = useOneT();
  const now = data.subjects.find((topic) => topic.id === data.active) ?? data.subjects[0], rest = data.subjects.filter((topic) => topic !== now);
  const notice: OneText | null = data.access === 'open' ? null : data.access;
  return <>
    <header className="one-top"><b>Schood Coach</b><Link to={`${HOME}/settings`} className="one-icon" aria-label={t('settings')}><Settings2 size={20} aria-hidden="true"/></Link></header>
    {notice && <p className="one-notice">{t(notice)}</p>}
    {!now ? <Message title={t('empty_title')} lead={t('empty_lead')}>{data.bot && <button type="button" className="one-go" onClick={() => toChat(data.bot!)}>{t('open_chat')}</button>}</Message>
      : <section className="one-now">
        <Link to={`${HOME}/topic/${now.id}`}>
          <small>{stepOf(t, now)}</small>
          <h1>{now.title}</h1>
          {now.steps[now.step] && <p>{now.steps[now.step].title}</p>}
          <Path topic={now}/>
        </Link>
        {data.bot && <button type="button" className="one-go" onClick={() => toChat(data.bot!, now.id === data.active ? undefined : `u_${now.id}`)}>{t('continue_chat')}<ArrowRight size={18} aria-hidden="true"/></button>}
      </section>}
    {data.subjects.length > 0 && <section className="one-today">
      <p>{data.cards.due ? t('cards_due', { count: data.cards.due }) : t(data.cards.total ? 'cards_none_due' : 'cards_none')}</p>
      {data.cards.due > 0 && <Link to={`${HOME}/cards`} className="one-second">{t('review')}</Link>}
    </section>}
    {rest.length > 0 && <section><h2>{t('other_topics')}</h2>
      <ul className="one-list">{rest.map((topic) => <li key={topic.id}><Link to={`${HOME}/topic/${topic.id}`}><b>{topic.title}</b><small>{stepOf(t, topic)}</small><Path topic={topic}/></Link></li>)}</ul>
    </section>}
    {data.access === 'open' && <Link to={`${HOME}/add`} className="one-row"><FileText size={20} aria-hidden="true"/><span>{t('add_text')}</span><ArrowRight size={18} aria-hidden="true"/></Link>}
    {data.allowance && <p className="one-foot">{t('allowance', { used: Math.min(data.allowance.used, data.allowance.per_day), total: data.allowance.per_day })}</p>}
  </>;
}

// --- one topic ----------------------------------------------------------------------------------------------

function TopicPage({ data, topic, reload }: { data: Overview; topic: Topic | undefined; reload(): Promise<void> }) {
  const t = useOneT(), { date } = useI18n();
  const [asking, setAsking] = useState(false), [failed, setFailed] = useState(false);
  if (!topic) return <><Bar title=""/><Message title={t('gone')}/></>;
  const remove = async () => {
    try { await oneApi.removeTopic(topic.id); await reload(); navigate(HOME, { replace: true }); } catch { setFailed(true); }
  };
  // Lines learned before the plan was changed can point past it; they stay with the last step.
  const pointsOf = (index: number) => topic.points.filter((point) => Math.min(point.step, topic.steps.length - 1) === index);
  return <>
    <Bar title={stepOf(t, topic)}/>
    <div className="one-title"><h1>{topic.title}</h1>{topic.why && <p>{topic.why}</p>}</div>
    {topic.steps.length > 0 && <section><h2>{t('path')}</h2>
      <ol className="one-steps">{topic.steps.map((step, index) => {
        const at = step.done || index < topic.step ? 'done' : index === topic.step ? 'now' : 'next', points = pointsOf(index);
        return <li key={index} data-at={at} aria-current={at === 'now' ? 'step' : undefined}>
          <span className="one-dot" aria-hidden="true">{at === 'done' ? <Check size={14} strokeWidth={3}/> : index + 1}</span>
          <div><b>{step.title}</b>
            {at === 'now' ? <small>{t('here')}</small> : step.done && <small>{t('done_on', { date: date(`${step.done}T12:00:00`, { day: 'numeric', month: 'long' }) })}</small>}
            {points.length > 0 && <ul>{points.map((point, n) => <li key={n}>{point.text}</li>)}</ul>}
          </div>
        </li>;
      })}</ol>
    </section>}
    <section><h2>{t('shown')}</h2>
      <p className="one-text">{topic.checks.asked ? t('shown_answers', topic.checks) : t('shown_none')}</p>
      {topic.cards.total > 0 && <p className="one-text">{t('shown_cards', topic.cards)}</p>}
    </section>
    {topic.notes.length > 0 && <section><h2>{t('remembers')}</h2><ul className="one-notes">{topic.notes.map((note, index) => <li key={index}>{note}</li>)}</ul></section>}
    {(topic.material || data.access === 'open') && <section><h2>{t('source')}</h2>
      {topic.material && <p className="one-text">{topic.material.url ? <a href={topic.material.url} target="_blank" rel="noopener noreferrer">{topic.material.title}</a> : topic.material.title}</p>}
      {data.access === 'open' && <Link to={`${HOME}/add/${topic.id}`} className="one-line">{t(topic.material ? 'source_replace' : 'source_add')}</Link>}
    </section>}
    <section className="one-end">{asking ? <Ask text={t('remove_ask')} yes={() => remove()} no={() => setAsking(false)}/> : <button type="button" className="one-line one-danger" onClick={() => setAsking(true)}>{t('remove')}</button>}
      {failed && <p role="alert" className="one-error">{t('not_saved')}</p>}</section>
    {data.bot && !asking && <div className="one-dock"><button type="button" className="one-go" onClick={() => toChat(data.bot!, topic.id === data.active ? undefined : `u_${topic.id}`)}>{t('continue_chat')}<ArrowRight size={18} aria-hidden="true"/></button></div>}
  </>;
}

function Ask({ text, yes, no }: { text: string; yes(): Promise<void>; no(): void }) {
  const t = useOneT(), [busy, setBusy] = useState(false);
  return <div className="one-ask" role="group" aria-label={text}><p>{text}</p>
    <button type="button" className="one-second one-danger" disabled={busy} onClick={() => { setBusy(true); void yes().finally(() => setBusy(false)); }}>{t('yes_delete')}</button>
    <button type="button" className="one-second" disabled={busy} onClick={no}>{t('keep')}</button>
  </div>;
}

// --- today's cards ------------------------------------------------------------------------------------------

const GRADES: [Grade, OneText][] = [[1, 'again'], [2, 'hard'], [3, 'good'], [4, 'easy']];

const when = (t: ReturnType<typeof useOneT>, days: number) => (days < 0.5 ? t('soon') : Math.round(days) <= 1 ? t('tomorrow') : t('in_days', { count: Math.round(days) }));

function CardsPage({ done }: { done(): Promise<void> }) {
  const t = useOneT();
  const [sitting, setSitting] = useState<{ cards: ReviewCard[]; left: number } | null>(null), [open, setOpen] = useState(false), [error, setError] = useState<'load' | 'save' | null>(null), [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError(null);
    try { const next = await oneApi.cards(); setSitting({ cards: next.cards, left: next.left }); if (!next.cards.length) await done(); } catch { setError('load'); }
  }, [done]);
  useEffect(() => { void load(); }, [load]);
  const card = sitting?.cards[0];
  /** Saves first: a card leaves the screen only when its answer is kept. */
  const next = async (save: (card: ReviewCard) => Promise<unknown>) => {
    if (!card || !sitting || busy) return;
    setBusy(true);
    setError(null);
    try {
      await save(card);
      if (insideTelegram()) telegramEvent('web_app_trigger_haptic_feedback', { type: 'impact', impact_style: 'light' });
      setOpen(false);
      const cards = sitting.cards.slice(1);
      if (cards.length) setSitting({ cards, left: Math.max(cards.length, sitting.left - 1) }); else await load();
    } catch { setError('save'); }
    setBusy(false);
  };
  if (error === 'load') return <><Bar title=""/><Message title={t('failed')}><button type="button" className="one-go" onClick={() => void load()}>{t('retry')}</button></Message></>;
  if (!sitting) return <><Bar title=""/><Waiting label={t('loading')}/></>;
  if (!card) return <><Bar title=""/><Message title={t('cards_finished')} lead={t('cards_finished_lead')}><Link to={HOME} className="one-go">{t('to_topics')}</Link></Message></>;
  return <div className="one-review">
    <Bar title={t('left', { count: sitting.left })}/>
    <article key={card.id} className="one-card" data-open={open || undefined}>
      {card.subject && <small>{card.subject}</small>}
      <p className="one-front">{card.front}</p>
      {open && <p className="one-back" role="status">{card.back}</p>}
    </article>
    {error === 'save' && <p role="alert" className="one-error">{t('not_saved')}</p>}
    {open ? <div className="one-grades"><p id="one-how">{t('how_well')}</p>
      <div role="group" aria-labelledby="one-how">{GRADES.map(([grade, key]) => <button key={grade} type="button" disabled={busy} data-grade={grade} onClick={() => void next((entry) => oneApi.grade(entry, grade))}><b>{t(key)}</b><small>{when(t, card.days[grade])}</small></button>)}</div>
      <button type="button" className="one-line one-danger" disabled={busy} onClick={() => void next((entry) => oneApi.removeCard(entry))}>{t('card_wrong')}</button>
    </div> : <button type="button" className="one-go" onClick={() => setOpen(true)}>{t('show')}</button>}
  </div>;
}

// --- a text to learn from -----------------------------------------------------------------------------------

function AddPage({ data, forTopic, reload }: { data: Overview; forTopic: string | null; reload(): Promise<void> }) {
  const t = useOneT(), ids = useId(), max = data.max_chars, full = data.subjects.length >= data.max_subjects;
  const [text, setText] = useState(''), [title, setTitle] = useState(''), [topic, setTopic] = useState<string | null>(forTopic ?? (full ? data.subjects[0]?.id ?? null : null));
  const [state, setState] = useState<'idle' | 'reading' | 'saving' | 'saved'>('idle'), [note, setNote] = useState<OneText | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setState('reading');
    setNote(null);
    try {
      const read = await readFile(file, max);
      setText(read.text);
      setTitle(file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 120));
      setNote(read.cut ? 'cut' : null);
    } catch (cause) { setNote(cause instanceof NoText ? 'no_text' : 'bad_file'); }
    setState('idle');
  };
  const save = async () => {
    setState('saving');
    setNote(null);
    try {
      await oneApi.addText({ subject: topic, title: title.trim() || text.trim().split('\n')[0].slice(0, 60), text: text.trim().slice(0, max) });
      await reload();
      setState('saved');
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : '';
      setNote(code === 'consent_required' ? 'consent' : code === 'coach_full' ? 'topics_full' : code === 'coach_private' ? 'private' : code === 'coach_no_plan' ? 'no_plan' : code === 'coach_day_done' ? 'day_done' : 'not_saved');
      setState('idle');
    }
  };
  if (state === 'saved') return <><Bar title=""/><Message title={t('text_saved')} lead={t('text_saved_lead')}>{data.bot && <button type="button" className="one-go" onClick={() => toChat(data.bot!, 'm')}>{t('open_chat')}</button>}</Message></>;
  return <>
    <Bar title=""/>
    <div className="one-title"><h1>{t('add_title')}</h1><p>{t('add_lead')}</p></div>
    <label className="one-file"><FileText size={22} aria-hidden="true"/><span><b>{t(state === 'reading' ? 'reading' : 'choose_pdf')}</b><small>{t('file_private')}</small></span>
      <input type="file" accept=".pdf,.txt,.md,application/pdf,text/plain" disabled={state !== 'idle'} onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ''; }}/></label>
    <div className="one-field"><label htmlFor={`${ids}t`}>{t('or_paste')}</label><textarea id={`${ids}t`} rows={7} maxLength={max} value={text} onChange={(event) => setText(event.target.value)}/>
      {text && <small>{t('chars', { count: text.length, max })}</small>}</div>
    {text && <div className="one-field"><label htmlFor={`${ids}n`}>{t('text_title')}</label><input id={`${ids}n`} value={title} maxLength={120} placeholder={text.trim().split('\n')[0].slice(0, 60)} onChange={(event) => setTitle(event.target.value)}/></div>}
    {data.subjects.length > 0 && <fieldset className="one-choice"><legend>{t('text_for')}</legend>
      {!full && <label><input type="radio" name={ids} checked={topic === null} onChange={() => setTopic(null)}/><span>{t('new_topic')}</span></label>}
      {data.subjects.map((entry) => <label key={entry.id}><input type="radio" name={ids} checked={topic === entry.id} onChange={() => setTopic(entry.id)}/><span>{entry.title}</span></label>)}
    </fieldset>}
    {note && <div role="alert" className="one-notice"><p>{t(note, { max: note === 'topics_full' ? data.max_subjects : max })}</p>
      {note === 'consent' && <button type="button" className="one-line" onClick={() => openOutside(`${location.origin}/consent?next=${HOME}`)}>{t('consent_open')}</button>}</div>}
    <button type="button" className="one-go" disabled={state !== 'idle' || text.trim().length < 20} onClick={() => void save()}>{t(state === 'saving' ? 'saving' : 'save_text')}</button>
  </>;
}

// --- settings -----------------------------------------------------------------------------------------------

/** Every half hour of the day outside the quiet hours; Telegram's reminder menu offers a few of them. */
const TIMES = Array.from({ length: 28 }, (_, index) => `${String(8 + Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`);
const here = (fallback: string) => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback; } catch { return fallback; } };

function SettingsPage({ data, reload }: { data: Overview; reload(): Promise<void> }) {
  const t = useOneT(), { locale, setLocale } = useI18n(), ids = useId(), zone = here(data.time_zone), [reminder, setReminder] = useState(data.reminder ?? '');
  const [status, setStatus] = useState<OneText | null>(null), [asking, setAsking] = useState(false);
  const keep = async (work: () => Promise<unknown>, done: OneText) => {
    setStatus(null);
    try { await work(); setStatus(done); await reload(); } catch { setStatus('not_saved'); }
  };
  return <>
    <Bar title={t('settings')}>{status && <span role="status" className={status === 'not_saved' ? 'one-error' : 'one-status'}>{t(status)}</span>}</Bar>
    <fieldset className="one-choice one-inline"><legend>{t('language')}</legend>
      {(['uz', 'ru', 'en'] satisfies Locale[]).filter((code) => SUPPORTED_LOCALES.includes(code)).map((code) => <label key={code} lang={code}><input type="radio" name="one-language" checked={locale === code} onChange={() => { setLocale(code); void keep(() => oneApi.settings({ locale: code }), 'saved'); }}/><span>{LOCALE_NAMES[code]}</span></label>)}
    </fieldset>
    <div className="one-field"><label htmlFor={ids}>{t('reminder')}</label>
      <select id={ids} value={reminder} onChange={(event) => { const time = event.target.value; setReminder(time); void keep(() => oneApi.settings({ reminder: time || null, time_zone: zone }), 'saved'); }}>
        <option value="">{t('reminder_off')}</option>
        {[...new Set([...TIMES, ...(data.reminder ? [data.reminder] : [])])].sort().map((time) => <option key={time} value={time}>{time}</option>)}
      </select><small>{t('reminder_hint', { zone: zone.split('/').pop()!.replaceAll('_', ' ') })}</small></div>
    <section><h2>{t('data')}</h2><p className="one-text">{t('data_lead')}</p>
      {asking ? <Ask text={t('erase_ask')} yes={async () => { await keep(oneApi.removeAll, 'erased'); setReminder(''); setAsking(false); }} no={() => setAsking(false)}/> : <button type="button" className="one-line one-danger" onClick={() => { setAsking(true); setStatus(null); }}>{t('erase')}</button>}
    </section>
    <p className="one-foot">{t('mistakes')}</p>
  </>;
}
