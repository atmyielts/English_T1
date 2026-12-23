// Taking work out and bringing work in. Nobody should have to stay because their work can't leave.
import { chapters } from './frames';
import { blank, fromLines } from './blocks';
import { cloud } from '../account';
import { shareable } from '../brought';
import { t } from '../say';
import { id, type Page, type Source, type Space } from '../store';

const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'noeos';
export function save(name: string, body: BlobPart, type: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
/** Plain Markdown, the form Obsidian, Notion and most others can read. */
export function markdown(s: Space): string {
  const idea = (i: string) => s.ideas.find((x) => x.id === i), book = (b: string) => s.sources.find((x) => x.id === b)?.title;
  const page = (p: Page) => [`## ${p.title || t('New page')}`, ...p.blocks.map((b) => {
    if (b.type === 'idea') { const i = idea(b.idea); return i ? `**${i.name}**\n\n${i.text}${s.questions.filter((q) => q.idea === i.id && !q.held).map((q) => `\n- ${q.ask.replace(/\n/g, ' ')} → ${q.answer}`).join('')}` : ''; }
    if (b.type === 'tool') { const d = b.data; if (b.tool === 'cards') return d.cards.filter((c: any) => c.front).map((c: any) => `- ${c.front} → ${c.back}`).join('\n'); if (b.tool === 'table') return [d.head, d.head.map(() => '---'), ...d.rows].map((r: string[]) => `| ${r.map(cell).join(' | ')} |`).join('\n'); if (b.tool === 'code') return `\`\`\`js\n${d.code}\n\`\`\``; const list = d.steps ?? d.items; if (Array.isArray(list) && list.every((x: unknown) => typeof x === 'string')) return `${d.title ? `${d.title}\n\n` : ''}${list.filter(Boolean).map((x: string, i: number) => `${i + 1}. ${x}`).join('\n')}`; return typeof d.text === 'string' ? d.text : ''; }
    return b.type === 'head' ? `### ${b.text}` : b.type === 'point' ? `- ${b.text}` : b.type === 'todo' ? `- [${b.done ? 'x' : ' '}] ${b.text}` : b.type === 'quote' ? `> ${b.text}${book(b.source) ? `\n> ${book(b.source)}` : ''}` : b.text;
  })].filter(Boolean).join('\n\n');
  return `# ${s.title}\n\n${s.pages.map(page).join('\n\n')}\n`;
}
/** Two columns, front and back, which Anki imports as cards. */
export const cards = (s: Space) => { const one = (x: string) => x.replace(/\t/g, ' ').replace(/\n/g, '<br>'); return [...s.ideas.filter((i) => i.name && i.text).map((i) => `${one(i.name)}\t${one(i.text)}`), ...s.questions.filter((q) => q.kind !== 'explain' && !q.held).map((q) => `${one(q.ask)}\t${one(q.answer)}`), ...s.pages.flatMap((p) => p.blocks.flatMap((b) => (b.type === 'tool' && b.tool === 'cards' ? b.data.cards.filter((c: any) => c.front && c.back).map((c: any) => `${one(c.front)}\t${one(c.back)}`) : [])))].join('\n'); };
const NOISE = (_: string, v: unknown) => (v instanceof Blob ? undefined : v);
export const whole = (s: Space) => JSON.stringify({ noeos: 1, space: s }, NOISE);
export const names = (s: Space) => clean(s.title);

/** The course without the person: no answers, no dates, no recordings, no books, which belong to their authors,
    and nothing that was brought from another service. */
export const course = (s: Space) => { const x = shareable(s); return { title: s.title, way: s.way, plan: s.plan, minutes: s.minutes, pages: x.pages.map(({ done: _, read: __, ...p }) => ({ ...p, blocks: p.blocks.map((b) => (b.type === 'tool' && Array.isArray(b.data.takes) ? { ...b, data: { ...b.data, takes: [] } } : b.type === 'todo' ? { ...b, done: false } : b)) })), ideas: x.ideas.map(({ likely: _, ...i }) => i), questions: x.questions }; };
export type Course = ReturnType<typeof course>;
/** A course from somebody else, or a fresh start on one's own: new ids, nothing shown yet. */
export function begin(c: Course, from?: string): Space {
  const map = new Map<string, string>(), of = (x: string) => map.get(x) ?? (map.set(x, id()), map.get(x)!), list = <T,>(x: unknown): T[] => (Array.isArray(x) ? x : []);
  return { id: id(), title: String(c.title ?? '').slice(0, 200), aim: '', minutes: Number(c.minutes) || 20, way: String(c.way ?? 'open'), ...(Array.isArray(c.plan?.stages) && c.plan.stages.every((g) => typeof g?.name === 'string' && typeof g.do === 'string' && g.until && Array.isArray(g.day)) ? { plan: { from: String(c.plan.from), name: String(c.plan.name), stages: c.plan.stages, next: list<string>(c.plan.next).map(String) } } : {}), made: Date.now(), from, sources: [], attempts: [],
    pages: list<Page>(c.pages).map((p) => ({ id: of(p.id), title: String(p.title ?? ''), stage: p.stage, blocks: list<any>(p.blocks).map((b) => ({ ...b, id: id(), ...(b.idea ? { idea: of(b.idea) } : {}) })) })),
    ideas: list<any>(c.ideas).map((i) => ({ ...i, id: of(i.id), page: i.page && of(i.page), needs: i.needs?.map(of), mixed: i.mixed && of(i.mixed), likely: undefined })), questions: list<any>(c.questions).map((q) => ({ ...q, id: id(), idea: of(q.idea) })) };
}
export async function share(s: Space): Promise<string> { const { data, error } = await cloud()!.rpc('noeos_share', { p_space: s.id, p_body: course(s) }); if (error) throw error; if (!data?.ok) throw new Error(data?.reason ?? 'share'); return `${location.origin}/c/${data.slug}`; }
export async function openShared(slug: string): Promise<{ title: string; body: Course } | null> { const c = cloud(); if (!c) return null; const { data, error } = await c.rpc('noeos_open', { p_slug: slug }); if (error) throw error; return data as { title: string; body: Course } | null; }

/** Files from here, from Obsidian or Notion, or plain text: each Markdown file becomes a page, each heading of level one or two divides it. */
export async function bringIn(files: File[]): Promise<Space[]> {
  const out: Space[] = [], pages: Page[] = [];
  for (const f of files) { const raw = await f.text();
    if (/\.(noeos|json)$/i.test(f.name)) { let x: any; try { x = JSON.parse(raw); } catch { throw new Error(t('{file} isn’t a file from Noeos.', { file: f.name })); } if (!x?.noeos || !Array.isArray(x.space?.pages)) throw new Error(t('{file} isn’t a file from Noeos.', { file: f.name })); const s = x.space as Space; out.push({ ...s, id: id(), sources: (Array.isArray(s.sources) ? s.sources : []) as Source[], attempts: Array.isArray(s.attempts) ? s.attempts : [], example: undefined }); continue; }
    const name = f.name.replace(/\.(md|markdown|txt)$/i, '').replace(/\s+[0-9a-f]{32}$/, ''), body = raw.replace(/^---\n[\s\S]*?\n---\n/, ''), bits = body.split(/^(?=##?\s)/m).filter((b) => b.trim());
    for (const b of bits) { const h = /^##?\s+(.*)/.exec(b); const blocks = fromLines(h ? b.slice(h[0].length) : b); if (h && !blocks.length && bits.length > 1) continue; pages.push({ id: id(), title: h ? h[1].trim() : name, blocks: [...blocks, blank()] }); } }
  if (pages.length) out.push({ id: id(), title: files.find((f) => /\.(md|markdown|txt)$/i.test(f.name))!.name.replace(/\.\w+$/, '').replace(/\s+[0-9a-f]{32}$/, ''), aim: '', minutes: 20, way: 'open', made: Date.now(), pages, sources: [], ideas: [], questions: [], attempts: [] });
  return out;
}
export { chapters };
