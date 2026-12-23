// Wikipedia, the one outside site the coach reads (Noeos already uses it). Two public
// read-only calls to a fixed host: find an article, or read one by its title. The page's
// text is data for the model, and its address is written by this file, never by the model.

export interface Article { title: string; url: string; text: string }
const LANGUAGE = /^[a-z]{2,3}$/;
const MAX = 20_000;

const clean = (text: string) => text
  .replace(/\n==+\s*(See also|References|Further reading|External links|Notes|Bibliography|Примечания|Литература|Ссылки|См\. также|Manbalar|Havolalar|Adabiyotlar)\s*==+[\s\S]*?(?=\n==\s|$)/gi, '')
  .replace(/^==+\s*(.+?)\s*==+$/gm, '\n$1').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX);

async function ask(fetcher: typeof fetch, lang: string, params: Record<string, string>): Promise<Article | null> {
  if (!LANGUAGE.test(lang)) return null;
  const query = new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', exsectionformat: 'wiki', redirects: '1', format: 'json', formatversion: '2', ...params });
  try {
    const response = await fetcher(`https://${lang}.wikipedia.org/w/api.php?${query}`, { headers: { 'User-Agent': 'learning-coach/1.0' }, redirect: 'error', signal: AbortSignal.timeout(6_000) });
    if (!response.ok) return null;
    const page = ((await response.json()) as { query?: { pages?: { title?: string; extract?: string }[] } }).query?.pages?.[0];
    const text = clean(page?.extract ?? '');
    if (!page?.title || text.length < 80) return null;
    return { title: page.title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, text };
  } catch {
    return null;
  }
}

/** The best article for a topic, in the learner's language and then in English. */
export async function lookUp(fetcher: typeof fetch, topic: string, lang: string): Promise<Article | null> {
  const search = { generator: 'search', gsrsearch: topic.slice(0, 120), gsrlimit: '1' };
  return await ask(fetcher, lang, search) ?? (lang === 'en' ? null : await ask(fetcher, 'en', search));
}

/** An article by the address the learner sent. Only the language and the title are taken from it. */
export async function readPage(fetcher: typeof fetch, address: string): Promise<Article | null> {
  const page = wikiAddress(address);
  return page ? await ask(fetcher, page.lang, { titles: page.title }) : null;
}
export function wikiAddress(address: string): { lang: string; title: string } | null {
  try {
    const url = new URL(address), host = /^([a-z]{2,3})(?:\.m)?\.wikipedia\.org$/.exec(url.hostname), path = /^\/wiki\/([^/].{0,250})$/.exec(url.pathname);
    return url.protocol === 'https:' && host && path ? { lang: host[1], title: decodeURIComponent(path[1]).replace(/_/g, ' ') } : null;
  } catch {
    return null;
  }
}
