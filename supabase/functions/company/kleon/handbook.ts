// The company's handbook, and finding the passage that answers a question. No AI: an answer is
// always the company's own words, with the page they stand on, or an honest "nothing found".
import { check, CompanyError, type Ctx } from '../types.ts';
import { type Candidate, fetchAll } from './common.ts';
import { LOCALES, type Words } from './model.ts';

export interface Article { id: string; title: Words; body: Words; updated_at: string }
export interface Found { id: string; title: string; heading: string | null; text: string; locale: string; /** False: it only touches the subject, and the page says so. */ sure: boolean }

// Words that say nothing about the subject, in the three languages.
const EMPTY = new Set((`a an the is are was do does did i we you he she it they my our your me us to of in on at for from with and or if when what who how where why can could may must should will would be been have has had there this that not any someone somebody wants wanted days day many much get got getting need want tell please know does did into out about just also some very happen happens work works working
при под над день дня дней дни числа хочет и в во на не что как когда где кто почему зачем если ли я мы вы он она они мне нам вам мой наш ваш мою это этот эта эти для от до из за по о об у к с со а но или же бы быть есть был была можно нужно надо должен могу делать какой какая какие каких сколько меня тебя вас нас ему ей них себя буду будет если скажите пожалуйста хочу могут могу ли тут там чем тоже очень работе работу работа
kun kunda kuni necha kim va yoki bu shu u men biz siz ular mening bizning sizning mumkin kerak emas bor yo‘q nima nega qanday qachon qayer qayerda kim kimga qancha necha agar uchun bilan ham lekin qilaman qilish qilishim bo‘lsa bo‘ladi edi esa meni sizni menga sizga bizga iltimos ayting bo‘lib qoldim qoldi qolsa qilay qilishni ish ishda ishga ishim haqida juda keyin yana faqat`).split(/\s+/));
const plain = (text: string) => text.toLowerCase().replace(/[’'`ʻʼ]/g, '‘').replace(/ё/g, 'е');
const wordsOf = (text: string): string[] => plain(text).match(/[\p{L}\p{N}‘]+/gu) ?? [];
export const termsOf = (text: string): string[] => [...new Set(wordsOf(text).filter((word) => (word.length > 2 || /\d/.test(word)) && !EMPTY.has(word)))].slice(0, 24);

/** Russian and Uzbek change the end of a word, so two forms of one word share its beginning. */
export function sameWord(a: string, b: string): number {
  if (a === b) return 1;
  const short = Math.min(a.length, b.length);
  if (short < 4 || /\d/.test(a + b)) return 0;
  let shared = 0;
  while (shared < short && a[shared] === b[shared]) shared++;
  return shared >= 4 && shared >= short * .66 ? .8 : 0;
}

interface Passage { heading: string | null; text: string }
/** A page in pieces a person can take in at once: by its headings, long parts split between paragraphs. */
export function passagesOf(body: string): Passage[] {
  const out: Passage[] = [];
  let heading: string | null = null, text = '';
  const close = () => { if (text.trim()) out.push({ heading, text: text.trim() }); text = ''; };
  for (const line of body.replace(/\r/g, '').split('\n')) {
    const head = /^#{1,3}\s+(.+)$/.exec(line.trim());
    if (head) { close(); heading = head[1].trim(); continue; }
    if (!line.trim() && text.length > 500) close();
    text += `${line}\n`;
    if (text.length > 1100) close();
  }
  close();
  return out;
}

const SURE = .5, NEAR = .3;
/** The passages that speak about what was asked, best first. With none that
 * answers it, up to two that touch the subject, marked as not sure. */
export function search(articles: Article[], question: string, locale: string, max = 3): Found[] {
  const terms = termsOf(question);
  if (!terms.length) return [];
  const all = articles.flatMap((article) => {
    const own = [locale, ...LOCALES].find((one) => article.body[one as keyof Words]?.trim()) as keyof Words | undefined;
    if (!own) return [];
    const title = article.title[own] ?? Object.values(article.title)[0] ?? '';
    return passagesOf(article.body[own]!).map((part) => ({ id: article.id, title, locale: String(own), ...part, body: [...new Set(wordsOf(part.text))], head: [...new Set(wordsOf(part.heading ?? ''))], named: [...new Set(wordsOf(title))] }));
  });
  const hit = (words: string[], term: string) => words.reduce((best, word) => best === 1 ? 1 : Math.max(best, sameWord(term, word)), 0);
  const table = all.map((row) => terms.map((term) => ({ body: hit(row.body, term), head: Math.max(hit(row.head, term), hit(row.named, term) * .6) })));
  // A word that stands everywhere tells little; a word that stands nowhere means the answer may be missing.
  const weight = terms.map((_, at) => { const count = table.filter((row) => row[at].body || row[at].head).length; return Math.log(1 + (all.length + 1) / (Math.max(1, count) + .5)); }), whole = weight.reduce((sum, one) => sum + one, 0);
  const scored = all.map((row, index) => {
    const share = table[index].reduce((sum, one, at) => sum + Math.max(one.body, one.head) * weight[at], 0) / whole, bonus = table[index].reduce((sum, one, at) => sum + (one.head * 2 + one.body) * weight[at], 0) / whole;
    return { row, share, score: share + bonus * .2 };
  }).sort((a, b) => b.score - a.score || a.row.text.length - b.row.text.length);
  // What is much weaker than the best answer only stands in its way.
  const close = scored.filter((one) => one.score >= scored[0].score * .7);
  const sure = scored.some((one) => one.share > SURE) ? close.filter((one) => one.share >= SURE).slice(0, max) : [], near = sure.length ? [] : close.filter((one) => one.share >= NEAR).slice(0, 2);
  return [...sure, ...near].map(({ row }) => ({ id: row.id, title: row.title, heading: row.heading, text: row.text, locale: row.locale, sure: sure.length > 0 }));
}

/** Only for people who work here now: a handbook is the company's own business. */
export const readsHandbook = (candidate: Candidate): boolean => candidate.stage === 'hired' && !candidate.left_on && Boolean(candidate.consent.at);
export async function handbookOf(ctx: Pick<Ctx, 'db'>, candidate: Candidate): Promise<Article[]> {
  if (!readsHandbook(candidate)) throw new CompanyError('not_found', 'This was not found.', 404);
  return await fetchAll<Article>(() => ctx.db.from('kleon_articles').select('id,title,body,updated_at').eq('org_id', candidate.org_id).eq('status', 'approved').order('created_at').order('id'), 1000);
}
export async function handbookSize(ctx: Pick<Ctx, 'db'>, candidate: Candidate): Promise<number> {
  return readsHandbook(candidate) ? check<{ id: string }[]>(await ctx.db.from('kleon_articles').select('id').eq('org_id', candidate.org_id).eq('status', 'approved').limit(1000)).length : 0;
}
