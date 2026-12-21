// The rules of English as code: word forms, the twelve tenses, questions, passive, conditionals, reported speech.
// Everything a learner reads in a made sentence comes from here, so each rule is tested against a table of known forms.

// ── Verbs ────────────────────────────────────────────────────────────────
// base, past, past participle. A slash gives forms that are both right; the first is the one we show (British).
const RAW = `beat beat beaten|become became become|begin began begun|bend bent bent|bet bet bet|bite bit bitten|bleed bled bled|blow blew blown|break broke broken|bring brought brought|build built built|burn burnt/burned burnt/burned|buy bought bought|catch caught caught|choose chose chosen|cling clung clung|come came come|cost cost cost|creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|dream dreamt/dreamed dreamt/dreamed|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|fly flew flown|forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got got/gotten|give gave given|go went gone|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|kneel knelt/kneeled knelt/kneeled|know knew known|lay laid laid|lead led led|learn learnt/learned learnt/learned|leave left left|lend lent lent|let let let|lie lay lain|light lit/lighted lit/lighted|lose lost lost|make made made|mean meant meant|meet met met|overtake overtook overtaken|pay paid paid|put put put|quit quit quit|read read read|rebuild rebuilt rebuilt|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|seek sought sought|sell sold sold|send sent sent|set set set|sew sewed sewn/sewed|shake shook shaken|shine shone shone|shoot shot shot|show showed shown/showed|shrink shrank shrunk|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|slide slid slid|smell smelt/smelled smelt/smelled|speak spoke spoken|spell spelt/spelled spelt/spelled|spend spent spent|spill spilt/spilled spilt/spilled|spin spun spun|spit spat spat|split split split|spoil spoilt/spoiled spoilt/spoiled|spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen|stick stuck stuck|sting stung stung|strike struck struck|swear swore sworn|sweep swept swept|swell swelled swollen/swelled|swim swam swum|swing swung swung|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|understand understood understood|undo undid undone|upset upset upset|wake woke woken|wear wore worn|weep wept wept|win won won|wind wound wound|withdraw withdrew withdrawn|write wrote written`;
export const irregular: Record<string, { past: string[]; done: string[] }> = Object.fromEntries(RAW.split('|').map((l) => { const [b, p, d] = l.split(' '); return [b, { past: p.split('/'), done: d.split('/') }]; }));

const vowel = 'aeiou';
/** Longer verbs whose last syllable is stressed, so the last letter doubles: prefer → preferred. */
const stressedEnd = new Set(['admit', 'begin', 'commit', 'control', 'forget', 'occur', 'permit', 'prefer', 'refer', 'regret', 'submit', 'transfer', 'upset', 'forbid', 'patrol', 'equip', 'rebel']);
/** British spelling doubles these although the end is not stressed. */
const britishL = new Set(['travel', 'cancel', 'label', 'model', 'quarrel', 'signal', 'fuel', 'dial']);
const doubles = (w: string) => stressedEnd.has(w) || britishL.has(w) || (/^(?:[^aeiou]*|[^aeiou]*qu)[aeiou][bdfgklmnprtvz]$/.test(w));
export const third = (v: string): string => { const [w, ...r] = v.split(' '), s = w === 'be' ? 'is' : w === 'have' ? 'has' : w === 'quiz' ? 'quizzes' : /(s|x|z|ch|sh|o)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`; return [s, ...r].join(' '); };
export const ing = (v: string): string => { const [w, ...r] = v.split(' '), s = w === 'be' ? 'being' : /ie$/.test(w) ? `${w.slice(0, -2)}ying` : /(ee|oe|ye)$/.test(w) ? `${w}ing` : /e$/.test(w) ? `${w.slice(0, -1)}ing` : /ic$/.test(w) ? `${w}king` : doubles(w) ? `${w + w.at(-1)}ing` : `${w}ing`; return [s, ...r].join(' '); };
/** The regular ending, whether the verb takes it or not: it is also the mistake people make with irregular verbs. */
export const ed = (w: string): string => (/e$/.test(w) ? `${w}d` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ied` : /ic$/.test(w) ? `${w}ked` : doubles(w) ? `${w + w.at(-1)}ed` : `${w}ed`);
const form = (v: string, k: 'past' | 'done'): string[] => { const [w, ...r] = v.split(' '); return (w === 'be' ? (k === 'past' ? ['was', 'were'] : ['been']) : irregular[w]?.[k] ?? [ed(w)]).map((x) => [x, ...r].join(' ')); };
export const pasts = (v: string) => form(v, 'past');
export const participles = (v: string) => form(v, 'done');
export const past = (v: string) => pasts(v)[0];
export const participle = (v: string) => participles(v)[0];

// ── Nouns, articles, comparing ───────────────────────────────────────────
const odd: Record<string, string> = { man: 'men', woman: 'women', child: 'children', person: 'people', foot: 'feet', tooth: 'teeth', goose: 'geese', mouse: 'mice', ox: 'oxen', sheep: 'sheep', fish: 'fish', deer: 'deer', series: 'series', leaf: 'leaves', knife: 'knives', life: 'lives', wife: 'wives', half: 'halves', shelf: 'shelves', wolf: 'wolves', thief: 'thieves', loaf: 'loaves', calf: 'calves', potato: 'potatoes', tomato: 'tomatoes', hero: 'heroes', echo: 'echoes', quiz: 'quizzes', stomach: 'stomachs', crisis: 'crises', analysis: 'analyses', basis: 'bases', phenomenon: 'phenomena', criterion: 'criteria' };
export const plural = (n: string): string => { const at = n.lastIndexOf(' ') + 1, w = n.slice(at), s = odd[w] ?? (/(s|x|z|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`); return n.slice(0, at) + s; };
/** a or an goes by the first sound, not the first letter: an hour, a university, an MP, an 8-hour day. */
export const article = (next: string): 'a' | 'an' => {
  const w = next.trim().split(/[\s]/)[0];
  if (/^\d/.test(w)) return /^(8|11(?!\d)|18(?!\d))/.test(w) ? 'an' : 'a';
  if (/^[A-Z]{2,5}s?$/.test(w) || /^[A-Za-z]-/.test(w) || /^[A-Z]$/.test(w)) return /^[AEFHILMNORSX]/i.test(w) ? 'an' : 'a';
  const l = w.toLowerCase();
  if (/^(hour|honest|honour|honor|heir)/.test(l)) return 'an';
  if (/^(univers|uniform|union|unique|unit(?!en)|unicorn|unif|use|usu|uti|ukr|ubiq|euro|eu|one$|one-|once)/.test(l)) return 'a';
  return vowel.includes(l[0]) ? 'an' : 'a';
};
export const withArticle = (n: string) => `${article(n)} ${n}`;
const compared: Record<string, [string, string]> = { good: ['better', 'best'], bad: ['worse', 'worst'], far: ['further', 'furthest'], little: ['less', 'least'], much: ['more', 'most'], many: ['more', 'most'] };
/** Two-syllable words that go both ways: cleverer and more clever. */
const bothWays = new Set(['clever', 'narrow', 'quiet', 'simple', 'gentle', 'common', 'polite', 'friendly', 'stupid', 'shallow', 'lively', 'lovely', 'lonely']);
const longOnly = new Set(['tired', 'bored', 'fun', 'real', 'right', 'wrong', 'ill', 'pleased', 'scared']);
const beats = (w: string) => (w.replace(/e$/, '').match(/[aeiouy]+/g)?.length ?? 1) + (/[^aeiouy]le$/.test(w) ? 1 : 0);
const stem = (w: string, end: 'er' | 'est') => (/e$/.test(w) ? w + end.slice(1) : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}i${end}` : /^[^aeiou]*[aeiou][bdgmnpt]$/.test(w) ? w + w.at(-1) + end : w + end);
const short = (w: string) => !longOnly.has(w) && (beats(w) === 1 || (beats(w) === 2 && /[^aeiou]y$/.test(w)) || bothWays.has(w));
export const comparatives = (w: string): string[] => (w === 'far' ? ['further', 'farther'] : compared[w] ? [compared[w][0]] : [...(short(w) ? [stem(w, 'er')] : []), ...(!short(w) || bothWays.has(w) ? [`more ${w}`] : [])]);
export const superlatives = (w: string): string[] => (w === 'far' ? ['furthest', 'farthest'] : compared[w] ? [compared[w][1]] : [...(short(w) ? [stem(w, 'est')] : []), ...(!short(w) || bothWays.has(w) ? [`most ${w}`] : [])]);
export const comparative = (w: string) => comparatives(w)[0];
export const superlative = (w: string) => superlatives(w)[0];
/** The form a learner makes by putting -er on everything. */
export const wrongEr = (w: string) => (/e$/.test(w) ? `${w}r` : `${w}er`);

// ── People ───────────────────────────────────────────────────────────────
export type Me = 'I' | 'you' | 'he' | 'she' | 'it' | 'we' | 'they';
export type Who = { text: string; as: Me };
export const me = (as: Me): Who => ({ text: as, as });
export const objectOf: Record<Me, string> = { I: 'me', you: 'you', he: 'him', she: 'her', it: 'it', we: 'us', they: 'them' };
export const ownOf: Record<Me, string> = { I: 'my', you: 'your', he: 'his', she: 'her', it: 'its', we: 'our', they: 'their' };
const single = (as: Me) => as === 'he' || as === 'she' || as === 'it';
const beNow = (as: Me) => (as === 'I' ? 'am' : single(as) ? 'is' : 'are');
const beThen = (as: Me) => (as === 'I' || single(as) ? 'was' : 'were');

// ── Tenses ───────────────────────────────────────────────────────────────
export const tenses = ['present simple', 'present continuous', 'present perfect', 'present perfect continuous', 'past simple', 'past continuous', 'past perfect', 'past perfect continuous', 'future simple', 'future continuous', 'future perfect', 'future perfect continuous'] as const;
export type Tense = (typeof tenses)[number];
export type Form = 'positive' | 'negative' | 'question';
export type Act = { who: Who; verb: string; rest?: string; tense: Tense; form?: Form; passive?: boolean; /** can, must, should: takes the place of the tense */ modal?: string; /** A word between the helping verb and the main verb: never, just, already */ mid?: string; /** Which past or participle to use when two are right */ alt?: number };
/** The helping verbs and the main verb, before they are put into a sentence. `aux` is missing when the tense needs do, does or did. */
function chain({ who: { as }, verb, tense, passive, modal, alt = 0 }: Act): { aux?: string; main: string; bare: string } {
  const at = (l: string[]) => l[alt] ?? l[0], [w, ...tail] = verb.split(' '), end = (l: string[]) => [...l, ...tail].join(' ');
  let seq = passive ? ['be', at(participles(w))] : [w];
  if (/continuous$/.test(tense)) seq = ['be', ing(seq[0]), ...seq.slice(1)];
  if (/perfect/.test(tense)) seq = ['have', at(participles(seq[0])), ...seq.slice(1)];
  if (modal) return { aux: modal, main: end(seq), bare: verb };
  if (tense.startsWith('future')) return { aux: 'will', main: end(seq), bare: verb };
  const now = tense.startsWith('present'), f = seq[0], fin = f === 'be' ? (now ? beNow(as) : beThen(as)) : now ? (single(as) ? third(f) : f) : at(pasts(f));
  return seq.length > 1 || w === 'be' ? { aux: fin, main: end(seq.slice(1)), bare: verb } : { main: end([fin]), bare: verb };
}
const doFor = (as: Me, tense: Tense) => (tense === 'past simple' ? 'did' : single(as) ? 'does' : 'do');
const join = (...p: (string | undefined)[]) => p.filter(Boolean).join(' ');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The verb part alone: "has not finished", "is reading". */
export function verbPart(a: Act): string {
  const c = chain(a), neg = a.form === 'negative';
  if (!c.aux && neg) return join(doFor(a.who.as, a.tense), 'not', a.mid, c.bare);
  return join(c.aux, neg && c.aux ? 'not' : undefined, a.mid, c.main).replace(/^can not\b/, 'cannot');
}
/** A whole sentence in the long form, without contractions: "She has not finished the report." */
export function sentence(a: Act): string {
  const c = chain(a);
  if (a.form === 'question') return `${cap(join(c.aux ?? doFor(a.who.as, a.tense), a.who.text, a.mid, c.aux ? c.main : c.bare, a.rest))}?`;
  return `${cap(join(a.who.text, verbPart(a), a.rest))}.`;
}
/** A question with a question word. Without `who` the question word is the doer: "Who called you?" */
export function whQuestion(wh: string, a: Act, doer = false): string {
  if (doer) return `${cap(join(wh, verbPart({ ...a, who: me('it') }), a.rest))}?`;
  const q = sentence({ ...a, form: 'question' }); return `${cap(wh)} ${a.who.as === 'I' && /^I\b/.test(q) ? q : q.charAt(0).toLowerCase() + q.slice(1)}`;
}
export function shortAnswer(a: Act, yes: boolean): string { const c = chain(a), x = c.aux ?? doFor(a.who.as, a.tense), s = a.who.as === 'I' ? 'I' : a.who.as; return yes ? `Yes, ${s} ${x}.` : `No, ${s} ${x} not.`.replace('can not', 'cannot'); }

// ── Contractions ─────────────────────────────────────────────────────────
const everyWay = (s: string, re: RegExp, to: (m: RegExpExecArray) => string, from = 0): string[] => { const r = new RegExp(re.source, 'g'); r.lastIndex = from; const m = r.exec(s); if (!m) return [s]; const n = to(m), at = m.index; return [...everyWay(s, re, to, at + m[0].length), ...everyWay(s.slice(0, at) + n + s.slice(at + m[0].length), re, to, at + n.length)]; };
const helpers = 'not|never|just|already|always|ever|often|really|probably|been|had';
const doneWords = [...new Set(Object.values(irregular).flatMap((x) => x.done))].join('|');
const after = `(?= (?:${helpers}|${doneWords}|\\w+ed)\\b)`;
/** Every right way to write the same sentence with and without contractions, the long form first. */
export function versions(s: string): string[] {
  let out = [s]; const go = (re: RegExp, to: (m: RegExpExecArray) => string) => { out = [...new Set(out.flatMap((x) => everyWay(x, re, to)))].slice(0, 400); };
  go(/\b(is|are|was|were|do|does|did|have|has|had|would|could|should|must|need|might|Is|Are|Was|Were|Do|Does|Did|Have|Has|Had|Would|Could|Should) not\b/, (m) => `${m[1]}n't`);
  go(/\bwill not\b/, () => "won't"); go(/\bcan ?not\b/, () => "can't");
  go(/\bI am(?= \w)/, () => "I'm"); go(/\b(you|we|they|You|We|They) are(?= \w)/, (m) => `${m[1]}'re`);
  go(/\b(he|she|it|that|there|who|what|where|how|He|She|It|That|There|Who|What|Where|How|[A-Z][a-z]{2,}) is(?= \w)/, (m) => (/^(Yes|This|His)$/.test(m[1]) ? m[0] : `${m[1]}'s`));
  go(new RegExp(`\\b(I|you|we|they|You|We|They) have${after}`), (m) => `${m[1]}'ve`);
  go(new RegExp(`\\b(he|she|it|that|there|who|what|He|She|It|That|There|Who|What|[A-Z][a-z]{2,}) has${after}`), (m) => (/^(This|His)$/.test(m[1]) ? m[0] : `${m[1]}'s`));
  go(new RegExp(`\\b(I|you|we|they|he|she|it|You|We|They|He|She|It) had${after}`), (m) => `${m[1]}'d`);
  go(/\b(I|you|we|they|he|she|it|there|You|We|They|He|She|It|There) will(?= \w)(?! not)/, (m) => `${m[1]}'ll`);
  go(/\b(I|you|we|they|he|she|it|You|We|They|He|She|It) would(?= \w)/, (m) => `${m[1]}'d`);
  go(/\b(could|should|would|must|might) have(?= \w)/, (m) => `${m[1]}'ve`);
  return out;
}
/** The way people write it to a friend: "isn't", "don't", but nothing stacked. */
export const natural = (s: string) => s.replace(/\bwill not\b/g, "won't").replace(/\bcan ?not\b/g, "can't").replace(/\bI am not\b/g, "I'm not").replace(/\b(is|are|was|were|do|does|did|have|has|had|would|could|should) not\b/gi, "$1n't");
/** All right ways to say one act: both spellings of the verb, every contraction. */
export const allWays = (a: Act): string[] => [...new Set([0, 1].flatMap((alt) => versions(sentence({ ...a, alt }))))];

// ── Conditionals ─────────────────────────────────────────────────────────
export type Half = { who: Who; verb: string; rest?: string; not?: boolean };
/** 0 always true, 1 possible, 2 imagined now, 3 too late to change. */
export function conditional(n: 0 | 1 | 2 | 3, a: Half, b: Half): { ifVerb: string; mainVerb: string; text: string; accept: string[] } {
  const f = (h: Half): Form => (h.not ? 'negative' : 'positive'), A: Act = { ...a, form: f(a), tense: n < 2 ? 'present simple' : n === 2 ? 'past simple' : 'past perfect' };
  const B: Act = { ...b, form: f(b), tense: n === 0 ? 'present simple' : n === 1 ? 'future simple' : n === 2 ? 'present simple' : 'present perfect', modal: n > 1 ? 'would' : undefined };
  const ifVerb = verbPart(A).replace(n === 2 && a.verb.split(' ')[0] === 'be' ? /^was\b/ : /^$/, 'were'), mainVerb = verbPart(B), one = join(a.who.text, ifVerb, a.rest), two = join(b.who.text, mainVerb, b.rest), was = ifVerb !== verbPart(A) ? [join(a.who.text, verbPart(A), a.rest)] : [];
  const all = [one, ...was].flatMap((x) => [`If ${x}, ${two}.`, `${cap(two)} if ${x}.`]);
  return { ifVerb, mainVerb, text: all[0], accept: [...new Set(all.flatMap(versions))] };
}

// ── Reported speech ──────────────────────────────────────────────────────
export const backshift: Record<Tense, Tense> = { 'present simple': 'past simple', 'present continuous': 'past continuous', 'present perfect': 'past perfect', 'present perfect continuous': 'past perfect continuous', 'past simple': 'past perfect', 'past continuous': 'past perfect continuous', 'past perfect': 'past perfect', 'past perfect continuous': 'past perfect continuous', 'future simple': 'future simple', 'future continuous': 'future continuous', 'future perfect': 'future perfect', 'future perfect continuous': 'future perfect continuous' };
export const backModal: Record<string, string> = { can: 'could', will: 'would', may: 'might', must: 'had to' };
/** The day moves with the story. The first is the one we show. */
export const movedTime: Record<string, string[]> = { today: ['that day'], tonight: ['that night'], tomorrow: ['the next day', 'the following day'], yesterday: ['the day before', 'the previous day'], now: ['then'], here: ['there'], 'this week': ['that week'], 'next week': ['the following week', 'the next week'], 'last week': ['the week before', 'the previous week'] };
/** What the speaker said about themselves, told later by somebody else. */
export function reportedAct(a: Act, speaker: Me): Act { const will = a.tense.startsWith('future'); return { ...a, who: me(speaker), tense: will || a.modal ? 'present simple' : backshift[a.tense], modal: will ? 'would' : a.modal ? backModal[a.modal] ?? a.modal : undefined, form: a.form === 'question' ? 'positive' : a.form }; }

// ── Verbs with a small word ──────────────────────────────────────────────
/** `split`: the object may stand in the middle, and a pronoun must. */
export type Phrasal = { verb: string; bit: string; split: boolean; means: string };
export const phrasals: Phrasal[] = ([['turn', 'on', 1, 'start a machine or a light'], ['turn', 'off', 1, 'stop a machine or a light'], ['turn', 'down', 1, 'make quieter, or refuse'], ['put', 'on', 1, 'start wearing'], ['take', 'off', 1, 'stop wearing'], ['pick', 'up', 1, 'lift from the ground, or collect'], ['throw', 'away', 1, 'put in the rubbish'], ['give', 'back', 1, 'return'], ['give', 'up', 1, 'stop doing a habit'], ['fill', 'in', 1, 'write in a form'], ['look', 'up', 1, 'find in a dictionary or list'], ['write', 'down', 1, 'put on paper'], ['wake', 'up', 1, 'stop sleep'], ['call', 'back', 1, 'phone again'], ['try', 'on', 1, 'put on to see if it fits'], ['put', 'off', 1, 'move to a later time'], ['look', 'after', 0, 'take care of'], ['look', 'for', 0, 'try to find'], ['look', 'at', 0, 'turn your eyes to'], ['run', 'into', 0, 'meet by chance'], ['get', 'on', 0, 'enter a bus or train'], ['get', 'off', 0, 'leave a bus or train'], ['wait', 'for', 0, 'stay until something comes'], ['deal', 'with', 0, 'do what a problem needs']] as [string, string, 0 | 1, string][]).map(([verb, bit, split, means]) => ({ verb, bit, split: !!split, means }));
export const withObject = (p: Phrasal, noun: string): string[] => [`${p.verb} ${p.bit} ${noun}`, ...(p.split ? [`${p.verb} ${noun} ${p.bit}`] : [])];
export const withPronoun = (p: Phrasal, pro: string): string => (p.split ? `${p.verb} ${pro} ${p.bit}` : `${p.verb} ${p.bit} ${pro}`);

// ── Numbers as words (British: "a hundred and five") ─────────────────────
const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const inWords = (n: number): string => (n < 20 ? small[n] : n < 100 ? tens[Math.floor(n / 10)] + (n % 10 ? `-${small[n % 10]}` : '') : n < 1000 ? `${small[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${inWords(n % 100)}` : ''}` : `${inWords(Math.floor(n / 1000))} thousand${n % 1000 ? (n % 1000 < 100 ? ' and ' : ' ') + inWords(n % 1000) : ''}`);
const firsts: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth' };
export const ordinal = (n: number): string => (firsts[n] ?? (n < 20 ? `${small[n]}th` : n % 10 ? `${tens[Math.floor(n / 10)]}-${ordinal(n % 10)}` : `${tens[n / 10].slice(0, -1)}ieth`));
export const nth = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
