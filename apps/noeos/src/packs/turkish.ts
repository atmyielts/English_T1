// Turkish from the first sound to a first conversation. Where Uzbek works the same way, the idea says so: the learner already owns it.
import type { Pack, PackAsk } from './types.ts';
import { capital, lower } from '../engine/turkish.ts';

/** A question answered in Turkish: capital and small İ/I are both taken. */
const say = (ask: string, answer: string, accept: string[] = [], held = false): PackAsk => ({ kind: 'use', ask, answer, accept: [...new Set([answer, ...accept].flatMap((x) => [x, lower(x), capital(lower(x))]))].filter((x) => x !== answer), check: 'text', lang: 'tr-TR', ...(held ? { held: true } : {}) });
const know = (ask: string, answer: string, accept: string[] = []): PackAsk => ({ kind: 'recall', ask, answer, accept, check: 'text' });
const cards = (s: string) => ({ tool: 'cards', data: { cards: s.split(', ').map((x) => { const [front, back] = x.split(' = '); return { front, back }; }) } });
const table = (head: string[], ...rows: string[]) => ({ tool: 'table', data: { head, rows: rows.map((r) => r.split(' | ')) } });
const voice = (title: string) => ({ tool: 'voice', data: { title, takes: [] } });
const p = (kind: string, level: number) => ({ kind: `tr.${kind}`, level });

const pack: Pack = {
  id: 'turkish', name: 'Turkish', field: 'language', lang: 'tr-TR', hours: 45,
  what: 'From the first sounds to a first real conversation. Turkish builds words by adding endings, and every ending follows a rule you can see.',
  pages: [
    { title: 'Sounds and first words', intro: 'Turkish is written almost exactly as it is said. Learn the few new letters and you can read anything aloud.', ideas: ['letters', 'hello', 'two-way', 'plural', 'four-way'] },
    { title: 'Who I am, what there is', intro: 'With these you can introduce yourself and say what you see and have.', ideas: ['i-am', 'not-and-question', 'numbers', 'var-yok', 'mine', 'soft', 'falling'] },
    { title: 'Places and things', intro: 'Small endings do the work of “in”, “to”, “from” and “the”.', ideas: ['in-at', 'to-from', 'object', 'of', 'order'] },
    { title: 'What happens', intro: 'One verb, many endings. Each one goes on in the same order.', ideas: ['now', 'verb-not', 'past', 'clock', 'usually', 'future'] },
    { title: 'Saying what you mean', intro: 'Wishes, reasons, news and a conversation of your own.', ideas: ['want-can-must', 'if', 'heard', 'compare', 'why', 'talk'] },
  ],
  ideas: [
    {
      id: 'letters', name: 'New letters and their sounds', text: 'Turkish spelling is honest: one letter, one sound. Eight things need care: ç, ş, c, ğ, ı, ö, ü and the two different letters i.',
      points: ['c is said like the j in “jam”, ç like “ch”, ş like “sh”', 'ı has no dot and is a different letter from i', 'ğ has no sound of its own: it makes the vowel before it longer', 'ö and ü are e and i said with round lips'],
      explain: ['The Turkish alphabet was made in 1928 for the way people spoke, so there are almost no silent letters and no surprises. If you can say each letter, you can read a newspaper aloud before you understand it.', 'c is the one that catches everybody: cam (glass, window glass) starts like “jam”. ç is “ch”: çay (tea). ş is “sh”: şeker (sugar).', 'ı is made far back in the mouth with lips relaxed, close to the Russian ы: kız (girl), kapı (door). i with a dot is the usual “ee” sound. They are two letters, also as capitals: ı becomes I, and i becomes İ.', 'For ö say “e” and round your lips without moving your tongue: göz (eye). For ü say “i” and do the same: gün (day). ğ only stretches the vowel before it: dağ (mountain) sounds like “daa”.', 'If you know Uzbek: ç is ch, ş is sh, and c is the first sound of “juda”.'],
      problems: [p('hear', 1)], asks: [know('Which letter is written for the sound “ch”?', 'ç'), know('What does ğ do to the vowel before it?', 'It makes it longer', ['makes it longer', 'it makes the vowel longer', 'longer']), { kind: 'use', ask: 'Listen and write the word. It means “girl”', answer: 'kız', check: 'text', say: 'kız', lang: 'tr-TR', slips: [{ id: 'tr.ear', answer: 'kiz', says: 'This is the letter without a dot: ı, said further back' }, { id: 'tr.ear', answer: 'kaz', says: 'kaz is a goose. Listen to the vowel again' }] }],
      tools: [table(['Letter', 'Sounds like', 'Word', 'It means'], 'c | j in jam | cam | glass', 'ç | ch | çay | tea', 'ş | sh | şeker | sugar', 'ğ | makes the vowel longer | dağ | mountain', 'ı | close to Russian ы | kapı | door', 'ö | e with round lips | göz | eye', 'ü | i with round lips | gün | day'), voice('Say: cam, çay, şeker, dağ, kapı, göz, gün')],
    },
    {
      id: 'hello', name: 'Greetings that open doors', text: 'Merhaba is hello, günaydın is good morning, teşekkür ederim is thank you, lütfen is please.', needs: ['letters'],
      points: ['merhaba works with anybody at any time', 'sen is for friends and family, siz for strangers, elders and groups', 'Hoş geldiniz is answered with hoş bulduk'],
      explain: ['Merhaba is safe everywhere. Günaydın is for the morning, iyi akşamlar for the evening, iyi geceler when you go to bed.', 'Turkish has two words for “you”, as Uzbek has sen and siz. Use siz with a shopkeeper, a teacher or anybody older. The endings change with it, so decide early.', 'Some greetings come in pairs, and people wait for the second half. A host says Hoş geldiniz (welcome) and you answer Hoş bulduk. Nasılsınız? is “How are you?” and İyiyim, teşekkür ederim is “I am fine, thank you”.', 'Yes is evet, no is hayır. Excuse me, to get somebody’s attention, is affedersiniz.'],
      asks: [say('Say “thank you” in Turkish', 'Teşekkür ederim', ['teşekkürler', 'teşekkür ederiz']), say('Your host says “Hoş geldiniz”. What do you answer?', 'Hoş bulduk'), say('Ask a stranger “How are you?”', 'Nasılsınız?', ['Siz nasılsınız?']), say('Say “good morning”', 'Günaydın', [], true)],
      tools: [cards('Merhaba = Hello, Günaydın = Good morning, İyi akşamlar = Good evening, Hoşça kalın = Goodbye (said by the one who leaves), Güle güle = Goodbye (said by the one who stays), Teşekkür ederim = Thank you, Rica ederim = You are welcome, Lütfen = Please, Affedersiniz = Excuse me, Evet = Yes, Hayır = No'), voice('Greet a shopkeeper, ask how they are, and say goodbye')],
    },
    {
      id: 'two-way', name: 'Two families of vowels', text: 'After a front vowel (e, i, ö, ü) an ending takes e. After a back vowel (a, ı, o, u) it takes a.', needs: ['letters'],
      points: ['front vowels are e, i, ö, ü and back vowels are a, ı, o, u', 'only the last vowel of the word decides', 'the reason is ease: the tongue stays where it is'],
      explain: ['Say “e, i, ö, ü” and feel your tongue push forward. Say “a, ı, o, u” and it pulls back. Turkish doesn’t like the tongue to jump inside one word, so an ending copies the place of the last vowel.', 'That is why the same ending has two shapes: ev-ler (houses) but okul-lar (schools). It is one ending, wearing the colour of its word.', 'Only the last vowel counts. In kitap both vowels are different, but the last is a, so kitaplar. In kalem the last is e, so kalemler, although it starts with a.', 'Today’s standard Uzbek doesn’t do this. It says kitoblar and uylar with the same -lar, so this is the first thing to train.'],
      problems: [p('vowel', 1)], mixed: 'four-way', asks: [know('Which are the four front vowels?', 'e, i, ö, ü', ['e i ö ü', 'e, i, ü, ö', 'i, e, ö, ü'])],
      tools: [table(['Last vowel', 'Family', 'The ending takes'], 'e, i, ö, ü | front | e', 'a, ı, o, u | back | a')],
    },
    {
      id: 'plural', name: 'More than one: -lar, -ler', text: 'Add -lar after a back vowel and -ler after a front one. After a number the noun stays single.', needs: ['two-way'],
      points: ['-ler after e, i, ö, ü and -lar after a, ı, o, u', 'no plural ending after a number', 'a few borrowed words such as saat take -ler against the rule'],
      explain: ['evler, günler, gözler. okullar, kapılar, yollar. That is the whole plural: no irregular forms like “children” or “feet”.', 'After a number there is no -lar: üç kitap is “three books”. The number already says it is many, so Turkish doesn’t say it twice. Uzbek does the same: uchta kitob, not uchta kitoblar.', 'Some words borrowed from Arabic and French look like back words and still take front endings: saatler (hours, clocks), roller (roles), harfler (letters). They kept a little of the sound they came with. There are few of them, so learn them as you meet them.'],
      problems: [p('plural', 1), p('plural', 2), p('plural', 3)], asks: [say('Say “five houses”', 'beş ev', ['5 ev', 'beş tane ev']), say('Say “hours” (one hour is saat)', 'saatler', [], true)],
      tools: [cards('ev → houses = evler, okul → schools = okullar, göz → eyes = gözler, yol → roads = yollar, saat → hours = saatler, kız → girls = kızlar')],
    },
    {
      id: 'four-way', name: 'Endings with four shapes', text: 'Some endings follow the last vowel in two ways at once: front or back, and round or flat. a, ı → ı. e, i → i. o, u → u. ö, ü → ü.', needs: ['two-way'],
      points: ['the four shapes are ı, i, u, ü', 'front or back is copied, and round or flat is copied too', 'a and ı give ı, e and i give i, o and u give u, ö and ü give ü'],
      explain: ['Look at your lips now, not only your tongue. For o, u, ö, ü they are round. An ending with a high vowel copies the lips as well as the tongue.', 'So “my” is -ım, -im, -um or -üm: kızım (my girl), evim (my house), okulum (my school), gözüm (my eye). One ending, four shapes.', 'You don’t have to remember which endings do what. If you ever saw the ending with ı or u in it, it is a four-way ending. If it has a or e, it is two-way.', 'When a second ending comes, look at the vowel just before it, not at the start of the word: okul-lar-ım. After -lar the last vowel is a, so -ım.'],
      problems: [p('vowel', 2), p('vowel', 3)], mixed: 'two-way', asks: [say('“My eye” is göz + my. Write it', 'gözüm', ['benim gözüm'])],
      tools: [table(['Last vowel', 'Ending', 'Example', 'It means'], 'a or ı | ı | kızım | my girl', 'e or i | i | evim | my house', 'o or u | u | okulum | my school', 'ö or ü | ü | gözüm | my eye')],
    },
    {
      id: 'i-am', name: 'I am, you are', text: 'There is no separate word for “am”. The person goes on the end: öğretmenim, öğretmensin, öğretmen.', needs: ['four-way'],
      points: ['I: -ım, you: -sın, we: -ız, you (siz): -sınız', '“he, she, it is” has no ending at all', 'after a vowel a y comes before -ım and -ız'],
      explain: ['Öğrenciyim is a full sentence: I am a student. The ending says “I am”, so ben is only for contrast: Ben öğrenciyim, o öğretmen (I am a student, she is a teacher).', 'Two vowels don’t meet in Turkish, so after a vowel a y slips in: hasta-y-ım (I am ill), iyi-y-iz (we are fine).', 'Turkish has one word o for he, she and it, and he-she-it needs no ending: O doktor is “He is a doctor” and also “She is a doctor”.', 'Uzbek works the same way: men talabaman, sen talabasan, u talaba. Even -sin is close to -san.'],
      problems: [p('be', 1)], asks: [say('Say “I am tired” (yorgun)', 'Yorgunum', ['Ben yorgunum']), say('Say “We are ready” (hazır)', 'Hazırız', ['Biz hazırız']), say('Say “I am a student” (öğrenci)', 'Öğrenciyim', ['Ben öğrenciyim', 'Ben bir öğrenciyim'], true)],
      tools: [table(['Who', 'Ending', 'öğretmen', 'hasta'], 'ben | -(y)ım | öğretmenim | hastayım', 'sen | -sın | öğretmensin | hastasın', 'o | nothing | öğretmen | hasta', 'biz | -(y)ız | öğretmeniz | hastayız', 'siz | -sınız | öğretmensiniz | hastasınız')],
    },
    {
      id: 'not-and-question', name: 'değil and mi', text: '“Am not, is not” is değil with the person on it. A yes-or-no question puts mı, mi, mu or mü after the word you ask about.', needs: ['i-am'],
      points: ['değil carries the person: hasta değilim', 'mı, mi, mu, mü is written apart', 'in a question the person joins mi: yorgun musun?', 'word order never changes'],
      explain: ['Hasta değilim: I am not ill. The adjective stays bare and değil takes the ending.', 'A question doesn’t turn the sentence round. You put a small word after it: Hasta mı? (Is she ill?) The small word follows harmony, and it carries the person: Yorgun musun? (Are you tired?)', 'Uzbek has the same -mi, but writes it together and at the very end: charchadingmi, talabamisan. In Turkish it is always apart.', 'You can move mi to ask about something else: Ali mi doktor? asks “Is it Ali who is the doctor?”'],
      problems: [p('be', 2), p('be', 3)], asks: [say('Ask a friend “Are you hungry?” (aç)', 'Aç mısın?', ['Sen aç mısın?']), say('Say “I am not a doctor” (doktor)', 'Doktor değilim', ['Ben doktor değilim'])],
      tools: [cards('Is she ill? = Hasta mı?, Are you ready? (sen) = Hazır mısın?, I am not ready = Hazır değilim, We are not tired = Yorgun değiliz')],
    },
    {
      id: 'numbers', name: 'Counting', text: 'Numbers are built like blocks: tens first, then ones. 23 is yirmi üç.', needs: ['letters'],
      points: ['tens come before ones', 'yüz and bin never take “one” before them', 'the parts are written apart', 'after a number the noun stays single'],
      explain: ['Learn ten ones and nine tens and you own every number to a hundred: on bir (11), yirmi üç (23), doksan dokuz (99).', 'A hundred is yüz and a thousand is bin, without “one”: 1923 is bin dokuz yüz yirmi üç. A million does take it: bir milyon.', 'Most tens don’t sound like their ones: üç is 3 but otuz is 30, beş is 5 but elli is 50. Uzbek helps here: o‘n, yigirma, o‘ttiz, qirq, ellik, oltmish, yetmish, sakson, to‘qson.', 'For “first, second” add -ıncı in its four shapes: birinci, ikinci, üçüncü, dördüncü.'],
      problems: [p('number', 1), p('number', 2), p('number', 3), p('hearnumber', 1), p('hearnumber', 2), p('hearnumber', 3), p('number', 4)], asks: [say('Write 45 in Turkish words', 'kırk beş', ['kırkbeş']), say('Say “How much is it?”, as in a shop', 'Ne kadar?', ['Bu ne kadar?', 'Kaç lira?', 'Bu kaç lira?', 'Fiyatı ne kadar?'])],
      tools: [cards('1 = bir, 2 = iki, 3 = üç, 4 = dört, 5 = beş, 6 = altı, 7 = yedi, 8 = sekiz, 9 = dokuz, 10 = on, 20 = yirmi, 30 = otuz, 40 = kırk, 50 = elli, 60 = altmış, 70 = yetmiş, 80 = seksen, 90 = doksan, 100 = yüz, 1000 = bin')],
    },
    {
      id: 'var-yok', name: 'There is, there is not', text: 'var means “there is” and yok “there is not”. They close the sentence and never change their shape.', needs: ['i-am'],
      points: ['var is “there is”, yok is “there is not”', 'they come last', 'yok is not the same as değil: değil says what something is not'],
      explain: ['Süt var: there is milk. Süt yok: there isn’t any. In a shop you ask Süt var mı? and hear Var or Yok.', 'yok and değil are easy to mix. Yok says it doesn’t exist here: Çay yok (there is no tea). Değil says it is something else: Bu çay değil (this is not tea).', 'It is Uzbek bor and yo‘q exactly, with the same place at the end.'],
      problems: [p('fix', 3)], mixed: 'not-and-question', asks: [say('Ask in a shop: “Is there any bread?” (ekmek)', 'Ekmek var mı?'), say('Say “There is no water” (su)', 'Su yok')],
      tools: [cards('There is tea = Çay var, There is no tea = Çay yok, This is not tea = Bu çay değil, Is there a problem? = Bir sorun var mı?')],
    },
    {
      id: 'mine', name: 'My, your, her', text: 'The owner is an ending on the thing: evim my house, evin your house, evi her house. After a vowel: arabam, araban, arabası.', needs: ['four-way', 'var-yok'],
      points: ['my -m, your -n, his or her -ı or -sı, our -mız, your (siz) -nız', 'after a vowel “his, her” is -sı', '“I have” is my thing + var'],
      explain: ['The ending already says whose, so benim is only for weight: arabam is “my car”, benim arabam is “MY car”.', 'After a consonant a vowel helps: ev-im. After a vowel it isn’t needed: araba-m. For his and her an s helps: araba-sı.', 'Turkish has no verb “have”. You say that your thing exists: Arabam var (I have a car), Kardeşim yok (I have no brother or sister).', 'Uzbek does all of this: kitobim, kitobing, kitobi, akasi. And mening mashinam bor is Benim arabam var, word for word.'],
      problems: [p('mine', 1), p('mine', 2)], asks: [say('Say “I have a question” (soru)', 'Bir sorum var', ['Sorum var', 'Benim bir sorum var', 'Benim sorum var']), say('Say “her car” (araba)', 'arabası', ['onun arabası'], true)],
      tools: [table(['Owner', 'ev', 'araba'], 'my | evim | arabam', 'your (sen) | evin | araban', 'his, her | evi | arabası', 'our | evimiz | arabamız', 'your (siz) | eviniz | arabanız', 'their | evleri | arabaları')],
    },
    {
      id: 'soft', name: 'Hard sounds go soft', text: 'When an ending starts with a vowel, a final p, ç, k usually turns into b, c, ğ: kitap → kitabım.', needs: ['mine'],
      points: ['it happens only before a vowel: kitabım but kitaplar', 'p → b, ç → c, k → ğ, in some words t → d', 'most one-syllable words don’t change: top → topum', 'names never change in writing'],
      explain: ['Between two vowels the voice keeps humming, and a hard p turns into b without anybody deciding it. Turkish writes what is said: kitap, kitabım.', 'k becomes ğ, which is almost silent: çocuk (child), çocuğum (my child). After n it becomes g: renk (colour), rengi.', 'Short words usually hold on: saç (hair) → saçım, top (ball) → topum. A few short ones do change, and you learn them one by one: cep (pocket) → cebim.', 't mostly stays: bilet → biletim. But kanat (wing) → kanadı, and the verb git- (go) → gidiyorum.', 'You know this from Uzbek: qishloq → qishlog‘im, yurak → yuragim.'],
      problems: [p('mine', 3), p('case', 3)], mixed: 'falling', asks: [say('Say “my book” (kitap)', 'kitabım', ['benim kitabım']), say('Say “books” (kitap)', 'kitaplar')],
      tools: [table(['Word', 'My …', 'Many', 'What happened'], 'kitap | kitabım | kitaplar | p → b', 'ağaç | ağacım | ağaçlar | ç → c', 'çocuk | çocuğum | çocuklar | k → ğ', 'renk | rengim | renkler | nk → ng', 'top | topum | toplar | short, stays')],
    },
    {
      id: 'falling', name: 'Vowels that fall out', text: 'Some two-syllable words lose their second vowel before a vowel: ağız → ağzım, isim → ismim, şehir → şehrim.', needs: ['soft'],
      points: ['only before an ending that starts with a vowel', 'mostly parts of the body and old borrowed words', 'before a consonant the vowel stays: isimler'],
      explain: ['In ağız, burun, isim the second vowel is only there to make the word easy to say. When an ending brings its own vowel, the helper leaves: burun → burnum.', 'Before a consonant it is still needed, so it stays: burunlar, isimler, şehirde.', 'It is a small, closed list. The body gives most of it: ağız (mouth), burun (nose), omuz (shoulder), boyun (neck), alın (forehead). Then isim (name), şehir (city), oğul (son), resim (picture), fikir (idea).', 'Uzbek again: og‘iz → og‘zim, burun → burnim, shahar → shahrim.'],
      problems: [p('mine', 3), p('case', 3)], mixed: 'soft', asks: [say('Say “my name” (isim)', 'ismim', ['benim ismim']), say('Say “in the city” (şehir)', 'şehirde'), say('Say “my mouth” (ağız)', 'ağzım', ['benim ağzım'], true)],
      tools: [cards('my nose (burun) = burnum, my son (oğul) = oğlum, my picture (resim) = resmim, my idea (fikir) = fikrim, my city (şehir) = şehrim, my shoulder (omuz) = omzum')],
    },
    {
      id: 'in-at', name: 'In, on, at: -da, -de', text: 'Being somewhere is -da or -de. After f, s, t, k, ç, ş, h, p it is -ta or -te.', needs: ['two-way'],
      points: ['one ending covers in, on and at', 'it follows two-way harmony', 'd turns to t after a voiceless sound', 'a name keeps its shape and takes an apostrophe'],
      explain: ['evde is “at home”, okulda “at school”, masada “on the table”. English needs three words where Turkish needs one ending.', 'Say “kitapda” quickly and you will hear yourself say “kitapta”. After a sound without voice, d loses its voice too. The sounds are f, s, t, k, ç, ş, h, p.', 'A name is protected by an apostrophe, so everybody can see where it ends: İstanbul’da, Taşkent’te.', 'Uzbek has the same -da, with one shape only: uyda, maktabda.'],
      problems: [p('case', 1), p('case', 4), p('fix', 1)], mixed: 'to-from', asks: [say('Say “I am at home”', 'Evdeyim', ['Ben evdeyim']), say('Say “in the park” (park)', 'parkta'), say('Say “in Tashkent” (Taşkent)', "Taşkent'te", [], true)],
      tools: [cards('at school = okulda, on the table = masada, in the park = parkta, on the bus = otobüste, in Istanbul = İstanbul’da, at the bank = bankada')],
    },
    {
      id: 'to-from', name: 'To and from', text: 'Going to a place is -a or -e: okula. Coming from it is -dan or -den: okuldan. After a vowel “to” takes a y: arabaya.', needs: ['in-at', 'soft'],
      points: ['-a, -e is direction: where to', '-dan, -den is origin: where from', 'after a vowel: -ya, -ye', 'k, p, ç soften before -a: mutfağa'],
      explain: ['Three endings answer three questions. Nerede? (where) okulda. Nereye? (where to) okula. Nereden? (where from) okuldan.', 'English hides the difference in “I am home, I go home”. Turkish never does: Evdeyim, Eve gidiyorum.', '-a starts with a vowel, so it brings everything you know: a y after a vowel (arabaya), a soft consonant (mutfak → mutfağa), a lost vowel (şehir → şehre).', 'In Uzbek these are -ga and -dan: maktabga, maktabdan. The Turkish “to” has lost its g.'],
      problems: [p('case', 2), p('case', 3), p('fix', 2)], mixed: 'in-at', asks: [say('Say “to the market” (market)', 'markete'), say('Say “from the car” (araba)', 'arabadan'), say('Ask “Where are you going?”, to a friend', 'Nereye gidiyorsun?', ['Sen nereye gidiyorsun?'], true)],
      tools: [table(['Word', 'where to', 'where', 'where from'], 'okul | okula | okulda | okuldan', 'ev | eve | evde | evden', 'araba | arabaya | arabada | arabadan', 'park | parka | parkta | parktan', 'mutfak | mutfağa | mutfakta | mutfaktan')],
    },
    {
      id: 'object', name: 'The thing you mean: -ı', text: 'A known thing that something is done to takes -ı, -i, -u or -ü: Kitabı okudum, I read the book. Any book at all stays bare: Kitap okudum.', needs: ['to-from'],
      points: ['the ending does the work of “the”', 'without it you mean any one, or that kind of thing', 'after a vowel a y: kapıyı', 'verbs of liking take it: Çayı seviyorum'],
      explain: ['English says “a book” and “the book”. Turkish has no word for “the”. It puts an ending on the thing instead, and only when the thing is what the verb works on.', 'Çay içiyorum: I am drinking tea, some tea. Çayı içiyorum: I am drinking the tea, the one we both know about.', 'Without the ending the thing stands right before the verb, almost part of it: kitap okumak is “book-reading”. With the ending it is free to move.', 'Uzbek -ni does the same job: kitob o‘qidim, kitobni o‘qidim.'],
      problems: [p('case', 2), p('say', 1)], asks: [say('Say “I am opening the door” (kapı, açmak)', 'Kapıyı açıyorum', ['Ben kapıyı açıyorum']), say('Say “I love tea” (çay, sevmek)', 'Çayı seviyorum', ['Ben çayı seviyorum', 'Çay seviyorum'], true)],
      tools: [cards('I read a book (some book) = Kitap okudum, I read the book = Kitabı okudum, I drank tea = Çay içtim, I drank the tea = Çayı içtim')],
    },
    {
      id: 'of', name: 'Ali’s car: two endings that hold hands', text: 'The owner takes -ın or -nın and the thing takes -ı or -sı: Ali’nin arabası.', needs: ['mine', 'object'],
      points: ['both words get an ending', 'owner first, then the thing', 'before another case the thing takes an n: arabasında'],
      explain: ['English marks the owner (Ali’s car). Turkish marks both: Ali’nin arabası is “of Ali, his car”. Leave one ending out and the link breaks.', 'It chains as far as you like: kardeşimin arkadaşının evi, my brother’s friend’s house.', 'When “his, her” is followed by a case, an n comes between: arabası → arabasında (in his car), evi → evinde (in her house). “My” and “your” don’t need it: evimde.', 'Uzbek: Alining mashinasi. The same two endings, the same order.'],
      problems: [p('mine', 4)], mixed: 'mine', asks: [say('Say “Ali’s car” (Ali, araba)', "Ali'nin arabası"), say('Say “in her house” (ev)', 'evinde', ['onun evinde'])],
      tools: [cards('Ayşe’s house = Ayşe’nin evi, the door of the house = evin kapısı, the colour of the car = arabanın rengi, my mother’s name = annemin adı')],
    },
    {
      id: 'order', name: 'The verb comes last', text: 'A plain Turkish sentence goes: who, when, where or what, verb. The verb closes it.', needs: ['object'],
      points: ['the verb is last', 'what describes stands before what it describes', 'the word right before the verb carries the weight'],
      explain: ['Ben yarın okula gideceğim: I tomorrow to-school will-go. You wait for the verb, and it tells you who, when and whether it happened at all.', 'Everything that describes comes first: küçük ev (small house), benim evim (my house), okula giden çocuk (the child who goes to school).', 'Because endings show each word’s job, the words before the verb can move. The place right before the verb is the strongest: Okula ben gidiyorum means it is me who is going.', 'An Uzbek speaker already thinks in this order: Men ertaga maktabga boraman.'],
      problems: [p('order', 1), p('order', 2), p('say', 2), p('order', 4)],
      asks: [say('Say “I am going to the park” (park, gitmek)', 'Parka gidiyorum', ['Ben parka gidiyorum'])],
      tools: [{ tool: 'order', data: { items: ['Ben', 'yarın', 'arkadaşımla', 'okula', 'gideceğim'] } }],
    },
    {
      id: 'now', name: 'What is happening: -yor', text: 'Take -mek off, add -ıyor in its four shapes, then the person: geliyorum, okuyorsun, görüyor.', needs: ['order', 'i-am'],
      points: ['stem + ıyor, iyor, uyor, üyor + person', 'the o in -yor never changes', 'a final a or e turns narrow: başla- → başlıyor', 'gitmek and yemek change: gidiyor, yiyor'],
      explain: ['Every dictionary verb ends in -mek or -mak. Take it off and you hold the stem: gel-, oku-, çalış-.', '-yor was once a verb of its own, which is why its o stays o in every word. After it the person is always the same: -um, -sun, nothing, -uz, -sunuz, -lar.', 'A stem ending in a or e can’t keep that wide vowel before y. It closes: bekle- → bekliyorum, anla- → anlıyorum, söyle- → söylüyorum.', 'Turkish uses it also where English says “I live, I know, I love”: Taşkent’te yaşıyorum, seni seviyorum.'],
      problems: [p('now', 1), p('now', 2), p('say', 1), p('hear', 2), p('read', 1)], mixed: 'usually', asks: [say('Say “I am waiting” (beklemek)', 'Bekliyorum', ['Ben bekliyorum']), say('Say “She is going” (gitmek)', 'Gidiyor', ['O gidiyor']), say('Say “I live in Tashkent” (yaşamak)', "Taşkent'te yaşıyorum", ["Ben Taşkent'te yaşıyorum"], true)],
      tools: [table(['Verb', 'I am …ing', 'What changed'], 'gelmek | geliyorum | nothing', 'okumak | okuyorum | u is already there', 'beklemek | bekliyorum | e → i', 'başlamak | başlıyorum | a → ı', 'gitmek | gidiyorum | t → d', 'yemek | yiyorum | e → i')],
    },
    {
      id: 'verb-not', name: 'Not doing and asking', text: '“Not” is -ma or -me inside the verb, right after the stem: gelmiyorum. A question puts mu after the verb: geliyor musun?', needs: ['now', 'not-and-question'],
      points: ['-ma, -me stands right after the stem', 'before -yor it narrows: gel-me- → gelmiyor', 'the question word is apart and takes the person', 'değil is not used with these verbs'],
      explain: ['The order inside a Turkish verb is fixed: stem, not, time, person. gel-mi-yor-um. Change one piece and the others stay.', 'The wide vowel of -me meets the rule you know and narrows before -yor: gelmiyorum, anlamıyorum, okumuyorum.', 'In a question the person moves to the small word: Geliyor musun? (Are you coming?) Çay içiyor musunuz? With “they” it stays on the verb: Geliyorlar mı?', 'Uzbek has the same -ma: kelmadim, and the same place for it.'],
      problems: [p('now', 3), p('say', 3), p('order', 3)], mixed: 'not-and-question', asks: [say('Say “I don’t understand” (anlamak)', 'Anlamıyorum', ['Ben anlamıyorum']), say('Ask politely “Do you know Turkish?” (Türkçe bilmek, siz)', 'Türkçe biliyor musunuz?', ['Siz Türkçe biliyor musunuz?'])],
      tools: [cards('I am not coming = Gelmiyorum, Are you coming? (sen) = Geliyor musun?, I don’t know = Bilmiyorum, I don’t understand = Anlamıyorum, Is she working? = Çalışıyor mu?')],
    },
    {
      id: 'past', name: 'What happened: -dı', text: 'For something you saw or know happened: stem + dı, di, du, dü (or tı, ti, tu, tü) + m, n, k: geldim, geldin, geldi, geldik.', needs: ['verb-not'],
      points: ['the persons are short: -m, -n, nothing, -k, -nız, -lar', '“we” is -k', 'd turns to t after f, s, t, k, ç, ş, h, p', 'the question word comes after the person: geldin mi?'],
      explain: ['Geldim is “I came” and also “I have come”. Turkish doesn’t separate them.', 'The past has its own short set of persons. The surprise is “we”: geldik, not -iz. Keep the two sets apart and you will never mix them: geliyoruz, but geldik.', 'The question word doesn’t split the verb here: Geldin mi? Gördünüz mü?', 'Uzbek is the same almost letter by letter: keldim, kelding, keldi, keldik, keldingiz, keldilar.'],
      problems: [p('past', 1), p('past', 2), p('past', 3), p('say', 2), p('hear', 3), p('read', 2)], mixed: 'heard', asks: [say('Say “We went home” (gitmek)', 'Eve gittik', ['Biz eve gittik']), say('Ask a friend “Did you see it?”, with only the verb (görmek)', 'Gördün mü?', ['Sen gördün mü?'], true)],
      tools: [table(['Who', 'gelmek', 'yapmak', 'görmek'], 'ben | geldim | yaptım | gördüm', 'sen | geldin | yaptın | gördün', 'o | geldi | yaptı | gördü', 'biz | geldik | yaptık | gördük', 'siz | geldiniz | yaptınız | gördünüz', 'onlar | geldiler | yaptılar | gördüler')],
    },
    {
      id: 'clock', name: 'Telling the time', text: 'Past the hour: üçü on geçiyor. To the hour: üçe on var. Half past: üç buçuk.', needs: ['numbers', 'object', 'to-from'],
      points: ['past: the hour takes -ı and the verb is geçiyor', 'to: the coming hour takes -a and the word is var', 'half is buçuk after the hour, but 12:30 is yarım', '“at” is geçe, kala, or -da on a full hour'],
      explain: ['Saat kaç? is “What time is it?” The answer is a small picture. Üçü on geçiyor: ten minutes are passing three. Three is the thing passed, so it takes -ı.', 'Üçe on var: to three there are ten. Three is where you are going, so it takes -a. The endings you know tell the time by themselves.', 'Buçuk means “and a half” and counts after the hour: üç buçuk is 3:30. Only 12:30 has its own word: yarım. A quarter is çeyrek.', 'To say when something happens, geçiyor turns into geçe and var into kala: Üçü on geçe geldim. On a full hour use -da: üçte, dörtte.'],
      problems: [p('time', 1), p('time', 2), p('time', 3), p('time', 4), p('hearnumber', 4)], asks: [say('Ask “What time is it?”', 'Saat kaç?'), say('It is 5:15. Say it in words', 'Beşi çeyrek geçiyor', ['Saat beşi çeyrek geçiyor'])],
      tools: [table(['Time', 'It is …', 'At …'], '3:00 | üç | üçte', '3:10 | üçü on geçiyor | üçü on geçe', '3:15 | üçü çeyrek geçiyor | üçü çeyrek geçe', '3:30 | üç buçuk | üç buçukta', '3:45 | dörde çeyrek var | dörde çeyrek kala')],
    },
    {
      id: 'usually', name: 'What I usually do: -r', text: 'For habits, general truths, offers and promises: içerim, okurum, gelirim. Thirteen short verbs break the vowel rule.', needs: ['now'],
      points: ['after a vowel only -r: okur', 'short verbs take -ar, -er: yapar, içer, and longer ones -ır, -ir, -ur, -ür: çalışır', 'thirteen short verbs take -ır as well: gelir, alır, verir', 'the negative is -maz, and “I” is -mam'],
      explain: ['Çay içiyorum is what I am doing. Çay içerim is what I do in life. And Çay içer misin? is an offer: would you like some tea?', 'The thirteen are almost all everyday verbs, so you hear them all the time: al-, bil-, bul-, dur-, gel-, gör-, kal-, ol-, öl-, san-, var-, ver-, vur-. Say them as a rhyme.', 'The negative is its own form: gelmez (doesn’t come). With “I” and “we” the z falls out: gelmem, gelmeyiz.', 'Uzbek has kelar, but it means “may come”. Turkish gelir is stronger: comes, will come, as a rule.'],
      problems: [p('aorist', 1), p('aorist', 2), p('aorist', 3), p('aorist', 4)], mixed: 'now', asks: [say('Offer a friend some tea (çay içmek)', 'Çay içer misin?', ['Sen çay içer misin?']), say('Say “I drink coffee every morning” (her sabah, kahve)', 'Her sabah kahve içerim', ['Ben her sabah kahve içerim', 'Her sabah kahve içiyorum']), say('Say “I don’t eat meat” as a habit (et yemek)', 'Et yemem', ['Ben et yemem', 'Et yemiyorum', 'Ben et yemiyorum'], true)],
      tools: [cards('almak: he takes = alır, bilmek: he knows = bilir, bulmak: he finds = bulur, durmak: he stops = durur, gelmek: he comes = gelir, görmek: he sees = görür, kalmak: he stays = kalır, olmak: it becomes = olur, ölmek: he dies = ölür, sanmak: he supposes = sanır, varmak: he arrives = varır, vermek: he gives = verir, vurmak: he hits = vurur')],
    },
    {
      id: 'future', name: 'What will happen: -ecek', text: 'Stem + acak or ecek + person: geleceğim, geleceksin, gelecek. Before a vowel the last k softens to ğ.', needs: ['past', 'soft'],
      points: ['-acak or -ecek by two-way harmony', 'k → ğ before “I” and “we”: geleceğim, geleceğiz', 'after a vowel a y: okuyacak', 'the long set of persons, as in -yor'],
      explain: ['Yarın geleceğim: I will come tomorrow. It covers “will” and “going to”.', 'The k at the end is an ordinary k, so it does what every k does before a vowel: gelecek but geleceğim. In fast speech people say something like “gelicem”, but they write it in full.', 'gitmek and yemek change here as well: gideceğim, yiyeceğim.', 'Gelecek is also the noun “the future”, as Uzbek kelajak is.'],
      problems: [p('future', 1), p('future', 2), p('future', 3), p('say', 3), p('hear', 4), p('read', 3)], asks: [say('Say “I will call you tomorrow” (yarın, aramak, sen)', 'Yarın seni arayacağım', ['Seni yarın arayacağım', 'Ben yarın seni arayacağım', 'Ben seni yarın arayacağım']), say('Say “We will go” (gitmek)', 'Gideceğiz', ['Biz gideceğiz'], true)],
      tools: [table(['Who', 'gelmek', 'okumak', 'gitmek'], 'ben | geleceğim | okuyacağım | gideceğim', 'sen | geleceksin | okuyacaksın | gideceksin', 'o | gelecek | okuyacak | gidecek', 'biz | geleceğiz | okuyacağız | gideceğiz')],
    },
    {
      id: 'want-can-must', name: 'Want, can, must', text: 'Want: gitmek istiyorum. Can: gidebilirim, cannot: gidemem. Must: gitmeliyim.', needs: ['usually', 'verb-not'],
      points: ['istemek takes the full verb before it: gitmek istiyorum', 'can is -abilir, and cannot is -amaz', 'must is -malı, -meli', 'a polite request is “can you”: açabilir misiniz?'],
      explain: ['With istemek the verb you want stays whole, and only istemek takes the person: Türkçe öğrenmek istiyorum.', '“Can” comes from bilmek, to know: gelebilirim. In the negative that part disappears: gelemem, gelemezsin, gelemez.', '-malı says something is right or needed: Gitmeliyim, I must go. For duty from outside people also say gitmem lazım.', 'A question with “can” is the polite way to ask: Kapıyı açabilir misiniz? Could you open the door?'],
      problems: [p('can', 1), p('can', 2), p('can', 3), p('can', 4), p('say', 4), p('read', 4)], asks: [say('Say “I want to learn Turkish” (öğrenmek)', 'Türkçe öğrenmek istiyorum', ['Ben Türkçe öğrenmek istiyorum']), say('Ask a stranger to open the window, with “can” (pencere, açmak)', 'Pencereyi açabilir misiniz?', ['Pencereyi açabilir misiniz lütfen?', 'Lütfen pencereyi açabilir misiniz?']), say('Say “I must go” (gitmek)', 'Gitmeliyim', ['Ben gitmeliyim', 'Gitmem lazım', 'Gitmem gerek', 'Gitmem gerekiyor'], true)],
      tools: [cards('I want to come = Gelmek istiyorum, I can come = Gelebilirim, I cannot come = Gelemem, I must come = Gelmeliyim, May I come in? = Girebilir miyim?')],
    },
    {
      id: 'if', name: 'If: -sa, -se', text: 'Take the “usually” form and add -sa or -se with a short person: gelirsem if I come, gelmezse if she doesn’t come.', needs: ['usually', 'future'],
      points: ['usual form + sa or se + m, n, k', 'the “if” half comes first', 'the other half is usually future', 'eğer can stand at the start, but the ending does the work'],
      explain: ['Yağmur yağarsa evde kalacağım: if it rains, I will stay at home. The ending on the verb is the whole “if”.', 'Eğer at the front only warns the listener that a condition is coming. You can’t use it without the ending.', '-sa takes the short persons of the past: gelirsem, gelirsen, gelirse, gelirsek.', 'Uzbek kelsam, kelsang, kelsa is built in the same way, only without the -r.'],
      problems: [p('if', 1), p('if', 2), p('if', 3)], asks: [say('Say “If you want, we will go” (istemek, sen; gitmek)', 'İstersen gideriz', ['İstersen gideceğiz', 'Eğer istersen gideriz', 'Eğer istersen gideceğiz', 'İstersen biz gideriz'])],
      tools: [cards('if I go = gidersem, if you want (sen) = istersen, if it rains = yağmur yağarsa, if there is time = vakit olursa, if she doesn’t come = gelmezse')],
    },
    {
      id: 'heard', name: 'What I was told: -mış', text: 'For news you didn’t see yourself, or something you notice only now: gelmiş, it seems she has come.', needs: ['past'],
      points: ['-dı: I saw it or I am sure', '-mış: somebody told me, or I see the result', 'it takes the long persons: gelmişsin'],
      explain: ['Yağmur yağdı: it rained, I was there. Yağmur yağmış: it has rained, the street is wet, I didn’t see it.', 'Turkish makes you say how you know. That is why fairy tales are told with -mış: Bir varmış, bir yokmuş (once there was, once there was not).', 'It is also the form of surprise and compliments: Çok güzel olmuş! It has turned out beautifully!', 'Uzbek has the same thought in emish: U kelgan emish.'],
      problems: [p('heard', 1), p('heard', 2)], mixed: 'past', asks: [say('Somebody told you that Ali went home. Say it (Ali, ev, gitmek)', 'Ali eve gitmiş'), know('Which past would you use for something you saw yourself, -dı or -mış?', '-dı', ['dı', '-di', 'di'])],
      tools: [table(['How I know', 'Form', 'Example'], 'I saw it | -dı | Ali geldi', 'I was told | -mış | Ali gelmiş', 'I see the result | -mış | Yağmur yağmış')],
    },
    {
      id: 'compare', name: 'Bigger, the biggest', text: 'More is daha, the most is en. What you compare with takes -dan or -den: Bu ev o evden daha büyük.', needs: ['to-from', 'order'],
      points: ['daha before the adjective is “more”', 'en before the adjective is “most”', '“than” is -dan or -den on the other thing'],
      explain: ['Adjectives never change in Turkish. güzel (beautiful), daha güzel, en güzel: one word in front does it.', '“Than” is the ending “from”: you measure the distance from the other thing. İstanbul Ankara’dan daha büyük, Istanbul is bigger than Ankara.', 'When it is clear, daha can go: Bu ev o evden büyük.', 'Uzbek also compares with -dan: Bu uy u uydan katta.'],
      problems: [p('order', 4)], asks: [say('Say “This book is better than that book” (iyi)', 'Bu kitap o kitaptan daha iyi', ['Bu kitap o kitaptan iyi', 'Bu kitap şu kitaptan daha iyi']), say('Say “the most beautiful city” (güzel, şehir)', 'en güzel şehir')],
      tools: [cards('big = büyük, bigger = daha büyük, the biggest = en büyük, cheaper than this = bundan daha ucuz, better than me = benden daha iyi, the best friend = en iyi arkadaş')],
    },
    {
      id: 'why', name: 'Because and in order to', text: 'için means “for”. After a noun: senin için, for you. After a full verb: öğrenmek için, in order to learn. çünkü is “because”.', needs: ['want-can-must'],
      points: ['için stands after its word', 'verb with -mek + için gives a purpose', 'çünkü starts the second half, as in English'],
      explain: ['Neden? and Niçin? both ask “why?”. The easy answer starts with çünkü: Gelmedim, çünkü hastaydım. I didn’t come because I was ill.', 'için comes after what it belongs to, as every small word does in Turkish: çocuklar için, for the children.', 'With a full verb it gives a purpose: Türkçe öğrenmek için geldim, I came to learn Turkish.', 'It is Uzbek uchun, in the same place: o‘rganish uchun.'],
      problems: [p('order', 4)], asks: [say('Say “I came to learn Turkish” (öğrenmek, gelmek)', 'Türkçe öğrenmek için geldim', ['Ben Türkçe öğrenmek için geldim']), say('Say “for you”, to a friend', 'senin için')],
      tools: [cards('for me = benim için, for the children = çocuklar için, in order to work = çalışmak için, because I was ill = çünkü hastaydım')],
    },
    {
      id: 'talk', name: 'A first conversation', text: 'Say who you are, where you are from, what you do and why you are learning, and ask the same back.', needs: ['hello', 'now', 'why', 'past'],
      points: ['Adım … is “my name is”', 'Nerelisiniz? asks where somebody is from, and the answer ends in -lıyım', 'Ya siz? sends the question back', 'Tekrar eder misiniz? asks to hear it again'],
      explain: ['Merhaba, adım Madina. Taşkentliyim. Üniversitede okuyorum. Türkçe öğreniyorum, çünkü İstanbul’da çalışmak istiyorum. Five short sentences, and you have used most of what is in this pack.', '-lı after a place says where somebody belongs: Taşkentliyim, İstanbullusunuz. Uzbek has -lik: toshkentlikman.', 'Keep three sentences ready for when you get lost: Anlamadım (I didn’t understand). Tekrar eder misiniz? (Could you repeat it?) Biraz yavaş konuşur musunuz? (Could you speak a little slowly?)', 'A conversation is not a speech. After each answer give the question back: Ya siz? to a stranger, Ya sen? to a friend.'],
      problems: [p('hear', 3), p('hear', 4), p('read', 4), p('say', 4)], asks: [say('Say “I am from Tashkent” in one word', 'Taşkentliyim', ['Ben Taşkentliyim']), say('Ask a stranger “Where are you from?” in one word', 'Nerelisiniz?', ['Siz nerelisiniz?']), say('Say “I didn’t understand”', 'Anlamadım', ['Ben anlamadım']), say('Ask politely to hear it again', 'Tekrar eder misiniz?', ['Tekrar edebilir misiniz?', 'Lütfen tekrar eder misiniz?', 'Tekrar eder misiniz lütfen?'], true)],
      tools: [{ tool: 'order', data: { items: ['Merhaba, adım Madina.', 'Memnun oldum. Nerelisiniz?', 'Taşkentliyim. Ya siz?', 'Ben Ankaralıyım. Ne iş yapıyorsunuz?', 'Öğrenciyim. Türkçe öğreniyorum.'] } }, voice('Introduce yourself in five sentences: name, city, work or study, why Turkish, and one question')],
    },
  ],
};
export default pack;
