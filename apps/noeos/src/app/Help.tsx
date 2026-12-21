import { useState } from 'react';
import type { Role } from '../../../../packages/noeos-ai/src/jobs';
import { change, id, type Page, type Space } from '../store';
import { Grow, Icon, Over } from '../parts';
import { many, t } from '../say';
import { guess, LANGS, langName } from '../tools/speak-lang';
import { AiState, FromAi, lay, Left, Questions, Ticks, useAsk } from './ai';
import { insert } from './blocks';

type Job = 'course' | 'questions' | 'write' | 'link';
const wordsOn = (s: Space, p: Page) => p.blocks.flatMap((b) => (b.type === 'idea' ? s.ideas.filter((i) => i.id === b.idea).map((i) => `${i.name}. ${i.text}`) : 'text' in b && typeof b.text === 'string' ? [b.text] : [])).filter(Boolean).join('\n');

/** Everything AI can be asked for here, in one place. Each of them leaves the last word to the person. */
export function Help({ s, page, onTalk, onOpen, onClose }: { s: Space; page: Page; onTalk: (r?: Role) => void; onOpen: (page: string) => void; onClose: () => void }) {
  const [job, setJob] = useState<Job>(), list: [Job | 'talk', string, string][] = [['talk', t('Talk it through'), t('With a tutor who only asks, an examiner, someone you teach, someone who disagrees, or a language partner.')], ['course', t('Draft what there is to learn'), t('The ideas on the way to your goal, and what stands on what. You choose which to keep.')], ['questions', t('Suggest questions'), t('From this page: some to remember, some to solve, some to explain.')], ['write', t('Look at my writing'), t('For a text in a language you are learning. What to change, and why.')], ['link', t('How do two ideas belong together?'), t('Pick any two of yours.')]];
  return <Over className="drawer" label={t('Ask AI')} onClose={onClose}><header><h2>{job ? list.find(([j]) => j === job)![1] : t('Ask AI')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>
    {!job ? <><p className="soft">{t('It suggests, asks and argues. It never does the learning for you, and everything else here works without it.')}</p><ul className="toolbox">{list.map(([j, name, what]) => <li key={j}><button {...(j === 'talk' ? { 'data-close': true } : {})} onClick={() => (j === 'talk' ? onTalk() : setJob(j))}><strong>{name}</strong><span>{what}</span></button></li>)}</ul><Left /></>
      : <><button className="btn clear small ai-back" onClick={() => setJob(undefined)}><Icon name="back" />{t('Other ways to ask')}</button>{job === 'course' ? <Course s={s} onOpen={onOpen} /> : job === 'questions' ? <Questions s={s} about={{ page }} text={wordsOn(s, page)} /> : job === 'write' ? <Write s={s} page={page} /> : <Link s={s} page={page} />}</>}</Over>;
}

function Course({ s, onOpen }: { s: Space; onOpen: (page: string) => void }) {
  const [goal, setGoal] = useState(s.aim || s.title), [knows, setKnows] = useState(''), [no, setNo] = useState<string[]>([]), h = useAsk('course'), n = h.got ? h.got.chapters.flatMap((c) => c.ideas).filter((i) => !no.includes(i.name)).length : 0;
  return <div className="ai-form">{!h.got && <><label><span>{t('What do you want to be able to do?')}</span><Grow value={goal} onText={setGoal} /></label><label><span>{t('What do you already know?')}</span><Grow value={knows} onText={setKnows} placeholder={t('A few words are enough')} /></label>{!h.busy && !h.bad && <button className="btn" disabled={goal.trim().length < 3} onClick={() => { setNo([]); void h.run({ goal, knows, have: s.ideas.map((i) => i.name), n: 18 }); }}>{t('Draft it')}</button>}</>}<AiState h={h} wait={t('Laying it out from the ground up')} />
    {h.got && <FromAi onClose={h.clear}><p>{t('A first draft, from AI and not from your books. Check it against something you trust, and untick what you don’t need.')}</p><Ticks chapters={h.got.chapters} off={no} onOff={setNo} /><div className="ai-do"><button className="btn small" data-close disabled={!n} onClick={() => { const made = lay(h.got!.chapters, no, s.ideas); change(s.id, (x) => ({ pages: [...x.pages, ...made.pages], ideas: [...x.ideas, ...made.ideas] })); if (made.pages[0]) onOpen(made.pages[0].id); }}>{t('Keep {ideas}', { ideas: many(n, 'idea', 'ideas') })}</button></div></FromAi>}</div>;
}
function Write({ s, page }: { s: Space; page: Page }) {
  const [text, setText] = useState(() => page.blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).filter(Boolean).join('\n').slice(0, 4000)), [lang, setLang] = useState(''), [taken, setTaken] = useState<string[]>([]), h = useAsk('correct', () => setTaken([])), now = lang || s.questions.find((q) => q.lang)?.lang?.slice(0, 2) || guess(text);
  return <div className="ai-form"><label><span>{t('Your text')}</span><Grow value={text} onText={setText} placeholder={t('Paste or write it here')} /></label><label className="ai-pick"><span>{t('Language')}</span><select value={now} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l} value={l}>{langName(l)}</option>)}</select></label>{!h.busy && !h.bad && <button className="btn" disabled={text.trim().length < 5} onClick={() => void h.run({ text, speak: langName(now) })}>{h.got ? t('Look again') : t('Look at it')}</button>}<AiState h={h} wait={t('Reading what you wrote')} />
    {h.got && <FromAi onClose={h.clear}>{h.got.fixes.length ? <ul className="ai-fixes">{h.got.fixes.map((f) => <li key={f.was + f.better}><span><s>{f.was}</s> <b>{f.better}</b>{f.why && <em>{f.why}</em>}</span><button className="btn pale small" disabled={taken.includes(f.was)} onClick={() => { setText(text.replace(f.was, f.better)); setTaken([...taken, f.was]); }}>{taken.includes(f.was) ? t('Changed') : t('Change it')}</button></li>)}</ul> : <p>{t('Nothing to change.')}</p>}{h.got.well && <p>{h.got.well}</p>}<div className="ai-do"><button className="btn clear small" data-close onClick={() => insert(s.id, page.id, undefined, { id: id(), type: 'text', text })}>{t('Put it on my page')}</button></div></FromAi>}</div>;
}
function Link({ s, page }: { s: Space; page: Page }) {
  const all = s.ideas.filter((i) => i.text.trim()), [a, setA] = useState(all[0]?.id ?? ''), [b, setB] = useState(all[1]?.id ?? ''), h = useAsk('link'), of = (x: string) => all.find((i) => i.id === x);
  if (all.length < 2) return <p>{t('Keep at least two ideas first.')}</p>;
  const pick = (v: string, on: (x: string) => void, name: string) => <label className="ai-pick"><span>{name}</span><select value={v} onChange={(e) => { on(e.target.value); h.clear(); }}>{all.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>;
  return <div className="ai-form">{pick(a, setA, t('One'))}{pick(b, setB, t('And the other'))}{!h.busy && !h.got && !h.bad && <button className="btn" disabled={a === b} onClick={() => { const x = of(a)!, y = of(b)!; void h.run({ a: { name: x.name, text: x.text }, b: { name: y.name, text: y.text } }); }}>{t('Show me')}</button>}<AiState h={h} />
    {h.got && <FromAi onClose={h.clear}><p>{h.got.text}</p>{h.got.ask && <h4>{h.got.ask}</h4>}<div className="ai-do"><button className="btn clear small" data-close onClick={() => insert(s.id, page.id, undefined, { id: id(), type: 'text', text: `${h.got!.text}${h.got!.ask ? `\n${h.got!.ask}` : ''}` })}>{t('Put it on my page')}</button></div></FromAi>}</div>;
}
