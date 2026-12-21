import { t as say } from '../say';
import { id, type Source } from '../store';

/** Turns a file into a source. PDFs are read on the device; nothing is sent anywhere. */
export async function fromFile(file: File): Promise<Source> {
  const title = file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim() || say('Untitled'), kind = /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? 'pdf' : 'text';
  if (file.size > 60_000_000) throw new Error(say('This file is over 60 MB. Split it and bring the part you are learning.'));
  if (kind === 'text') {
    if (!/\.(txt|md|markdown|csv|srt|vtt)$/i.test(file.name) && !file.type.startsWith('text/')) throw new Error(say('For now: PDF, text and Markdown files. For anything else, copy the text and paste it.'));
    return { id: id(), title, kind, text: (await file.text()).replace(/\r/g, '').trim(), added: Date.now() };
  }
  const pdf = await import('pdfjs-dist'); pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdf.getDocument({ data: await file.arrayBuffer() }), doc = await task.promise, pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 600); n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items as { str: string; hasEOL: boolean; height: number; transform: number[] }[]; let text = '', y = 0;
    for (const i of items) { const now = i.transform[5]; if (text && y - now > (i.height || 10) * 1.7) text += '\n'; text += i.str + (i.hasEOL ? ' ' : ''); if (i.str.trim()) y = now; }
    pages.push(text.replace(/(\p{L})-\s+(\p{Ll})/gu, '$1$2').replace(/[ \t]+/g, ' ').trim());
  }
  void task.destroy(); const text = pages.join('\n').trim();
  if (text.length < 40) throw new Error(say('This PDF is made of pictures, so there is no text to read yet.'));
  return { id: id(), title, kind, text, added: Date.now() };
}
export const filmOf = (s: string) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(s.trim())?.[1];
export function fromText(raw: string): Source | null {
  const t = raw.trim(), film = filmOf(t); if (!t) return null;
  if (film && t.split(/\s+/).length === 1) return { id: id(), title: say('A film'), kind: 'film', film, text: '', added: Date.now() };
  const first = t.split('\n')[0].replace(/^#+\s*/, '').trim();
  return { id: id(), title: first.length > 60 ? `${first.slice(0, 57).trim()}…` : first, kind: 'text', text: t, added: Date.now() };
}

export type Article = { title: string; note: string; lang: string };
/** Looks an encyclopaedia article up. The words typed here go to Wikipedia, and only when the person asks. */
export async function lookUp(q: string): Promise<Article[]> {
  const lang = /[а-яё]/i.test(q) ? 'ru' : /[ʻʼ]|\b(va|uchun|bilan|nima|qanday)\b|oʻ|gʻ|o'|g'/i.test(q) ? 'uz' : 'en';
  const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'search', srsearch: q, srlimit: '4', format: 'json', origin: '*' })}`, { signal: AbortSignal.timeout(12000) });
  const d = await r.json(); return (d.query?.search ?? []).map((x: { title: string; snippet: string }) => ({ title: x.title, lang, note: new DOMParser().parseFromString(x.snippet, 'text/html').body.textContent ?? '' }));
}
export async function fromArticle(a: Article): Promise<Source> {
  const r = await fetch(`https://${a.lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', exsectionformat: 'wiki', redirects: '1', titles: a.title, format: 'json', formatversion: '2', origin: '*' })}`, { signal: AbortSignal.timeout(15000) });
  const text: string = (await r.json()).query?.pages?.[0]?.extract ?? ''; if (!text) throw new Error(say('This article has no text to bring.'));
  const body = text.replace(/\n==+\s*(See also|References|Further reading|External links|Notes|Bibliography|Примечания|Литература|Ссылки|См\. также|Manbalar|Havolalar)\s*==+[\s\S]*?(?=\n==\s|$)/gi, '').replace(/^==+\s*(.+?)\s*==+$/gm, '\n# $1').replace(/\n{3,}/g, '\n\n').trim();
  return { id: id(), title: a.title, kind: 'text', text: body, added: Date.now(), credit: { name: 'Wikipedia, CC BY-SA', url: `https://${a.lang}.wikipedia.org/wiki/${encodeURIComponent(a.title.replace(/ /g, '_'))}` } };
}

export const isPhoto = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name);
/** A photo made small enough to send and still sharp enough to read. */
export async function small(f: File): Promise<string> {
  const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), c = document.createElement('canvas');
  for (const [side, q] of [[1800, .82], [1500, .74], [1200, .66]] as const) { const k = Math.min(1, side / Math.max(b.width, b.height)); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); const url = c.toDataURL('image/jpeg', q); if (url.length < 1_900_000) return url; }
  throw new Error('big');
}
