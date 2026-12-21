// Two devices changed the same space. Each keeps a copy of how it last looked on the server (`base`), so every change can be told
// apart from everything that was only left alone, and both people's work survives, even if both are the same person.
const eq = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
type Item = { id: string } & Record<string, any>;
const isList = (x: unknown): x is Item[] => Array.isArray(x) && x.length > 0 && x.every((i) => i && typeof i === 'object' && typeof (i as Item).id === 'string');

export function merge<T>(base: T | undefined, mine: T, theirs: T): T {
  if (eq(mine, theirs) || eq(theirs, base)) return mine;
  if (eq(mine, base)) return theirs;
  if (isList(mine) || isList(theirs)) return list((isList(base) ? base : []) as Item[], (mine ?? []) as unknown as Item[], (theirs ?? []) as unknown as Item[]) as unknown as T;
  if (mine && theirs && typeof mine === 'object' && typeof theirs === 'object' && !Array.isArray(mine) && !Array.isArray(theirs)) {
    const out: Record<string, unknown> = {}, b = (base ?? {}) as Record<string, unknown>, m = mine as Record<string, unknown>, t = theirs as Record<string, unknown>;
    for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) { const v = merge(b[k], m[k], t[k]); if (v !== undefined) out[k] = v; }
    return out as T;
  }
  return mine;   // Both changed the same small thing: the one in the person's hands stays.
}
function list(base: Item[], mine: Item[], theirs: Item[]): Item[] {
  const B = new Map(base.map((x) => [x.id, x])), M = new Map(mine.map((x) => [x.id, x])), T = new Map(theirs.map((x) => [x.id, x])), out: Item[] = [];
  for (const x of mine) { const t = T.get(x.id), b = B.get(x.id); if (t) out.push(merge(b, x, t)); else if (!b || !eq(x, b)) out.push(x); }   // gone there, untouched here: gone
  theirs.forEach((x, i) => {
    if (M.has(x.id)) return; const b = B.get(x.id); if (b && eq(x, b)) return;   // removed here, untouched there: stays removed
    let at = -1; for (let j = i - 1; j >= 0 && at < 0; j--) at = out.findIndex((y) => y.id === theirs[j].id);
    out.splice(at < 0 ? (i === 0 ? 0 : out.length) : at + 1, 0, x);
  });
  return out;
}
