// Checks the templates in templates/*.json and writes what the app loads: src/templates/made/<language>.json (names and descriptions,
// in each language) and src/templates/made/<language>-<group>.json (the whole of each).
//   deno run -A templates.ts              check all and write
//   deno run -A templates.ts one-page …   only check these
//   deno run -A templates.ts --draft      write the ones that are right, while others are still being written
export const groups = ['start', 'understand', 'remember', 'skill', 'language', 'exam', 'make'] as const;
const LANGS = ['en', 'ru', 'uz'] as const, here = new URL('.', import.meta.url), dir = new URL('templates/', here);
const TOOLS = new Set('cards table order steps voice explain twins argue timeline sketch label gaps heart dictation shadow build numbers spot mysteps log routine map'.split(' '));
const MOVES = new Set('practise close mixed mistakes rehearse explain first page'.split(' '));
type Any = Record<string, any>;
const isText = (x: any): x is Record<string, string> => !!x && typeof x === 'object' && !Array.isArray(x) && 'en' in x;
export function wrong(x: Any, ids?: Set<string>): string[] {
  const bad: string[] = [], no = (ok: unknown, says: string) => { if (!ok) bad.push(says); };
  const walk = (v: any, at: string) => {
    if (isText(v)) { for (const l of LANGS) no(typeof v[l] === 'string' && v[l].trim() && v[l] === v[l].trim(), `${at}: ${l} is missing or has loose spaces`); no(Object.keys(v).length === 3, `${at}: only en, ru, uz`); if (/[а-яё]/i.test(v.uz + v.en)) bad.push(`${at}: Cyrillic in en or uz`); if (!/[а-яё]/i.test(v.ru ?? '') && /[a-z]{3}/i.test(v.ru ?? '')) bad.push(`${at}: ru isn’t Russian`); if (/\bo'|g'|o’|g’/i.test(v.uz ?? '')) bad.push(`${at}: uz needs o‘ and g‘`); for (const l of LANGS) if (/ [–—] |!|\p{Extended_Pictographic}/u.test(v[l] ?? '')) bad.push(`${at}.${l}: a dash, an exclamation mark or an emoji`); return; }
    if (Array.isArray(v)) return v.forEach((y, i) => walk(y, `${at}[${i}]`)); if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) walk(y, `${at}.${k}`);
  };
  walk(x, x.id ?? '?');
  no(/^[a-z][a-z-]+$/.test(x.id ?? ''), 'id'); no(groups.includes(x.group), 'group'); no(x.minutes >= 10 && x.minutes <= 60, 'minutes 10 to 60');
  for (const k of ['name', 'what', 'when', 'length', 'trap', 'signs']) no(isText(x[k]), `${k} is missing`);
  for (const l of LANGS) { no((x.what?.[l] ?? '').length <= (l === 'en' ? 170 : 200), `what.${l} is too long`); no((x.name?.[l] ?? '').length <= 42, `name.${l} is too long`); }
  no(x.for?.length === 4 && x.for.every(isText), 'for: exactly 4'); no(x.stages?.length >= 3 && x.stages.length <= 5, 'stages: 3 to 5'); no(x.pages?.length >= 6 && x.pages.length <= 9, 'pages: 6 to 9');
  for (const [i, s] of (x.stages ?? []).entries()) {
    const u = s.until ?? {}; no(isText(s.name) && isText(s.do), `stage ${i}: name and do`); no(s.day?.length >= 1 && s.day.length <= 3 && s.day.every((d: Any) => isText(d.do) && (!d.to || MOVES.has(d.to))), `stage ${i}: day`);
    no(u.by === 'pages' || u.by === 'clean' || ((u.by === 'ideas' || u.by === 'days') && u.n > 0) || (u.by === 'level' && ['recalled', 'used', 'explained'].includes(u.level) && u.share > 0 && u.share <= 1) || (u.by === 'tries' && ['recall', 'use', 'explain'].includes(u.kind) && u.n > 0) || (u.by === 'runs' && u.n > 0 && u.score > 0 && u.score <= 1), `stage ${i}: until`);
    no((x.pages ?? []).some((p: Any) => p.stage === i), `stage ${i} has no page`);
  }
  for (const [i, p] of (x.pages ?? []).entries()) {
    no(p.stage >= 0 && p.stage < (x.stages?.length ?? 0), `page ${i}: stage`); if (p.chapters) { no(p.or?.length >= 1 && p.or.every(isText), `page ${i}: or`); continue; }
    no(isText(p.title) && p.put?.length, `page ${i}: title and put`);
    for (const q of p.put ?? []) { if (isText(q) || isText(q.todo)) continue; no(TOOLS.has(q.tool), `page ${i}: tool ${q.tool}`); const d = q.data ?? {};
      if (q.tool === 'table') no(d.head?.length >= 2 && d.head.length <= 5 && d.head.every(isText) && d.rows?.length && d.rows.every((r: unknown[]) => r.length === d.head.length), `page ${i}: table`);
      if (q.tool === 'order') no(d.items?.length >= 3, `page ${i}: order`); if (q.tool === 'routine') no(isText(d.title) && d.steps?.length >= 2 && d.steps.every((s: Any) => isText(s.do) && s.minutes > 0), `page ${i}: routine`);
      if (q.tool === 'log') no(isText(d.title) && isText(d.aim) && Array.isArray(d.rows), `page ${i}: log`); if (q.tool === 'cards') no(d.cards?.length, `page ${i}: cards`); if (q.tool === 'steps') no(d.steps?.length >= 2, `page ${i}: steps`); }
  }
  no((x.pages ?? []).filter((p: Any) => p.chapters).length <= 1, 'one chapters page at most'); no(x.next?.length >= 1 && x.next.length <= 3 && !x.next.includes(x.id) && (!ids || x.next.every((n: string) => ids.has(n))), `next: ${x.next}`);
  return bad;
}
if (import.meta.main) {
  const files = [...Deno.readDirSync(dir)].filter((f) => f.name.endsWith('.json') && f.name !== 'order.json').map((f) => f.name.slice(0, -5)), draft = Deno.args[0] === '--draft', some = Deno.args.length && !draft, pick = some ? Deno.args : files; let all: Any[] = pick.flatMap((f) => { try { return [{ ...JSON.parse(Deno.readTextFileSync(new URL(`${f}.json`, dir))), file: f }]; } catch (e) { if (draft) return []; throw e; } });
  if (draft) { all = all.filter(({ file: _, ...x }) => !wrong(x).length); const have = new Set(all.map((x) => x.id)); all.forEach((x) => { x.next = x.next.filter((n: string) => have.has(n)); }); }
  let bad = 0; for (const { file, ...x } of all) { const w = [...(x.id === file ? [] : ['the file has another name']), ...wrong(x, some || draft ? undefined : new Set(files))]; bad += w.length; if (w.length) console.log(`${file}\n  ${w.join('\n  ')}`); }
  if (draft) bad = 0;
  console.log(`${all.length} templates, ${bad} things to put right.`); if (bad) Deno.exit(1);
  if (!some) {
    const order = JSON.parse(Deno.readTextFileSync(new URL('order.json', dir))) as string[], sorted = order.map((i) => all.find((x) => x.id === i)).filter(Boolean) as Any[]; if (sorted.length !== all.length) throw new Error(`order.json and the files differ: ${files.filter((f) => !order.includes(f))}`);
    const said = (v: any, l: string): any => (isText(v) ? v[l] : Array.isArray(v) ? v.map((y) => said(y, l)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, said(y, l)])) : v), out = new URL('src/templates/made/', here); Deno.mkdirSync(out, { recursive: true });
    for (const l of LANGS) for (const g of groups) Deno.writeTextFileSync(new URL(`${l}-${g}.json`, out), `${JSON.stringify(sorted.filter((x) => x.group === g).map(({ file: _, ...x }) => said(x, l)))}\n`);
    for (const l of LANGS) Deno.writeTextFileSync(new URL(`${l}.json`, out), `${JSON.stringify(sorted.map((x) => said({ id: x.id, group: x.group, minutes: x.minutes, length: x.length, name: x.name, what: x.what, when: x.when, for: x.for, next: x.next }, l)))}\n`);
    console.log('Written to src/templates/made.');
  }
}
