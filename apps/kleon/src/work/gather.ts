// Reads a company's own file into plain text with "## " headings and "- " lists. Everything
// happens in the browser: the file itself is never sent anywhere.
import type { Locale, Words } from '../types.ts';

export type Trouble = 'big' | 'kind' | 'empty' | 'broken';
export class FileTrouble extends Error { constructor(readonly why: Trouble) { super(why); } }
export interface Read { title: string; text: string }
const MOST = 25_000_000;
const tidy = (text: string) => text.replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** One file out of a .docx, which is a zip. */
async function unzip(data: ArrayBuffer, wanted: string): Promise<string | null> {
  const view = new DataView(data); let end = data.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new FileTrouble('broken');
  for (let at = view.getUint32(end + 16, true), left = view.getUint16(end + 10, true); left > 0; left--) {
    const size = view.getUint32(at + 20, true), name = view.getUint16(at + 28, true), here = view.getUint32(at + 42, true);
    if (new TextDecoder().decode(new Uint8Array(data, at + 46, name)) === wanted) {
      const from = here + 30 + view.getUint16(here + 26, true) + view.getUint16(here + 28, true), body = new Blob([new Uint8Array(data, from, size)]);
      if (view.getUint16(at + 10, true) === 0) return await body.text();
      return await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}

async function fromWord(data: ArrayBuffer): Promise<string> {
  const source = await unzip(data, 'word/document.xml'), looks = await unzip(data, 'word/styles.xml');
  if (!source) throw new FileTrouble('broken');
  const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml'), kids = (node: Element, name: string) => [...node.children].filter((one) => one.localName === name), value = (node?: Element) => node?.getAttribute('w:val') ?? '';
  const inside = (node: Element, ...path: string[]): Element | undefined => path.reduce<Element | undefined>((at, name) => at && kids(at, name)[0], node);
  // A heading is known by its style's name, which stays English in every language of Word.
  const heads = new Set(looks ? [...parse(looks).getElementsByTagName('w:style')].filter((style) => /^(heading \d|title)$/i.test(value(inside(style, 'name')))).map((style) => style.getAttribute('w:styleId') ?? '') : []);
  const body = parse(source).getElementsByTagName('w:body')[0];
  if (!body) throw new FileTrouble('broken');
  const words = (node: Element): string => [...node.children].map((one) => one.localName === 't' ? one.textContent ?? '' : one.localName === 'tab' ? ' ' : one.localName === 'br' || one.localName === 'cr' ? '\n' : ['pPr', 'rPr', 'del', 'moveFrom', 'AlternateContent'].includes(one.localName) ? '' : words(one)).join('');
  const lines: { kind: 'head' | 'bold' | 'list' | 'text'; text: string }[] = [];
  const walk = (node: Element) => { for (const one of node.children) {
    if (one.localName === 'p') {
      const text = words(one).trim(), runs = kids(one, 'r').filter((run) => words(run).trim()), bold = runs.length > 0 && runs.every((run) => { const mark = inside(run, 'rPr', 'b'); return mark && !['0', 'false'].includes(value(mark)); });
      if (text) lines.push({ kind: heads.has(value(inside(one, 'pPr', 'pStyle'))) || inside(one, 'pPr', 'outlineLvl') ? 'head' : inside(one, 'pPr', 'numPr') ? 'list' : bold && text.length < 90 && !/[.;,]$/.test(text) ? 'bold' : 'text', text });
    } else if (one.localName === 'tbl') for (const row of kids(one, 'tr')) { const cells = kids(row, 'tc').map((cell) => words(cell).replace(/\s+/g, ' ').trim()).filter(Boolean); if (cells.length) lines.push({ kind: 'list', text: cells.join(' – ') }); }
    else if (one.localName === 'sdt') { const content = inside(one, 'sdtContent'); if (content) walk(content); }
  } };
  walk(body);
  // Many people make a heading by hand, with bold letters. That counts only where Word knows no other.
  const real = lines.some((line) => line.kind === 'head');
  return lines.map((line, at) => line.kind === 'head' || line.kind === 'bold' && !real ? `\n\n## ${line.text.replace(/\n/g, ' ')}\n` : line.kind === 'list' ? `${lines[at - 1]?.kind === 'list' ? '\n' : '\n\n'}- ${line.text.replace(/\n/g, ' ')}` : `\n\n${line.text}`).join('');
}

async function fromPdf(data: ArrayBuffer): Promise<string> {
  const pdf = await import('pdfjs-dist'); pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdf.getDocument({ data });
  try {
    const book = await task.promise, lines: { text: string; size: number; gap: boolean }[] = [];
    for (let page = 1; page <= Math.min(book.numPages, 200); page++) {
      const items = (await (await book.getPage(page)).getTextContent()).items as { str: string; hasEOL: boolean; height: number; transform: number[] }[]; let text = '', size = 0, last = 0, gap = false;
      const close = () => { if (text.trim()) lines.push({ text: text.trim(), size, gap }); text = ''; size = 0; };
      for (const item of items) {
        const y = item.transform[5];
        if (item.str.trim()) { if (last && Math.abs(last - y) > (item.height || 10) * .6) { close(); gap = last - y > (item.height || 10) * 1.9 || y > last; } last = y; size = Math.max(size, item.height); }
        text += item.str;
      }
      close();
    }
    const sizes = lines.flatMap((line) => Array<number>(Math.ceil(line.text.length / 20)).fill(line.size)).sort((a, b) => a - b), usual = sizes[Math.floor(sizes.length / 2)] ?? 10;
    let out = '';
    for (const line of lines) {
      const bullet = /^[•▪●◦–-]\s+/.exec(line.text);
      if (line.size > usual * 1.15 && line.text.length < 120) out += `\n\n## ${line.text}\n`;
      else if (bullet) out += `\n- ${line.text.slice(bullet[0].length)}`;
      else out += line.gap ? `\n\n${line.text}` : /\p{L}-$/u.test(out) && /^\p{Ll}/u.test(line.text) ? `\u0008${line.text}` : /\n$/.test(out) || !out ? line.text : ` ${line.text}`;
    }
    return out.replace(/-\u0008/g, '').replace(/^(\s*## .+)\n\n\n?## (?=\p{Ll})/gmu, '$1 ');
  } catch (cause) { throw cause instanceof FileTrouble ? cause : new FileTrouble('broken'); } finally { void task.destroy(); }
}

export async function readFile(file: File): Promise<Read> {
  if (file.size > MOST) throw new FileTrouble('big');
  const name = file.name.replace(/\.\w+$/, '').replace(/[_]+/g, ' ').trim(), kind = /\.(\w+)$/.exec(file.name.toLowerCase())?.[1] ?? '';
  if (!['pdf', 'docx', 'txt', 'md'].includes(kind)) throw new FileTrouble('kind');
  let text: string;
  try { text = kind === 'pdf' ? await fromPdf(await file.arrayBuffer()) : kind === 'docx' ? await fromWord(await file.arrayBuffer()) : (await file.text()).replace(/^#{1,6}\s+/gm, '## '); }
  catch (cause) { throw cause instanceof FileTrouble ? cause : new FileTrouble('broken'); }
  const clean = tidy(text), first = /^## (.+)\n+(?=\S)/.exec(clean);
  if (clean.replace(/\s/g, '').length < 20) throw new FileTrouble('empty');
  // A document that begins with its own name does not need it twice.
  return first && (clean.match(/^## /gm)?.length ?? 0) > 1 && /^## [^\n]+\n+## /.test(clean) ? { title: first[1].slice(0, 160), text: clean.slice(first[0].length) } : { title: name.slice(0, 160), text: clean };
}

interface Section { title: string; text: string }
export function sectionsOf(text: string): Section[] {
  const out: Section[] = [{ title: '', text: '' }];
  for (const line of text.split('\n')) if (line.startsWith('## ')) out.push({ title: line.slice(3).trim(), text: '' }); else out.at(-1)!.text += `${line}\n`;
  return out.map((one) => ({ ...one, text: one.text.trim() })).filter((one) => one.title || one.text);
}
/** Cuts between paragraphs, or between lines and words where a paragraph alone is too long. */
export function cut(text: string, most: number): string[] {
  const out: string[] = []; let rest = text.trim();
  while (rest.length > most) {
    const piece = rest.slice(0, most), at = [piece.lastIndexOf('\n\n'), piece.lastIndexOf('\n'), piece.lastIndexOf('. ') + 1, piece.lastIndexOf(' ')].find((one) => one > most * .4) ?? most;
    out.push(rest.slice(0, at).trim()); rest = rest.slice(at).trim();
  }
  return rest ? [...out, rest] : out;
}
/** Handbook pages: one, or several cut at headings when the text is too long for one. */
export function pagesFrom(title: string, text: string, most = 18_000): Section[] {
  if (text.length <= most) return [{ title, text }];
  const out: Section[] = [];
  for (const one of sectionsOf(text)) for (const part of cut(`${one.title ? `## ${one.title}\n` : ''}${one.text}`, most)) {
    const last = out.at(-1);
    if (last && last.text.length + part.length < most) last.text += `\n\n${part}`; else out.push({ title: (one.title ? `${title}: ${one.title}` : title).slice(0, 160), text: part });
  }
  return out;
}
/** A lesson in the company's own words: every heading starts a page. */
export function lessonFrom(text: string, locale: Locale): { minutes: number; blocks: { type: 'chapter' | 'text'; text: Words }[] } {
  let sections = sectionsOf(text);
  while (sections.length > 24) sections = sections.reduce<Section[]>((out, one, at) => { if (at % 2) { const last = out.at(-1)!; last.text = [last.text, one.title && `## ${one.title}`, one.text].filter(Boolean).join('\n\n'); } else out.push({ ...one }); return out; }, []);
  const say = (value: string): Words => ({ [locale]: value }), blocks = sections.flatMap((one) => [...one.title ? [{ type: 'chapter' as const, text: say(one.title.slice(0, 160)) }] : [], ...cut(one.text, 5_800).map((part) => ({ type: 'text' as const, text: say(part) }))]);
  return { minutes: Math.min(240, Math.max(1, Math.round(text.split(/\s+/).length / 160))), blocks };
}
