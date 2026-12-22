import { useMemo, useState } from 'react';
import { find } from '../find';
import { insert, insertText, keepIdea, short } from './blocks';
import { Icon } from '../parts';
import { t } from '../say';
import { change, id, type Page, type Space } from '../store';
import { useAi } from '../ai';
import { FromLines } from './ai';
import { fromArticle, lookUp, type Article } from './gather';
import { sumOf } from './sums';

/** One field for whatever somebody needs while they learn: a sum, a line in their own pages or books, an article, an answer. */
export function AskField({ s, page, q, setQ, onSource, onPage, onIdea, onBring }: { s: Space; page: Page; q: string; setQ: (q: string) => void; onSource: (b: string, mark?: string) => void; onPage: (p: string) => void; onIdea: (i: string) => void; onBring: () => void }) {
  const asked = q.trim(), long = asked.length > 2, { off } = useAi(), sum = useMemo(() => sumOf(asked), [asked]), lines = useMemo(() => (long ? find(asked, s.sources) : []), [asked, s.sources]);
  const own = useMemo(() => (long && !sum ? find(asked, s.pages.flatMap((p) => { const text = [p.title, ...p.blocks.flatMap((b) => { if ('text' in b) return [b.text]; const i = b.type === 'idea' && s.ideas.find((x) => x.id === b.idea); return i ? [`${i.name}. ${i.text}`] : []; })].filter(Boolean).join('\n'); return text ? [{ id: p.id, title: p.title || t('New page'), text }] : []; })) : []), [asked, s.pages, s.ideas]);
  const [found, setFound] = useState<{ q: string; l?: Article[]; bad?: string }>(), [busy, setBusy] = useState(false), here = found?.q === asked ? found : undefined;
  const look = async () => { setBusy(true); try { setFound({ q: asked, l: await lookUp(asked) }); } catch { setFound({ q: asked, bad: t('Wikipedia didn’t answer. Try again in a moment.') }); } setBusy(false); };
  const bring = async (a: Article) => { setBusy(true); try { const x = await fromArticle(a); change(s.id, (y) => ({ sources: [...y.sources, x] })); setFound(undefined); onSource(x.id); } catch { setFound({ q: asked, bad: t('This article could not be brought.') }); } setBusy(false); };
  return <section className="ask-books"><label><Icon name="find" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Ask or look up anything')} placeholder={t('Ask, look up, work out')} onKeyDown={(e) => { if (e.key === 'Enter' && long && !sum && !lines.length && !own.length && !busy) void look(); }} />{q && <button className="round" aria-label={t('Clear')} onClick={() => setQ('')}><Icon name="close" /></button>}</label>
    {sum && <div className="ask-sum" aria-live="polite"><output>{sum}</output><button className="btn pale small" onClick={() => insertText(s.id, page.id, `${asked.replace(/=$/, '').trim()} = ${sum}`)}>{t('Put on my page')}</button></div>}
    {long && !sum && <>
      {!!own.length && <><h3>{t('In your pages')}</h3><ul>{own.map((l) => <li key={l.source + l.index}><button className="line" onClick={() => { const i = s.ideas.find((x) => x.page === l.source && l.text.startsWith(x.name) && x.name); onPage(l.source); if (i) onIdea(i.id); }}><q>{l.text}</q><span>{l.title}</span></button></li>)}</ul></>}
      {!!lines.length && <><h3>{t('In your books')}</h3><ul>{lines.map((l) => <li key={l.source + l.index}><button className="line" onClick={() => onSource(l.source, l.text)}><q>{l.text}</q><span>{l.title}</span></button><div><button onClick={() => onIdea(keepIdea(s.id, page.id, short(l.text), l.text))}>{t('Keep as an idea')}</button><button onClick={() => insert(s.id, page.id, undefined, { id: id(), type: 'quote', text: l.text, source: l.source })}>{t('Put on my page')}</button></div></li>)}</ul></>}
      {!off && <FromLines s={s} page={page} q={asked} onSource={(l) => onSource(l.source, l.text)} />}
      {here?.l ? <><h3>Wikipedia</h3>{here.l.length ? <ul>{here.l.map((a) => <li key={a.title}><button className="line" disabled={busy} onClick={() => void bring(a)}><strong>{a.title}</strong><span>{a.note}</span></button></li>)}</ul> : <p className="soft">{t('No article about this.')}</p>}</> : <div className="ask-more"><button className="btn clear small" disabled={busy} onClick={() => void look()}>{busy ? t('Looking it up') : t('Look up in Wikipedia')}</button><button className="btn clear small" onClick={onBring}>{t('Bring something')}</button></div>}
      {here?.bad && <p role="alert">{here.bad}</p>}</>}</section>;
}
