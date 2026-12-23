// The way from a checked essay to Noeos, Schood's app for learning anything.
// Only the number of the attempt travels. Noeos reads the essay from the same account, so nothing the learner wrote,
// and no score, is ever in an address.
const NOEOS = 'https://noeos.schood.online';
const FROM = 'english-writing';

/** The address for one checked essay, or null when there is nothing to take. */
export const takeToNoeosUrl = (attemptId: string | null | undefined, locale?: string): string | null => {
  if (!attemptId || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(attemptId)) return null;
  const query = new URLSearchParams({ from: FROM, id: attemptId });
  if (locale) query.set('lang', locale);
  return `${NOEOS}/take?${query}`;
};

let asked: Promise<boolean> | undefined;
/** Both apps are released on their own. The link is offered only once Noeos says that it can take an essay. */
export const noeosTakesEssays = (get: typeof fetch = fetch): Promise<boolean> => {
  asked ??= get(`${NOEOS}/take.json`, { credentials: 'omit', signal: AbortSignal.timeout(6000) })
    .then(async (response) => {
      const body = response.ok ? await response.json() as { from?: unknown } | null : null;
      return Array.isArray(body?.from) && body.from.includes(FROM);
    })
    .catch(() => false)
    // Without an answer the next essay asks again.
    .then((takes) => {
      if (!takes) asked = undefined;
      return takes;
    });
  return asked;
};
