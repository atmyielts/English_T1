import { useRef, useState } from 'react';
import type { Source } from '../store';
import { fromArticle, fromFile, fromText, lookUp, type Article } from './gather';
import { Icon } from '../parts';
import { t } from '../say';

/** Bringing something to learn from: drop it, paste it, or look it up. */
export function Bring({ onBring, first = '' }: { onBring: (s: Source[]) => void; first?: string }) {
  const [text, setText] = useState(first), [busy, setBusy] = useState(''), [bad, setBad] = useState(''), [over, setOver] = useState(false), [found, setFound] = useState<Article[] | null>(null), file = useRef<HTMLInputElement>(null), short = text.trim().length > 1 && text.trim().length < 90 && !text.includes('\n') && !/^https?:/.test(text.trim());
  const take = async (files: Iterable<File>) => { setBad(''); const got: Source[] = []; for (const f of files) { setBusy(t('Reading {name}', { name: f.name })); try { got.push(await fromFile(f)); } catch (e) { setBad(e instanceof Error ? e.message : t('This file could not be read.')); } } setBusy(''); if (got.length) onBring(got); };
  const look = async () => { setBad(''); setFound(null); setBusy(t('Looking it up')); try { setFound(await lookUp(text.trim())); } catch { setBad(t('Wikipedia didn’t answer. Try again in a moment.')); } setBusy(''); };
  const add = () => { const s = fromText(text); if (/^https?:/.test(text.trim()) && s?.kind !== 'film' && !/\s/.test(text.trim())) { setBad(t('I can’t open web pages yet. Copy the text and paste it here.')); return; } if (s) { onBring([s]); setText(''); } };
  return <div className={`bring${over ? ' over-it' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}>
    <textarea value={text} onChange={(e) => { setText(e.target.value); setFound(null); }} aria-label={t('Text, YouTube link or a topic')} placeholder={t('Drop a PDF here, paste text or a YouTube link, or type a topic to look up')} rows={3} />
    <div className="bring-do"><button className="btn pale small" onClick={() => file.current?.click()}><Icon name="page" />{t('Choose a file')}</button><input ref={file} type="file" hidden multiple accept=".pdf,.txt,.md,.markdown,.srt,.vtt,text/*" onChange={(e) => { if (e.target.files) void take([...e.target.files]); e.target.value = ''; }} />{short && <button className="btn pale small" disabled={!!busy} onClick={() => void look()}><Icon name="find" />{t('Look up in Wikipedia')}</button>}<button className="btn small" disabled={!text.trim() || short} onClick={add}>{t('Add')}</button></div>
    <p role="status" className={bad ? 'bad' : 'soft'}>{bad || busy}</p>
    {found && <ul className="found">{found.length ? found.map((a) => <li key={a.title}><button onClick={async () => { setBusy(t('Bringing {name}', { name: a.title })); try { onBring([await fromArticle(a)]); setFound(null); setText(''); } catch { setBad(t('This article could not be brought.')); } setBusy(''); }}><strong>{a.title}</strong><span>{a.note}</span></button></li>) : <li className="soft">{t('No article about this.')}</li>}</ul>}
  </div>;
}
