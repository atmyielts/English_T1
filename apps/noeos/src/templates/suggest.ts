// Which templates to offer, by plain rules: what somebody typed, how many days are left, and what they have just finished.
// Offering is all it does. Nothing is chosen for anybody, and what was turned down stays away.
import { DAY } from '../learn.ts';
type Kind = [RegExp, string[]];
const kinds: Kind[] = [
  [/(three|two|few|several|\b[23]\b) exams|экзамены|imtihonlar|session|сесси/i, ['several-exams', 'exam-backwards', 'two-weeks']],
  [/\boral\b|spoken exam|устн|og‘zaki|viva\b/i, ['spoken-exam', 'word-for-word', 'exam-backwards']],
  [/essay|эссе|сочинен|esse\b|insho/i, ['written-answers', 'own-question', 'copy-a-master']],
  [/thesis|dissert|research|диплом|курсов|исследов|tadqiqot|bitiruv/i, ['own-question', 'big-book', 'hard-text']],
  [/exam|\bsat\b|ielts|toefl|\btest\b|\bdtm\b|\bgre\b|gmat|olymp|экзам|олимп|\bегэ\b|\bогэ\b|imtihon|olimpiada|sertifikat|licen[cs]e|certificat/i, ['exam-backwards', 'past-papers', 'error-log']],
  [/alphabet|hangul|\bkanji\b|hiragana|notation|азбук|алфавит|иероглиф|\bноты\b|alifbo|\bnota\b|morse|braille/i, ['new-signs', 'big-list', 'thirty-days']],
  [/vocabular|terminolog|\bterms\b|\bwords\b|слова|лексик|термин|so‘zlar|lug‘at|atama/i, ['words-of-a-field', 'big-list', 'long-memory']],
  [/language|turkish|english|korean|spanish|german|arabic|french|chinese|japanese|italian|russian|uzbek|язык|английск|турецк|корейск|немецк|испанск|арабск|французск|китайск|японск|\btili\b|ingliz|\bturk|koreys|nemis|arab|fransuz|xitoy|yapon|ispan/i, ['any-language', 'listen-first', 'speak-early']],
  [/speech|present|pitch|public speaking|debate|interview|выступл|презентац|собеседован|доклад|дебат|nutq|taqdimot|suhbat|chiqish/i, ['in-front-of-people', 'watch-yourself', 'word-for-word']],
  [/poem|by heart|quran|qur.?on|\bкоран\b|стих|наизуст|she.?r\b|yoddan|lyrics|\bprayer/i, ['word-for-word', 'long-memory', 'blank-page']],
  [/guitar|piano|violin|\bsing|drum|music|dance|chess|football|tennis|swim|draw|paint|callig|гитар|пианино|скрипк|пени|музык|танц|шахмат|футбол|теннис|плав|рисов|gitara|musiqa|raqs|shaxmat|futbol|suzish|rasm|ashula|typing/i, ['one-small-skill', 'slow-then-fast', 'copy-a-master']],
  [/program|\bcode|python|javascript|\bapp\b|website|build|\bmake\b|\bcook|\bsew|design|программ|\bкод|сайт|приложен|готов|шить|дизайн|dastur|sayt|ilova|yasash|pishir|tikish|dizayn/i, ['build-one-thing', 'copy-a-master', 'break-it']],
  [/math|algebra|geometr|calculus|physic|statistic|logic|матем|алгебр|геометр|физик|статистик|логик|matematika|fizika|mantiq/i, ['why-ladder', 'mixed-practice', 'error-log']],
  [/anatom|biolog|bones|\bheart\b|\bbody\b|botan|geograph|\bmap\b|анатом|биолог|кости|сердц|\bтел[ао]\b|географ|botanika|geografiya|suyak|yurak|tana\b/i, ['parts-of-a-thing', 'tell-apart', 'long-memory']],
  [/histor|\bwar\b|centur|revolution|истори|войн|\bвек|tarix|urush|\basr/i, ['in-order', 'from-cases', 'teach-back']],
  [/\blaw\b|legal|medicin|diagnos|market|manage|business|econom|psycholog|прав[ао]|закон|медицин|маркетинг|менедж|бизнес|эконом|психолог|huquq|qonun|tibbiyot|marketing|menej|biznes|iqtisod|psixolog/i, ['from-cases', 'tell-apart', 'words-of-a-field']],
  [/video|lecture|course|youtube|видео|лекци|курс|ma.?ruza|\bkurs/i, ['video-course', 'own-course', 'choose-teachers']],
  [/philosoph|\bpaper\b|article|philosof|философ|статья|falsafa|maqola/i, ['hard-text', 'break-it', 'teach-back']],
  [/book|read|книг|чита|kitob|o‘qish/i, ['big-book', 'teach-back', 'one-page']],
  [/\bjob\b|\bwork\b|career|excel|работ|профес|\bish\b|kasb/i, ['on-the-job', 'build-one-thing', 'words-of-a-field']],
];
// In JavaScript \b knows only Latin letters, so the edge of a word is said here for every alphabet.
const EDGE = '(?:(?<![\\p{L}\\d])(?=[\\p{L}\\d])|(?<=[\\p{L}\\d])(?![\\p{L}\\d]))', all = kinds.map(([r, x]) => [new RegExp(r.source.replaceAll('\\b', EDGE), 'iu'), x] as const);
const any = ['first-hour', 'map-first', 'from-the-ground'];
/** Three that fit what was typed and the days that are left, best first. */
export function fitting(title: string, days: number | undefined, have: string[]): string[] {
  const s = title.replace(/[ʻʼ'’`]/g, '‘'), by = all.find(([r]) => r.test(s))?.[1] ?? any, soon = days === undefined || days < 0 ? [] : days <= 4 ? ['last-three-days'] : days <= 16 ? ['two-weeks'] : days <= 200 ? ['exam-backwards'] : [];
  return [...new Set([...soon, ...by, ...any])].filter((x) => have.includes(x)).slice(0, 3);
}
type Look = { id: string; title: string; due?: number; made: number; demo?: boolean; example?: boolean; plan?: { from: string }; over?: boolean; next?: string[] };
export type Offer = { space?: string; title?: string; template: string; why: 'days' | 'done' | 'idle' };
export const keyOf = (o: Offer) => `${o.space ?? ''}/${o.template}`;
/** One reminder for the desk, or none: a day that is near and a plan that isn't made for it, or a plan that is finished. */
export function remind(spaces: Look[], now: number, no: string[], have: string[]): Offer | undefined {
  const mine = spaces.filter((s) => !s.demo && !s.example), all: Offer[] = [];
  for (const s of [...mine].sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))) { const d = s.due === undefined ? undefined : Math.ceil((s.due - now) / DAY); if (d === undefined || d < 0 || d > 16) continue; const x = d <= 4 ? 'last-three-days' : 'two-weeks'; if (s.plan?.from !== x) all.push({ space: s.id, title: s.title, template: x, why: 'days' }); }
  for (const s of mine) if (s.over) for (const x of (s.next?.length ? s.next : fitting(s.title, undefined, have)).slice(0, 1)) all.push({ space: s.id, title: s.title, template: x, why: 'done' });
  return all.find((o) => have.includes(o.template) && !no.includes(keyOf(o)));
}
