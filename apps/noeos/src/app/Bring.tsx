import { useRef, useState } from 'react';
import { id, type Source } from '../store';
import { ask, NoAnswer, troubleSays, useAi } from '../ai';
import { AiState } from './ai';
import { fromArticle, fromFile, isPhoto, small, fromText, lookUp, type Article } from './gather';
import { Icon } from '../parts';
import { t } from '../say';

/** Bringing something to learn from: drop it, paste it, or look it up. */
export function Bring({ onBring, first = '' }: { onBring: (s: Source[]) => void; first?: string }) {
  const [text, setText] = useState(first), [busy, setBusy] = useState(''), [bad, setBad] = useState(''), [over, setOver] = useState(false), [found, setFound] = useState<Article[] | null>(null), file = useRef<HTMLInputElement>(null), [waits, setWaits] = useState<File[]>([]), { off } = useAi(), short = text.trim().length > 1 && text.trim().length < 90 && !text.includes('\n') && !/^https?:/.test(text.trim());
  const take = async (files: Iterable<File>) => { setBad(''); const got: Source[] = []; const photos: File[] = []; for (const f of files) { if (!off && isPhoto(f)) { photos.push(f); continue; } setBusy(t('Reading {name}', { name: f.name })); try { got.push(await fromFile(f)); } catch (e) { setBad(e instanceof Error ? e.message : t('This file could not be read.')); } } setBusy(''); if (photos.length) { const [text, left] = await read(photos); if (text) got.push(text); setWaits(left); } if (got.length) onBring(got); };
  // Photographed pages become one text, in the order they were chosen.
  const read = async (photos: File[]): Promise<[Source | null, File[]]> => { const all: { title: string; text: string }[] = []; for (const [i, f] of photos.entries()) { setBusy(photos.length > 1 ? t('Reading picture {n} of {of}', { n: i + 1, of: photos.length }) : t('Reading the picture')); try { all.push(await ask('photo', { image: await small(f) })); } catch (e) { setBusy(''); if (e instanceof NoAnswer && e.code === 'agree') return [null, photos]; setBad(e instanceof NoAnswer ? troubleSays(e.code) : t('This picture could not be opened.')); break; } } setBusy(''); const text = all.map((x) => x.text).filter(Boolean).join('\n\n'); if (!text && all.length) setBad(t('There is no text to read in this picture.')); return [text ? { id: id(), title: all[0].title || t('Photographed pages'), kind: 'text', text, added: Date.now() } : null, []]; };
  const look = async () => { setBad(''); setFound(null); setBusy(t('Looking it up')); try { setFound(await lookUp(text.trim())); } catch { setBad(t('Wikipedia didn’t answer. Try again in a moment.')); } setBusy(''); };
  const add = () => { const s = fromText(text); if (/^https?:/.test(text.trim()) && s?.kind !== 'film' && !/\s/.test(text.trim())) { setBad(t('I can’t open web pages yet. Copy the text and paste it here.')); return; } if (s) { onBring([s]); setText(''); } };
  return <div className={`bring${over ? ' over-it' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}>
    <textarea value={text} onChange={(e) => { setText(e.target.value); setFound(null); }} aria-label={t('Text, YouTube link or a topic')} placeholder={off ? t('Drop a PDF here, paste text or a YouTube link, or type a topic to look up') : t('Drop a PDF or a photo of a page here, paste text or a YouTube link, or type a topic to look up')} rows={3} />
    <div className="bring-do"><button className="btn pale small" onClick={() => file.current?.click()}><Icon name="page" />{t('Choose a file')}</button><input ref={file} type="file" hidden multiple accept="image/*,.pdf,.txt,.md,.markdown,.srt,.vtt,text/*" onChange={(e) => { if (e.target.files) void take([...e.target.files]); e.target.value = ''; }} />{short && <button className="btn pale small" disabled={!!busy} onClick={() => void look()}><Icon name="find" />{t('Look up in Wikipedia')}</button>}<button className="btn small" disabled={!text.trim() || short} onClick={add}>{t('Add')}</button></div>
    <p role="status" className={bad ? 'bad' : 'soft'}>{bad || busy}</p>
    {!!waits.length && <AiState h={{ busy: false, bad: 'agree', again: () => { const w = waits; setWaits([]); void take(w); }, clear: () => setWaits([]) }} />}
    {found && <ul className="found">{found.length ? found.map((a) => <li key={a.title}><button onClick={async () => { setBusy(t('Bringing {name}', { name: a.title })); try { onBring([await fromArticle(a)]); setFound(null); setText(''); } catch { setBad(t('This article could not be brought.')); } setBusy(''); }}><strong>{a.title}</strong><span>{a.note}</span></button></li>) : <li className="soft">{t('No article about this.')}</li>}</ul>}
  </div>;
}
