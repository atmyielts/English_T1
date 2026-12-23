import { anySay, escapeHtml, type Locale } from '../../../../../packages/coach-packs/src/mod.ts';
import { finished, type Subject } from './state.ts';

// The model's plain text as Telegram HTML. Everything is escaped first; only bold, italic
// headings, inline code and code blocks come back as tags, always closed, so a stray
// character can never break a message or add a link.

function inline(text: string): string {
  return text.split(/(`[^`\n]+`)/).map((part) => {
    if (/^`[^`\n]+`$/.test(part)) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
    return escapeHtml(part)
      .replace(/^\s{0,3}#{1,4}\s+(.+)$/gm, '<b>$1</b>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
      .replace(/^(\s*)[*-]\s+/gm, '$1• ')
      // Maths delimiters mean nothing in Telegram.
      .replace(/\\[()[\]]/g, '');
  }).join('');
}
export function toHtml(text: string): string {
  return text.replace(/\r/g, '').split(/(```[\s\S]*?```)/).map((part) => {
    const code = /^```([A-Za-z0-9+#-]{0,20})[ \t]*\n?([\s\S]*?)\n?```$/.exec(part);
    return code ? `<pre>${escapeHtml(code[2])}</pre>` : inline(part);
  }).join('').replace(/\n{3,}/g, '\n\n').trim();
}

/** ✓ done, → now, · later. */
export const planLines = (subject: Subject): string => subject.steps.map((step, index) => {
  const line = `${index + 1}. ${escapeHtml(step.title)}`;
  return index < subject.step ? `✓ ${line}` : index === subject.step ? `→ <b>${line}</b>` : `· ${line}`;
}).join('\n');

export const planText = (locale: Locale, subject: Subject): string => `${anySay(locale, 'plan', { title: subject.title })}\n${planLines(subject)}`;
export function placeText(locale: Locale, subject: Subject): string {
  if (finished(subject) || !subject.steps.length) return anySay(locale, 'finished', { title: subject.title });
  return anySay(locale, 'resume', { title: subject.title, n: subject.step + 1, total: subject.steps.length, step: subject.steps[subject.step].title });
}
