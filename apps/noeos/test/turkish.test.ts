import { check } from '../src/engine/check.ts';
import { seeded } from '../src/engine/types.ts';
import { being, clock, conj, diagnose, form, lower, misses, noun, number, ordinal, upper, verb, THIRTEEN, type NounAs, type Tense, type Who } from '../src/engine/turkish.ts';
import { tr } from '../src/kinds/tr.ts';
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const rows = (s: string) => s.trim().split('\n').map((l) => l.trim().split(/\s*\|\s*/));

// Written by hand from known Turkish, never copied from what the engine prints.
Deno.test('nouns: plural, cases, whose', () => {
  const how: Record<string, NounAs> = { pl: { plural: true }, acc: { as: 'acc' }, dat: { as: 'dat' }, loc: { as: 'loc' }, abl: { as: 'abl' }, gen: { as: 'gen' }, ins: { as: 'ins' }, my: { of: 'ben' }, your: { of: 'sen' }, his: { of: 'o' }, our: { of: 'biz' }, yours: { of: 'siz' }, their: { of: 'onlar' }, inmy: { of: 'ben', as: 'loc' }, inhis: { of: 'o', as: 'loc' }, tohis: { of: 'o', as: 'dat' }, hisacc: { of: 'o', as: 'acc' }, fromhis: { of: 'o', as: 'abl' }, ofhis: { of: 'o', as: 'gen' }, withhis: { of: 'o', as: 'ins' }, mypl: { of: 'ben', plural: true }, plloc: { plural: true, as: 'loc' }, pldat: { plural: true, as: 'dat' }, theirpl: { of: 'onlar', plural: true } };
  let n = 0;
  for (const [w, f, right] of rows(`
    ev | pl | evler\n okul | pl | okullar\n göz | pl | gözler\n kız | pl | kızlar\n gün | pl | günler\n saat | pl | saatler\n rol | pl | roller\n harf | pl | harfler\n kalp | pl | kalpler\n gol | pl | goller
    ev | acc | evi\n okul | acc | okulu\n göz | acc | gözü\n kız | acc | kızı\n kitap | acc | kitabı\n ağaç | acc | ağacı\n çocuk | acc | çocuğu\n köpek | acc | köpeği\n renk | acc | rengi\n kanat | acc | kanadı\n kağıt | acc | kağıdı\n bilet | acc | bileti\n top | acc | topu\n süt | acc | sütü\n park | acc | parkı\n bulut | acc | bulutu\n cep | acc | cebi\n borç | acc | borcu\n sandviç | acc | sandviçi\n hukuk | acc | hukuku\n yoğurt | acc | yoğurdu\n mektup | acc | mektubu
    araba | acc | arabayı\n kapı | acc | kapıyı\n köprü | acc | köprüyü\n soru | acc | soruyu\n su | acc | suyu
    ağız | acc | ağzı\n burun | acc | burnu\n isim | acc | ismi\n şehir | acc | şehri\n oğul | acc | oğlu\n fikir | acc | fikri\n resim | acc | resmi\n vakit | acc | vakti\n göğüs | acc | göğsü\n omuz | acc | omzu\n akıl | acc | aklı\n nehir | acc | nehri\n hak | acc | hakkı\n his | acc | hissi
    saat | acc | saati\n rol | acc | rolü\n kalp | acc | kalbi\n harf | acc | harfi\n gol | acc | golü
    ev | dat | eve\n okul | dat | okula\n araba | dat | arabaya\n köprü | dat | köprüye\n şehir | dat | şehre\n ağız | dat | ağza\n saat | dat | saate\n mutfak | dat | mutfağa\n su | dat | suya
    ev | loc | evde\n okul | loc | okulda\n park | loc | parkta\n otobüs | loc | otobüste\n saat | loc | saatte\n sınıf | loc | sınıfta\n ağaç | loc | ağaçta\n üç | loc | üçte
    ev | abl | evden\n iş | abl | işten\n okul | abl | okuldan\n uçak | abl | uçaktan
    ev | gen | evin\n araba | gen | arabanın\n su | gen | suyun\n çocuk | gen | çocuğun\n göz | gen | gözün\n otobüs | gen | otobüsün
    araba | ins | arabayla\n tren | ins | trenle\n otobüs | ins | otobüsle\n kalem | ins | kalemle\n su | ins | suyla
    ev | my | evim\n araba | my | arabam\n kitap | my | kitabım\n su | my | suyum\n ağız | my | ağzım\n göz | your | gözün\n okul | your | okulun\n ev | his | evi\n araba | his | arabası\n su | his | suyu\n isim | his | ismi\n anne | our | annemiz\n okul | our | okulumuz\n ev | yours | eviniz\n araba | their | arabaları\n ev | their | evleri\n ev | theirpl | evleri
    ev | inmy | evimde\n ev | inhis | evinde\n araba | inhis | arabasında\n okul | tohis | okuluna\n oda | hisacc | odasını\n oda | fromhis | odasından\n araba | ofhis | arabasının\n araba | withhis | arabasıyla\n arkadaş | mypl | arkadaşlarım\n ev | plloc | evlerde\n okul | pldat | okullara
  `)) { is(form(w, how[f]), right, `${w} ${f}`); n++; }
  if (n < 110) throw new Error(`only ${n}`);
  for (const [w, as, right] of rows(`İstanbul | loc | İstanbul'da\n Taşkent | loc | Taşkent'te\n Türkiye | dat | Türkiye'ye\n Ahmet | acc | Ahmet'i\n Ayşe | gen | Ayşe'nin\n İzmir | abl | İzmir'den\n Semerkant | dat | Semerkant'a\n Buhara | dat | Buhara'ya`)) is(form(w, { as: as as 'loc', name: true }), right);
});
Deno.test('verbs: every tense and person', () => {
  let n = 0;
  for (const [v, tense, who, how, right] of rows(`
    gelmek | now | ben | | geliyorum\n okumak | now | sen | | okuyorsun\n görmek | now | o | | görüyor\n yapmak | now | biz | | yapıyoruz\n gülmek | now | siz | | gülüyorsunuz\n başlamak | now | ben | | başlıyorum\n beklemek | now | ben | | bekliyorum\n söylemek | now | ben | | söylüyorum\n oynamak | now | onlar | | oynuyorlar\n yemek | now | ben | | yiyorum\n demek | now | o | | diyor\n gitmek | now | ben | | gidiyorum\n yardım etmek | now | ben | | yardım ediyorum\n istemek | now | ben | | istiyorum\n yürümek | now | o | | yürüyor
    gelmek | now | ben | no | gelmiyorum\n okumak | now | o | no | okumuyor\n görmek | now | biz | no | görmüyoruz\n anlamak | now | ben | no | anlamıyorum\n yemek | now | o | no | yemiyor\n gitmek | now | ben | no | gitmiyorum\n gelmek | now | sen | ask | geliyor musun\n gelmek | now | o | ask | geliyor mu\n gelmek | now | onlar | ask | geliyorlar mı
    gelmek | past | ben | | geldim\n gitmek | past | biz | | gittik\n okumak | past | sen | | okudun\n görmek | past | o | | gördü\n yapmak | past | siz | | yaptınız\n içmek | past | onlar | | içtiler\n yemek | past | ben | | yedim\n konuşmak | past | ben | | konuştum\n gelmek | past | ben | no | gelmedim\n almak | past | o | no | almadı\n gelmek | past | sen | ask | geldin mi\n görmek | past | siz | ask | gördünüz mü
    yapmak | aorist | ben | | yaparım\n içmek | aorist | o | | içer\n gitmek | aorist | biz | | gideriz\n almak | aorist | ben | | alırım\n bilmek | aorist | o | | bilir\n bulmak | aorist | o | | bulur\n durmak | aorist | o | | durur\n gelmek | aorist | sen | | gelirsin\n görmek | aorist | ben | | görürüm\n kalmak | aorist | o | | kalır\n olmak | aorist | o | | olur\n ölmek | aorist | o | | ölür\n sanmak | aorist | o | | sanır\n varmak | aorist | o | | varır\n vermek | aorist | o | | verir\n vurmak | aorist | o | | vurur\n çalışmak | aorist | ben | | çalışırım\n konuşmak | aorist | o | | konuşur\n okumak | aorist | ben | | okurum\n beklemek | aorist | o | | bekler\n yemek | aorist | o | | yer\n yardım etmek | aorist | o | | yardım eder\n kalkmak | aorist | o | | kalkar\n sormak | aorist | o | | sorar
    gelmek | aorist | ben | no | gelmem\n gelmek | aorist | sen | no | gelmezsin\n gelmek | aorist | o | no | gelmez\n gelmek | aorist | biz | no | gelmeyiz\n içmek | aorist | siz | no | içmezsiniz\n almak | aorist | ben | no | almam\n almak | aorist | biz | no | almayız\n gelmek | aorist | onlar | no | gelmezler\n içmek | aorist | sen | ask | içer misin\n okumak | aorist | siz | ask | okur musunuz
    gelmek | future | ben | | geleceğim\n almak | future | biz | | alacağız\n gitmek | future | sen | | gideceksin\n okumak | future | o | | okuyacak\n yemek | future | ben | | yiyeceğim\n demek | future | o | | diyecek\n beklemek | future | siz | | bekleyeceksiniz\n gelmek | future | onlar | | gelecekler\n gelmek | future | ben | no | gelmeyeceğim\n yemek | future | ben | no | yemeyeceğim\n gelmek | future | sen | ask | gelecek misin\n yapmak | future | o | ask | yapacak mı
    gelmek | mis | o | | gelmiş\n okumak | mis | o | | okumuş\n görmek | mis | o | | görmüş\n almak | mis | sen | | almışsın\n gitmek | mis | onlar | | gitmişler\n gelmek | mis | o | no | gelmemiş\n uyumak | mis | ben | | uyumuşum
    gelmek | can | ben | | gelebilirim\n yapmak | can | o | | yapabilir\n okumak | can | sen | | okuyabilirsin\n gitmek | can | biz | | gidebiliriz\n yemek | can | ben | | yiyebilirim\n gelmek | can | ben | no | gelemem\n yapmak | can | o | no | yapamaz\n okumak | can | biz | no | okuyamayız\n gitmek | can | ben | no | gidemem\n yemek | can | ben | no | yiyemem\n yardım etmek | can | siz | ask | yardım edebilir misiniz
    gelmek | must | ben | | gelmeliyim\n yapmak | must | biz | | yapmalıyız\n okumak | must | o | | okumalı\n gitmek | must | sen | no | gitmemelisin
    gelmek | if | ben | | gelirsem\n gitmek | if | sen | | gidersen\n yağmak | if | o | | yağarsa\n olmak | if | o | | olursa\n almak | if | biz | | alırsak\n gelmek | if | onlar | | gelirlerse\n gelmek | if | ben | no | gelmezsem\n okumak | if | siz | | okursanız
    gitmek | let | biz | | gidelim\n okumak | let | biz | | okuyalım\n yemek | let | biz | | yiyelim\n almak | let | biz | ask | alalım mı
  `)) { is(conj(v, tense as Tense, who as Who, { no: how === 'no', ask: how === 'ask' }), right, `${v} ${tense} ${who} ${how}`); n++; }
  if (n < 105) throw new Error(`only ${n}`); is(THIRTEEN.size, 13);
});
Deno.test('being, numbers, time, letters', () => {
  for (const [w, who, how, right] of rows(`öğretmen | ben | | öğretmenim\n öğrenci | sen | | öğrencisin\n doktor | biz | | doktoruz\n hasta | ben | | hastayım\n iyi | ben | | iyiyim\n genç | ben | | gencim\n mutlu | siz | | mutlusunuz\n çocuk | ben | | çocuğum\n öğretmen | ben | no | öğretmen değilim\n yorgun | sen | ask | yorgun musun\n öğrenci | biz | past | öğrenciydik\n hasta | ben | past | hastaydım\n doktor | o | past | doktordu\n genç | ben | past | gençtim\n meşgul | ben | | meşgulüm`)) is(being(w, who as Who, { no: how === 'no', ask: how === 'ask', past: how === 'past' })().form, right);
  for (const [n, right] of [[0, 'sıfır'], [8, 'sekiz'], [11, 'on bir'], [40, 'kırk'], [66, 'altmış altı'], [100, 'yüz'], [199, 'yüz doksan dokuz'], [1000, 'bin'], [1923, 'bin dokuz yüz yirmi üç'], [2024, 'iki bin yirmi dört'], [15000, 'on beş bin'], [1000000, 'bir milyon']] as const) is(number(n), right);
  is([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 100].map(ordinal), ['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci', 'dokuzuncu', 'onuncu', 'yirminci', 'otuzuncu', 'kırkıncı', 'yüzüncü']);
  is([clock(3, 0), clock(3, 30), clock(3, 10), clock(4, 15), clock(4, 45), clock(12, 50), clock(9, 20, true), clock(8, 40, true), clock(8, 0, true), clock(4, 0, true), clock(6, 30, true)], ['üç', 'üç buçuk', 'üçü on geçiyor', 'dördü çeyrek geçiyor', 'beşe çeyrek var', 'bire on var', 'dokuzu yirmi geçe', 'dokuza yirmi kala', 'sekizde', 'dörtte', 'altı buçukta']);
  is([lower('IŞIK'), lower('İZMİR'), upper('istanbul'), upper('ışık')], ['ışık', 'izmir', 'İSTANBUL', 'IŞIK']);
});
Deno.test('a wrong form is told which rule it broke', () => {
  const why = (typed: string, m: Parameters<typeof misses>[0], rule: string) => is(diagnose(typed, m)?.rule, rule, typed);
  why('evlar', noun('ev', { plural: true }), 'two'); why('kitapı', noun('kitap', { as: 'acc' }), 'soft'); why('arabaı', noun('araba', { as: 'acc' }), 'buffer'); why('ağızı', noun('ağız', { as: 'acc' }), 'drop'); why('parkda', noun('park', { as: 'loc' }), 'dt'); why('evide', noun('ev', { of: 'o', as: 'loc' }), 'n'); why('okulı', noun('okul', { as: 'acc' }), 'round');
  why('başlayorum', verb('başlamak', 'now', 'ben'), 'narrow'); why('gelerim', verb('gelmek', 'aorist', 'ben'), 'aorist'); why('gelmezim', verb('gelmek', 'aorist', 'ben', { no: true }), 'mem'); why('gelecekim', verb('gelmek', 'future', 'ben'), 'ak'); why('gitiyorum', verb('gitmek', 'now', 'ben'), 'soft'); why('geliyormusun', verb('gelmek', 'now', 'sen', { ask: true }), 'apart');
  is(diagnose('evler', noun('ev', { plural: true })), undefined);
});
Deno.test('Turkish kinds: right answers pass, mistakes are known, nothing is broken', () => {
  const bad = /NaN|undefined|null|\[object|\+ -\d|\{\w+\}| {2}|\.\./, ids = new Set<string>();
  for (const k of tr) {
    is(ids.has(k.id), false, k.id); ids.add(k.id); is(k.steps.length, k.levels, k.id); is(k.id.startsWith('tr.') && k.lang === 'tr-TR' && k.levels >= 2 && k.levels <= 4, true, k.id);
    for (let level = 1; level <= k.levels; level++) { const seen = new Set<string>(); let slips = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const at = `${k.id} ${level} ${seed}`, q = k.make(seeded(seed), level); is(k.make(seeded(seed), level), q, at); seen.add(q.ask + (q.say ?? '')); slips += q.slips?.length ?? 0;
        for (const s of [q.ask, q.answer, ...(q.accept ?? []), ...q.work, ...(q.slips ?? []).flatMap((x) => [x.answer, x.says])]) if (!s || bad.test(s)) throw new Error(`${at}: ${s}`);
        is(check(q.answer, q).right, true, `${at} ${q.answer}`); { const low = k.id === 'tr.read' ? q.answer.toLowerCase() : lower(q.answer); is(check(low, q).right, true, `${at} ${low}`); } is(q.work.at(-1), q.answer, at); is(q.work.length >= 2, true, at); for (const a of q.accept ?? []) is(check(a, q).right, true, at);
        for (const s of q.slips ?? []) { const v = check(s.answer, q); is([v.right, v.slip?.answer], [false, s.answer], `${at} ${s.answer} for ${q.answer}`); }
        if (q.pieces) { const sorted = (x: string) => x.split(' ').sort().join(' '); is(sorted(q.pieces.join(' ')), sorted(q.answer), at); is(q.pieces.length >= 3, true, at); }
      }
      if (seen.size < 9 || !slips) throw new Error(`${k.id} ${level}: ${seen.size} different problems, ${slips} slips`);
    }
  }
});
