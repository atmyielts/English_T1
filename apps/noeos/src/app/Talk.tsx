import { useEffect, useMemo, useRef, useState } from 'react';
import type { Fix, Role, Turn } from '../../../../packages/noeos-ai/src/jobs';
import { known } from '../learn';
import { change, id, type Page, type Space } from '../store';
import { Grow, Icon, Over } from '../parts';
import { t } from '../say';
import { guess, LANGS, langName } from '../tools/speak-lang';
import { useReader } from '../tools/speak-voice';
import { AiState, FromAi, Left, slipped, useAsk } from './ai';
import { insert, keepIdea } from './blocks';

const people: [Role, () => string, () => string][] = [
  ['tutor', () => t('A tutor who only asks'), () => t('You find it yourself. The answer is never said for you.')],
  ['examiner', () => t('An examiner'), () => t('Six questions, from easy to hard. You hear how it went at the end.')],
  ['pupil', () => t('Someone you teach'), () => t('They don’t understand it yet. Explain until they do.')],
  ['opponent', () => t('Someone who disagrees'), () => t('They attack your weakest point. Defend it.')],
  ['partner', () => t('A language partner'), () => t('A scene in the language you are learning, with your slips noted beside it.')],
];
const scenes = [() => t('Two people who have just met'), () => t('Ordering in a small café'), () => t('Finding the way in a city'), () => t('Renting a room'), () => t('At the doctor’s'), () => t('A job interview'), () => t('Talking about a film')];
const levels = [() => t('Beginner'), () => t('Can manage'), () => t('Confident')], level = ['A1, very simple words, present tense', 'A2 to B1, everyday words', 'B2, natural speech'];
type Said = Turn & { fixes?: Fix[] };

/** Talking it through. Four of the partners never explain; what they are for is to make the person say it. */
export function Talk({ s, page, idea, start, onClose }: { s: Space; page: Page; idea?: string; start?: Role; onClose: () => void }) {
  const tongue = useMemo(() => { const l = s.questions.find((q) => q.lang)?.lang?.slice(0, 2); return l ?? (/[а-яё]/i.test(s.title) ? undefined : s.sources[0] && guess(s.sources[0].text)); }, [s.id]), learns = !!s.questions.some((q) => q.lang) || s.way === 'language';
  const [role, setRole] = useState<Role>(start ?? (learns ? 'partner' : 'tutor')), [on, setOn] = useState<string[]>(() => (idea ? [idea] : s.ideas.filter((i) => i.page === page.id).slice(0, 6).map((i) => i.id))), [about, setAbout] = useState(() => (s.ideas.length ? '' : s.title)), [scene, setScene] = useState(0), [own, setOwn] = useState(''), [lang, setLang] = useState(tongue ?? 'en'), [lv, setLv] = useState(1);
  const [turns, setTurns] = useState<Said[]>([]), [begun, setBegun] = useState(false), [text, setText] = useState(''), [aloud, setAloud] = useState(false), [kept, setKept] = useState<string[]>([]), end = useRef<HTMLDivElement>(null);
  const partner = role === 'partner', ideas = s.ideas.filter((i) => on.includes(i.id)).map((i) => ({ name: i.name || i.text.slice(0, 60), text: i.text })), topic = partner ? own.trim() || scenes[scene]() : about.trim() || ideas.map((i) => i.name).join(', ') || s.title, voice = useReader(partner ? lang : guess(turns.at(-1)?.says ?? ''));
  const base = { role, about: topic, ideas: partner ? [] : ideas, ...(partner ? { speak: langName(lang), level: level[lv] } : {}) };
  const talk = useAsk('talk', (o) => { setTurns((l) => [...l.map((x, i) => (i === l.length - 1 && x.me && o.fixes.length ? { ...x, fixes: o.fixes } : x)), { me: false, says: o.says }]); if (aloud) voice.say(o.says); if (o.done) void report.run({ ...base, turns: [...turns, { me: false, says: o.says }] }); }), report = useAsk('report');
  const go = (l: Said[]) => { setTurns(l); void talk.run({ ...base, turns: l.map(({ me, says }) => ({ me, says })) }); }, send = () => { const x = text.trim(); if (!x || talk.busy) return; setText(''); go([...turns, { me: true, says: x }]); };
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [turns.length, talk.busy, report.got, report.busy]);
  const mine = turns.filter((x) => x.me), finish = () => { talk.clear(); void report.run({ ...base, turns: turns.map(({ me, says }) => ({ me, says })) }); };
  const correct = (f: Fix) => { const i = keepIdea(s.id, page.id, f.better, f.why || t('You said: {was}', { was: f.was })); change(s.id, (x) => ({ questions: [...x.questions, { id: id(), idea: i, kind: 'recall', ask: t('Say it right: {was}', { was: f.was }), answer: f.better }] })); setKept((k) => [...k, f.was]); };
  const weak = (says: string, name?: string) => { const i = name && s.ideas.find((x) => x.name === name); if (i) slipped(s.id, i.id, says); else keepIdea(s.id, page.id, says.split(/\s+/).slice(0, 7).join(' '), says); setKept((k) => [...k, says]); };

  return <Over className="session talk" label={t('Talk it through')} onClose={onClose}><header><strong>{begun ? people.find(([r]) => r === role)![1]() : t('Talk it through')}</strong><Left />{begun && !!mine.length && !report.got && !report.busy && <button className="btn pale small" onClick={finish}>{t('Finish')}</button>}<button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>
    {!begun ? <div className="talk-set"><h2>{t('Who do you want to talk to?')}</h2>
      <div className="ways" role="radiogroup" aria-label={t('Who do you want to talk to?')}>{people.map(([r, name, what]) => <button key={r} role="radio" aria-checked={r === role} onClick={() => setRole(r)}><strong>{name()}</strong><span>{what()}</span></button>)}</div>
      {partner ? <><h3>{t('Where are you?')}</h3><div className="talk-row">{scenes.map((x, i) => <button key={i} className="btn pale small" aria-pressed={!own && scene === i} onClick={() => { setScene(i); setOwn(''); }}>{x()}</button>)}</div><div className="talk-own"><input value={own} onChange={(e) => setOwn(e.target.value)} aria-label={t('Another scene')} placeholder={t('Or a scene of your own')} /></div>
        <div className="talk-two"><label><span>{t('Language')}</span><select value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l} value={l}>{langName(l)}</option>)}</select></label><div className="seg" role="group" aria-label={t('How well you speak it')}>{levels.map((x, i) => <button key={i} aria-pressed={lv === i} onClick={() => setLv(i)}>{x()}</button>)}</div></div></>
        : <><h3>{t('About what?')}</h3>{!!s.ideas.length && <div className="talk-row">{[...s.ideas].sort((a, b) => Number(b.page === page.id) - Number(a.page === page.id)).slice(0, 24).map((i) => <button key={i.id} className="btn pale small" aria-pressed={on.includes(i.id)} onClick={() => setOn(on.includes(i.id) ? on.filter((x) => x !== i.id) : [...on, i.id].slice(-12))}>{i.name || t('Unnamed idea')}</button>)}</div>}<div className="talk-own"><input value={about} onChange={(e) => setAbout(e.target.value)} aria-label={t('In your own words')} placeholder={role === 'opponent' ? t('What do you claim?') : t('Or say it in your own words')} /></div></>}
      <button className="btn aqua" disabled={!topic} onClick={() => { setBegun(true); go(role === 'opponent' && about.trim() ? [{ me: true, says: about.trim() }] : []); }}>{t('Begin')}<Icon name="arrow" /></button></div>
      : <div className="talk-on"><p className="soft talk-about">{topic}</p><ol aria-live="polite">{turns.map((x, i) => <li key={i} className={x.me ? 'mine' : ''}><p>{x.says}</p>{!x.me && voice.voice && <button className="round" aria-label={t('Read it aloud')} onClick={() => voice.say(x.says)}><Icon name="sound" /></button>}{x.fixes?.map((f) => <div key={f.was} className="talk-fix"><span><s>{f.was}</s> <b>{f.better}</b>{f.why && <em>{f.why}</em>}</span><button className="btn clear small" disabled={kept.includes(f.was)} onClick={() => correct(f)}>{kept.includes(f.was) ? t('Kept') : t('Keep')}</button></div>)}</li>)}</ol>
        <AiState h={talk} wait={t('Thinking about what you said')} /><AiState h={report} wait={t('Looking back at what you said')} />
        {report.got && <FromAi className="talk-end">{!!report.got.held.length && <><h3>{t('What held')}</h3><ul>{report.got.held.map((x) => <li key={x.quote}><span>{x.says}<q>{x.quote}</q></span></li>)}</ul></>}{!!report.got.weak.length && <><h3>{t('What to go back to')}</h3><ul>{report.got.weak.map((x) => <li key={x.says}><span>{x.says}{x.idea && <em>{x.idea}</em>}</span><button className="btn pale small" disabled={kept.includes(x.says)} onClick={() => weak(x.says, x.idea)}>{kept.includes(x.says) ? t('Kept') : x.idea ? t('Bring it back tomorrow') : t('Keep as an idea')}</button></li>)}</ul></>}{report.got.next && <p><b>{t('First')}</b> {report.got.next}</p>}
          <div className="ai-do"><button className="btn small" data-close onClick={() => insert(s.id, page.id, undefined, { id: id(), type: 'text', text: [t('What to go back to'), ...report.got!.weak.map((x) => `- ${x.says}`), report.got!.next].filter(Boolean).join('\n') })}>{t('Put it on my page')}</button><button className="btn clear small" onClick={() => { report.clear(); setTurns([]); setBegun(false); setKept([]); }}>{t('Talk again')}</button></div></FromAi>}
        <div ref={end} />
        {!report.got && !report.busy && <div className="talk-say"><Grow focus value={text} onText={setText} aria-label={t('Say something')} placeholder={partner ? t('Answer in {language}', { language: langName(lang) }) : t('Say something')} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />{voice.voice && <button className="round" aria-pressed={aloud} aria-label={t('Read every answer aloud')} title={t('Read every answer aloud')} onClick={() => { setAloud(!aloud); if (aloud) voice.stop(); }}><Icon name="sound" /></button>}<button className="round send" disabled={!text.trim() || talk.busy} aria-label={t('Send')} onClick={send}><Icon name="up" /></button></div>}</div>}</Over>;
}
