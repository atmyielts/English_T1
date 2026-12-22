// The lines of a page: making them, putting them in, and reading them out of plain text. Apart from Page.tsx, so that whoever
// needs only this doesn't bring every tool along.
import { change, changePage, id, type Block } from '../store';

export const blank = (): Block => ({ id: id(), type: 'text', text: '' });
export const insert = (sid: string, pid: string, after: string | undefined, ...blocks: Block[]) => changePage(sid, pid, (p) => { const i = after ? p.blocks.findIndex((b) => b.id === after) : p.blocks.length - 1, at = i < 0 ? p.blocks.length : i, now = p.blocks[at], put = now?.type === 'text' && !now.text ? 1 : 0; return { blocks: [...p.blocks.slice(0, at + (put ? 0 : 1)), ...blocks, ...p.blocks.slice(at + 1)] }; });
export const keepIdea = (sid: string, pid: string, name: string, text: string, after?: string) => { const iid = id(); change(sid, (s) => ({ ideas: [...s.ideas, { id: iid, name, text, page: pid }] })); insert(sid, pid, after, { id: id(), type: 'idea', idea: iid }); return iid; };
export const insertText = (sid: string, pid: string, text: string) => insert(sid, pid, undefined, { id: id(), type: 'text', text }, blank());
/** A name for a line: its first words. */
export const short = (s: string) => { const w = s.replace(/[“”"]/g, '').split(/\s+/); return w.slice(0, 6).join(' ').replace(/[.,;:]$/, '') + (w.length > 6 ? '…' : ''); };
export const fromLines = (raw: string): Block[] => raw.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() && !/^\s*([-*_])\1{2,}\s*$/.test(l)).map((l): Block => { const m = /^\s*(#{1,6}\s+|[-*+•]\s+\[( |x|X)\]\s+|[-*+•]\s+|>\s?)?(.*)$/.exec(l)!, k = m[1]?.trim() ?? '', text = m[3]; return k.startsWith('#') ? { id: id(), type: 'head', text } : m[2] !== undefined ? { id: id(), type: 'todo', text, done: m[2] !== ' ' } : /^[-*+•]/.test(k) ? { id: id(), type: 'point', text } : { id: id(), type: 'text', text }; });
