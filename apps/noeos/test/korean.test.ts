import { check } from '../src/engine/check.ts';
import { seeded } from '../src/engine/types.ts';
import { clock, count, diagnose, formal, join, joined, letters, month, native, particle, polite, roman, said, shortNot, sino, split, wrongParticle, type Joined, type Particle } from '../src/engine/korean.ts';
import { ko } from '../src/kinds/ko.ts';
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const rows = (s: string) => s.trim().split('\n').map((l) => l.trim().split(/\s*\|\s*/));

Deno.test('blocks come apart and go back together, all 11,172 of them', () => {
  is(split('한'), ['ㅎ', 'ㅏ', 'ㄴ']); is(split('가'), ['ㄱ', 'ㅏ', '']); is(split('뷁'), ['ㅂ', 'ㅞ', 'ㄺ']); is(letters('한국'), ['ㅎ', 'ㅏ', 'ㄴ', 'ㄱ', 'ㅜ', 'ㄱ']); is(join('ㄱ', 'ㅏ', 'ㅇ'), '강'); is(split('a'), null);
  for (let c = 0xac00; c <= 0xd7a3; c++) { const x = String.fromCharCode(c); if (join(...split(x)!) !== x) throw new Error(x); }
});
// Written by hand: the official Revised spellings.
Deno.test('romanisation with the main sound changes', () => {
  const all = rows(`한국 | hanguk\n서울 | seoul\n부산 | busan\n안녕하세요 | annyeonghaseyo\n감사합니다 | gamsahamnida\n학교 | hakgyo\n선생님 | seonsaengnim\n한국어 | hangugeo\n음악 | eumak\n좋아요 | joayo\n좋다 | jota\n먹어요 | meogeoyo\n읽어요 | ilgeoyo\n읽고 | ilgo\n없어요 | eopseoyo\n있어요 | isseoyo\n같이 | gachi\n굳이 | guji\n신라 | silla\n설날 | seollal\n종로 | jongno\n독립 | dongnip\n국물 | gungmul\n박물관 | bangmulgwan\n작년 | jangnyeon\n못해요 | motaeyo\n많이 | mani\n일본어 | ilboneo\n월요일 | woryoil\n목요일 | mogyoil\n김치 | gimchi\n의사 | uisa\n회사 | hoesa\n귀 | gwi\n꽃 | kkot\n밥 | bap\n부엌 | bueok\n라면 | ramyeon\n영화 | yeonghwa\n지하철 | jihacheol\n괜찮아요 | gwaenchanayo\n연락 | yeollak\n앉아요 | anjayo\n싫어요 | sireoyo\n전화 | jeonhwa\n좋습니다 | joseumnida`);
  for (const [w, r] of all) is(roman(w), r, w);
  is(said('없어요').form, '업써요'); is(said('학교').form, '학꾜'); is(said('같이').form, '가치'); is(said('입니다').form, '임니다'); is(said('축하해요').form, '추카해요');
});
Deno.test('particles follow the last letter', () => {
  for (const [w, p, right, wrong] of rows(`학교 | topic | 학교는 | 학교은\n집 | topic | 집은 | 집는\n물 | subject | 물이 | 물가\n친구 | subject | 친구가 | 친구이\n책 | object | 책을 | 책를\n커피 | object | 커피를 | 커피을\n선생님 | with | 선생님과 | 선생님와\n누나 | with | 누나와 | 누나과\n집 | by | 집으로 | 집로\n버스 | by | 버스로 | 버스으로\n지하철 | by | 지하철로 | 지하철으로\n서울 | by | 서울로 | 서울으로\n학생 | is | 학생이에요 | 학생예요\n의사 | is | 의사예요 | 의사이에요\n저 | subject | 제가 | 저이\n저 | topic | 저는 | 저은\n누구 | subject | 누가 | 누구이`)) { is(particle(w, p as Particle), right); is(wrongParticle(w, p as Particle), wrong); }
});
Deno.test('verbs in every family', () => {
  // dictionary | 해요 | 했어요 | 할 거예요 | 합니다 | 하면 | 해서
  const table = rows(`
    가다 | 가요 | 갔어요 | 갈 거예요 | 갑니다 | 가면 | 가서\n 오다 | 와요 | 왔어요 | 올 거예요 | 옵니다 | 오면 | 와서\n 보다 | 봐요 | 봤어요 | 볼 거예요 | 봅니다 | 보면 | 봐서\n 먹다 | 먹어요 | 먹었어요 | 먹을 거예요 | 먹습니다 | 먹으면 | 먹어서\n 읽다 | 읽어요 | 읽었어요 | 읽을 거예요 | 읽습니다 | 읽으면 | 읽어서\n 앉다 | 앉아요 | 앉았어요 | 앉을 거예요 | 앉습니다 | 앉으면 | 앉아서\n 마시다 | 마셔요 | 마셨어요 | 마실 거예요 | 마십니다 | 마시면 | 마셔서\n 기다리다 | 기다려요 | 기다렸어요 | 기다릴 거예요 | 기다립니다 | 기다리면 | 기다려서\n 배우다 | 배워요 | 배웠어요 | 배울 거예요 | 배웁니다 | 배우면 | 배워서\n 주다 | 줘요 | 줬어요 | 줄 거예요 | 줍니다 | 주면 | 줘서\n 보내다 | 보내요 | 보냈어요 | 보낼 거예요 | 보냅니다 | 보내면 | 보내서\n 켜다 | 켜요 | 켰어요 | 켤 거예요 | 켭니다 | 켜면 | 켜서\n 쉬다 | 쉬어요 | 쉬었어요 | 쉴 거예요 | 쉽니다 | 쉬면 | 쉬어서\n 되다 | 돼요 | 됐어요 | 될 거예요 | 됩니다 | 되면 | 돼서
    하다 | 해요 | 했어요 | 할 거예요 | 합니다 | 하면 | 해서\n 공부하다 | 공부해요 | 공부했어요 | 공부할 거예요 | 공부합니다 | 공부하면 | 공부해서\n 좋다 | 좋아요 | 좋았어요 | 좋을 거예요 | 좋습니다 | 좋으면 | 좋아서\n 입다 | 입어요 | 입었어요 | 입을 거예요 | 입습니다 | 입으면 | 입어서\n 씻다 | 씻어요 | 씻었어요 | 씻을 거예요 | 씻습니다 | 씻으면 | 씻어서\n 받다 | 받아요 | 받았어요 | 받을 거예요 | 받습니다 | 받으면 | 받아서
    쓰다 | 써요 | 썼어요 | 쓸 거예요 | 씁니다 | 쓰면 | 써서\n 크다 | 커요 | 컸어요 | 클 거예요 | 큽니다 | 크면 | 커서\n 바쁘다 | 바빠요 | 바빴어요 | 바쁠 거예요 | 바쁩니다 | 바쁘면 | 바빠서\n 예쁘다 | 예뻐요 | 예뻤어요 | 예쁠 거예요 | 예쁩니다 | 예쁘면 | 예뻐서\n 아프다 | 아파요 | 아팠어요 | 아플 거예요 | 아픕니다 | 아프면 | 아파서
    살다 | 살아요 | 살았어요 | 살 거예요 | 삽니다 | 살면 | 살아서\n 만들다 | 만들어요 | 만들었어요 | 만들 거예요 | 만듭니다 | 만들면 | 만들어서\n 알다 | 알아요 | 알았어요 | 알 거예요 | 압니다 | 알면 | 알아서\n 길다 | 길어요 | 길었어요 | 길 거예요 | 깁니다 | 길면 | 길어서
    듣다 | 들어요 | 들었어요 | 들을 거예요 | 듣습니다 | 들으면 | 들어서\n 걷다 | 걸어요 | 걸었어요 | 걸을 거예요 | 걷습니다 | 걸으면 | 걸어서\n 춥다 | 추워요 | 추웠어요 | 추울 거예요 | 춥습니다 | 추우면 | 추워서\n 어렵다 | 어려워요 | 어려웠어요 | 어려울 거예요 | 어렵습니다 | 어려우면 | 어려워서\n 돕다 | 도와요 | 도왔어요 | 도울 거예요 | 돕습니다 | 도우면 | 도와서\n 맵다 | 매워요 | 매웠어요 | 매울 거예요 | 맵습니다 | 매우면 | 매워서\n 낫다 | 나아요 | 나았어요 | 나을 거예요 | 낫습니다 | 나으면 | 나아서\n 짓다 | 지어요 | 지었어요 | 지을 거예요 | 짓습니다 | 지으면 | 지어서\n 모르다 | 몰라요 | 몰랐어요 | 모를 거예요 | 모릅니다 | 모르면 | 몰라서\n 부르다 | 불러요 | 불렀어요 | 부를 거예요 | 부릅니다 | 부르면 | 불러서\n 빠르다 | 빨라요 | 빨랐어요 | 빠를 거예요 | 빠릅니다 | 빠르면 | 빨라서\n 고르다 | 골라요 | 골랐어요 | 고를 거예요 | 고릅니다 | 고르면 | 골라서
  `); let n = 0;
  for (const [v, ...f] of table) { is([polite(v)().form, polite(v, 'past')().form, polite(v, 'future')().form, formal(v)().form, joined(v, 'if')().form, joined(v, 'so')().form], f, v); n += f.length; }
  if (n < 200) throw new Error(`only ${n}`);
  for (const [v, how, right] of rows(`가다 | please | 가세요\n앉다 | please | 앉으세요\n만들다 | please | 만드세요\n듣다 | please | 들으세요\n돕다 | please | 도우세요\n기다리다 | favour | 기다려 주세요\n열다 | favour | 열어 주세요\n먹다 | want | 먹고 싶어요\n살다 | can | 살 수 있어요\n읽다 | cannot | 읽을 수 없어요\n걷다 | can | 걸을 수 있어요\n가다 | dont | 가지 마세요\n춥다 | and | 춥고\n비싸다 | but | 비싸지만\n보다 | shall | 볼까요\n먹다 | shall | 먹을까요\n듣다 | doing | 듣고 있어요\n마시다 | long-not | 마시지 않아요`)) is(joined(v, how as Joined)().form, right);
  is([formal('먹다', 'past')().form, formal('하다', 'past')().form, formal('가다', 'future')().form, formal('듣다', 'past')().form], ['먹었습니다', '했습니다', '갈 겁니다', '들었습니다']);
  is([shortNot('가다'), shortNot('공부하다'), shortNot('좋아하다'), shortNot('공부하다', 'past', '못'), shortNot('알다'), shortNot('있다', 'past'), polite('아니다')().form, formal('아니다')().form], ['안 가요', '공부 안 해요', '안 좋아해요', '공부 못 했어요', '몰라요', '없었어요', '아니에요', '아닙니다']);
});
Deno.test('numbers, counting, time', () => {
  for (const [n, a, b] of [[1, '일', '하나'], [10, '십', '열'], [11, '십일', '열하나'], [20, '이십', '스물'], [35, '삼십오', '서른다섯'], [48, '사십팔', '마흔여덟'], [59, '오십구', '쉰아홉'], [66, '육십육', '예순여섯'], [77, '칠십칠', '일흔일곱'], [82, '팔십이', '여든둘'], [99, '구십구', '아흔아홉']] as const) is([sino(n), native(n)], [a, b]);
  is([100, 1000, 10000, 15000, 25300, 120000].map(sino), ['백', '천', '만', '만 오천', '이만 오천삼백', '십이만']);
  is([count(1, '개'), count(2, '명'), count(3, '권'), count(4, '잔'), count(20, '살'), count(21, '살'), count(5, '분'), count(1000, '원'), count(3, '층')], ['한 개', '두 명', '세 권', '네 잔', '스무 살', '스물한 살', '오 분', '천 원', '삼 층']);
  is([clock(1, 0), clock(3, 30), clock(12, 10), clock(9, 5), clock(20, 45)], ['한 시', '세 시 반', '열두 시 십 분', '아홉 시 오 분', '여덟 시 사십오 분']); is([5, 6, 10, 11].map(month), ['오월', '유월', '시월', '십일월']);
});
Deno.test('a wrong form is told which rule it broke', () => {
  const why = (typed: string, m: Parameters<typeof diagnose>[1], rule: string) => is(diagnose(typed, m)?.rule, rule, typed);
  why('먹아요', polite('먹다'), 'harmony'); why('춥어요', polite('춥다'), 'irregular'); why('듣어요', polite('듣다'), 'irregular'); why('모르어요', polite('모르다'), 'irregular'); why('오아요', polite('오다'), 'contract'); why('크어요', polite('크다'), 'eu'); why('살습니다', formal('살다'), 'l'); why('가습니다', formal('가다'), 'final'); why('먹면', joined('먹다', 'if'), 'final'); why('살으면', joined('살다', 'if'), 'l'); why('하아요', polite('하다'), 'ha'); is(diagnose('먹어요', polite('먹다')), undefined);
});
Deno.test('Korean kinds: right answers pass, mistakes are known, nothing is broken', () => {
  const bad = /NaN|undefined|null|\[object|\+ -\d|\{\w+\}| {2}|\.\./, ids = new Set<string>();
  for (const k of ko) {
    is(ids.has(k.id), false, k.id); ids.add(k.id); is(k.steps.length, k.levels, k.id); is(k.id.startsWith('ko.') && k.lang === 'ko-KR' && k.levels >= 2 && k.levels <= 4, true, k.id);
    for (let level = 1; level <= k.levels; level++) { const seen = new Set<string>(); let slips = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const at = `${k.id} ${level} ${seed}`, q = k.make(seeded(seed), level); is(k.make(seeded(seed), level), q, at); seen.add(q.ask + (q.say ?? '')); slips += q.slips?.length ?? 0;
        for (const s of [q.ask, q.answer, ...(q.accept ?? []), ...q.work, ...(q.slips ?? []).flatMap((x) => [x.answer, x.says])]) if (!s || bad.test(s)) throw new Error(`${at}: ${s}`);
        is(check(q.answer, q).right, true, `${at} ${q.answer}`); is(q.work.at(-1), q.answer, at); is(q.work.length >= 2, true, at); for (const a of q.accept ?? []) is(check(a, q).right, true, at);
        // Right answers hold only whole blocks, apart from the questions about single letters.
        if (k.id !== 'ko.letters' && /[ㄱ-ㅣ]/.test(q.answer)) throw new Error(`${at}: loose letter in ${q.answer}`);
        for (const s of q.slips ?? []) { const v = check(s.answer, q); is([v.right, v.slip?.answer], [false, s.answer], `${at} ${s.answer} for ${q.answer}`); }
        if (q.pieces) { const sorted = (x: string) => x.split(' ').sort().join(' '); is(sorted(q.pieces.join(' ')), sorted(q.answer), at); is(q.pieces.length >= 3, true, at); }
      }
      if (seen.size < 9 || !slips) throw new Error(`${k.id} ${level}: ${seen.size} different problems, ${slips} slips`);
    }
  }
});
