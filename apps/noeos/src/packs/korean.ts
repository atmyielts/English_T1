// Korean from zero: the letters in small groups, each used in real words at once, then the grammar a first conversation needs.
import type { Pack, PackAsk } from './types.ts';

const say = (ask: string, answer: string, accept: string[] = [], held = false): PackAsk => ({ kind: 'use', ask, answer, accept, check: 'text', lang: 'ko-KR', ...(held ? { held: true } : {}) });
const know = (ask: string, answer: string, accept: string[] = []): PackAsk => ({ kind: 'recall', ask, answer, accept, check: 'text' });
/** A word to read aloud in the head and write in Latin letters, with the usual slip where there is one. */
const read = (word: string, answer: string, slip?: [string, string]): PackAsk => ({ kind: 'use', ask: `Read this and write it in Latin letters: ${word}`, answer, check: 'text', ...(slip ? { slips: [{ id: 'ko.read', answer: slip[0], says: slip[1] }] } : {}) });
const hear = (word: string, en: string, slip: [string, string]): PackAsk => ({ kind: 'use', ask: `Listen and write the word. It means “${en}”`, answer: word, check: 'text', say: word, lang: 'ko-KR', slips: [{ id: 'ko.ear', answer: slip[0], says: slip[1] }] });
const cards = (s: string) => ({ tool: 'cards', data: { cards: s.split(', ').map((x) => { const [front, back] = x.split(' = '); return { front, back }; }) } });
const table = (head: string[], ...rows: string[]) => ({ tool: 'table', data: { head, rows: rows.map((r) => r.split(' | ')) } });
const voice = (title: string) => ({ tool: 'voice', data: { title, takes: [] } });
const p = (kind: string, level: number) => ({ kind: `ko.${kind}`, level });

const pack: Pack = {
  id: 'korean', name: 'Korean', field: 'language', lang: 'ko-KR', hours: 55,
  what: 'From not knowing one letter to a first real conversation. The Korean alphabet was designed to be learned quickly, so you start reading on the first page.',
  pages: [
    { title: 'Your first letters', intro: 'Six small groups. After each one there are real words you can read. Don’t rush: read every word aloud.', ideas: ['blocks', 'letters-1', 'letters-2', 'letters-3', 'letters-4', 'letters-5'] },
    { title: 'Reading anything', intro: 'Letters below, double letters, joined vowels, and what sounds do when they meet.', ideas: ['below', 'double', 'joined-vowels', 'linking', 'nose'] },
    { title: 'Who I am, what there is', intro: 'Politeness first, because every Korean sentence carries it.', ideas: ['polite', 'topic', 'i-am', 'have', 'numbers', 'counting'] },
    { title: 'What I do', intro: 'The verb closes the sentence, and its ending tells the time and the respect.', ideas: ['object', 'present', 'places', 'time', 'past', 'not'] },
    { title: 'Saying what you mean', intro: 'Verbs that change, wishes, plans, reasons, and a conversation of your own.', ideas: ['changing', 'want-can', 'future', 'asking', 'joining', 'talk'] },
  ],
  ideas: [
    {
      id: 'blocks', name: 'How a block is built', text: 'Korean letters are written together in squares. One square is one syllable: a consonant first, then a vowel, and sometimes one more consonant below.',
      points: ['one block is one syllable', 'a block always starts with a consonant', 'a standing vowel goes to the right, a flat vowel goes underneath'],
      explain: ['Korean looks like Chinese from far away, but it is an alphabet of 24 basic letters. King Sejong gave it to the country in 1446 so that ordinary people could read.', 'Take ㄴ (n) and ㅏ (a). You don’t write them one after another. You fit them into one square: 나, “na”. That square is said in one breath.', 'Where the vowel goes depends on its shape. A standing vowel such as ㅏ or ㅣ goes to the right: 나, 니. A flat vowel such as ㅗ goes underneath: 노.', 'You read a block from the top left, then the vowel, then what is below. 한 is ㅎ, ㅏ, ㄴ: han.', 'To type Korean, add the Korean keyboard in the settings of your phone or computer. You press the letters one by one and the blocks build themselves.'],
      problems: [p('block', 1)], asks: [know('How many syllables are in 아버지?', '3', ['three']), say('Put ㄴ and ㅏ into one block', '나')],
      tools: [table(['Letters', 'Block', 'Sound', 'Where the vowel goes'], 'ㄴ + ㅏ | 나 | na | right', 'ㄴ + ㅣ | 니 | ni | right', 'ㄴ + ㅗ | 노 | no | under', 'ㄴ + ㅜ | 누 | nu | under')],
    },
    {
      id: 'letters-1', name: 'Group 1: ㅏ ㅗ ㅣ with ㅇ ㄴ ㅁ', text: 'ㅏ is a, ㅗ is o, ㅣ is i. ㄴ is n, ㅁ is m. ㅇ at the top is silent: it only holds the place.', needs: ['blocks'],
      points: ['ㅏ points right, ㅗ points up, ㅣ stands alone', 'ㄴ shows the tongue touching behind the teeth', 'ㅇ at the top has no sound'],
      explain: ['The shapes are drawn from the mouth. ㄴ is the tongue going up behind the teeth, exactly where you say n. ㅁ is the closed mouth of m.', 'A block can’t start with a vowel, so when there is no consonant, ㅇ keeps the place empty: 아 is just “a”, 오 is “o”, 이 is “i”.', 'You can read already: 아이 (child), 나 (I, me), 이모 (aunt, mother’s sister), 오이 (cucumber).'],
      problems: [p('block', 1), p('sound', 1)], mixed: 'letters-2', asks: [read('아이', 'ai', ['ngai', 'ㅇ is silent at the top of a block']), read('이모', 'imo', ['ima', 'ㅗ points up: it is o']), say('Write “na” in Korean letters', '나', [], true)],
      tools: [cards('ㅏ = a, ㅗ = o, ㅣ = i, ㄴ = n, ㅁ = m, ㅇ at the top = silent, 아이 = ai: child, 오이 = oi: cucumber, 이모 = imo: aunt, 나 = na: I')],
    },
    {
      id: 'letters-2', name: 'Group 2: ㅓ ㅜ ㅡ with ㄱ ㄷ ㄹ', text: 'ㅓ is an open o (written eo), ㅜ is u, ㅡ is u with flat lips (written eu). ㄱ is g, ㄷ is d, ㄹ is between r and l.', needs: ['letters-1'],
      points: ['ㅓ points left, ㅜ points down, ㅡ lies flat', 'eo and eu are each one sound, not two', 'ㄱ at the start of a word is close to k, between vowels it is g'],
      explain: ['Vowels come in mirror pairs. ㅏ points right and ㅓ left, ㅗ points up and ㅜ down. If you know one, you know its partner.', 'ㅓ is the vowel people miss. Say “o” and open your mouth wider, without rounding your lips. ㅡ is close to the Russian ы: say “u” and smile.', 'ㄱ is soft. Koreans don’t hear a difference between a light k and g, so 고기 (meat) starts almost like k and has a clear g in the middle. The same is true for ㄷ.', 'Now read: 나무 (tree), 나라 (country), 다리 (leg, bridge), 머리 (head), 누나 (older sister of a man), 구두 (dress shoes), 고기 (meat).'],
      problems: [p('block', 1), p('sound', 1), p('sound', 2)], mixed: 'letters-1', asks: [read('나무', 'namu', ['namo', 'ㅜ points down: it is u']), read('머리', 'meori', ['mari', 'ㅓ points left: it is eo']), read('고기', 'gogi', ['guki', 'ㅗ points up: it is o']), hear('나라', 'country', ['너라', 'Listen to the first vowel: it is wide open, ㅏ'])],
      tools: [cards('ㅓ = eo, ㅜ = u, ㅡ = eu, ㄱ = g, ㄷ = d, ㄹ = r or l, 나무 = namu: tree, 나라 = nara: country, 다리 = dari: bridge or leg, 머리 = meori: head, 구두 = gudu: shoes, 고기 = gogi: meat')],
    },
    {
      id: 'letters-3', name: 'Group 3: ㅂ ㅅ ㅈ ㅎ', text: 'ㅂ is b, ㅅ is s, ㅈ is j, ㅎ is h. Before ㅣ, ㅅ sounds like sh.', needs: ['letters-2'],
      points: ['ㅂ is ㅁ with two horns: both are made with the lips', 'ㅈ is ㅅ with a roof', '시 is said “shi” but written si'],
      explain: ['Letters made in the same place look alike. ㅁ and ㅂ both use the lips. ㅅ and ㅈ both use the teeth, and ㅈ is ㅅ with one more line.', 'ㅅ before ㅣ is said almost like “sh”: 시 is “shi”. In Latin letters it is still written si.', 'Now you can read: 바지 (trousers), 버스 (bus), 모자 (hat), 지도 (map), 하나 (one), 소 (cow), 바나나 (banana), 어머니 (mother), 아버지 (father).', '버스 is “bus”. Korean has very many words from English, spelled as Koreans hear them. Read them aloud and they often open by themselves.'],
      problems: [p('block', 1), p('letters', 1), p('sound', 2)], asks: [read('어머니', 'eomeoni', ['omoni', 'ㅓ is written eo, to keep it apart from ㅗ']), read('바지', 'baji', ['baci', 'ㅈ is j']), know('버스 is a word from English. Which one?', 'bus')],
      tools: [cards('ㅂ = b, ㅅ = s, ㅈ = j, ㅎ = h, 바지 = baji: trousers, 버스 = beoseu: bus, 모자 = moja: hat, 하나 = hana: one, 어머니 = eomeoni: mother, 아버지 = abeoji: father'), voice('Read aloud: 나무, 머리, 버스, 모자, 어머니, 아버지')],
    },
    {
      id: 'letters-4', name: 'Group 4: letters with breath ㅋ ㅌ ㅍ ㅊ', text: 'One more line means more air: ㄱ → ㅋ (k), ㄷ → ㅌ (t), ㅂ → ㅍ (p), ㅈ → ㅊ (ch).', needs: ['letters-3'],
      points: ['each is a letter you know with a line added', 'hold a sheet of paper in front of your mouth: it should move', 'the difference changes the meaning'],
      explain: ['This is where the alphabet shows how clever it is. Add a stroke and you add breath. ㄱ becomes ㅋ, ㄷ becomes ㅌ, ㅈ becomes ㅊ.', 'Hold a piece of paper before your lips. For ㅂ it hardly moves. For ㅍ it jumps.', 'It matters: 발 is a foot and 팔 is an arm. 자요 is “I sleep” and 차요 is “it is cold to touch”.', 'Read: 코 (nose), 커피 (coffee), 토마토 (tomato), 포도 (grapes), 치마 (skirt), 기차 (train).'],
      problems: [p('block', 1), p('sound', 1), p('sound', 2), p('hear', 1)], mixed: 'double', asks: [read('커피', 'keopi', ['kopi', 'ㅓ is written eo']), read('기차', 'gicha', ['gija', 'ㅊ has an extra line: ch, with breath']), hear('포도', 'grapes', ['보도', 'The first sound has breath: ㅍ, not ㅂ'])],
      tools: [table(['Soft', 'With breath', 'Example', 'It means'], 'ㄱ | ㅋ | 커피 | coffee', 'ㄷ | ㅌ | 토마토 | tomato', 'ㅂ | ㅍ | 포도 | grapes', 'ㅈ | ㅊ | 기차 | train')],
    },
    {
      id: 'letters-5', name: 'Group 5: y-vowels, and ㅐ ㅔ', text: 'A second short line adds y: ㅑ ya, ㅕ yeo, ㅛ yo, ㅠ yu. ㅐ is ae and ㅔ is e, and today they sound almost the same.', needs: ['letters-4'],
      points: ['two short lines mean y', 'ㅐ is ㅏ and ㅣ together, ㅔ is ㅓ and ㅣ together', 'ㅐ and ㅔ are told apart in writing, hardly in speech'],
      explain: ['ㅏ with one more short line is ㅑ. The same for ㅓ → ㅕ, ㅗ → ㅛ, ㅜ → ㅠ. No new shapes to learn, only one more line.', 'ㅐ and ㅔ were once two different sounds. Most Koreans now say both like the e in “bed”. That is why you learn the spelling together with the word: 새 (bird) but 가게 (shop).', 'Read: 우유 (milk), 여자 (woman), 야구 (baseball), 요리 (cooking), 여우 (fox), 노래 (song), 새 (bird), 가게 (shop).', 'With this you know every basic vowel and consonant of Korean.'],
      problems: [p('block', 1), p('letters', 1), p('sound', 1), p('hear', 2)], asks: [read('우유', 'uyu', ['uu', 'Two short lines mean y: ㅠ is yu']), read('여자', 'yeoja', ['yoja', 'ㅕ is yeo. ㅛ would be yo']), read('노래', 'norae', ['nore', 'ㅐ is written ae']), say('Write “uyu” (milk) in Korean', '우유', [], true)],
      tools: [cards('ㅑ = ya, ㅕ = yeo, ㅛ = yo, ㅠ = yu, ㅐ = ae, ㅔ = e, 우유 = uyu: milk, 여자 = yeoja: woman, 요리 = yori: cooking, 노래 = norae: song, 가게 = gage: shop')],
    },
    {
      id: 'below', name: 'The letter below', text: 'A consonant can stand under the block and close it. There ㅇ is ng, and there are only seven closing sounds: k, n, t, l, m, p, ng.', needs: ['letters-5'],
      points: ['ㅇ is silent at the top but ng below', 'ㄹ below is l', 'many letters share one closing sound: ㅅ, ㅈ, ㅊ, ㅌ all close as t', 'the sound is cut, not released'],
      explain: ['산 is ㅅ, ㅏ and ㄴ below: san (mountain). 강 is ㄱ, ㅏ and ㅇ below: gang (river). The same circle that was silent at the top is “ng” below.', 'Closing sounds are held, not let go. In 밥 (rice) your lips close for the last ㅂ and stay closed. In 책 (book) the k is swallowed.', 'Because the sound is cut, many letters end up the same. 옷 (clothes), 꽃 (flower) and 끝 (end) all close with a t you can hardly hear.', 'Read: 한국 (Korea), 사람 (person), 물 (water), 집 (house), 친구 (friend), 선생님 (teacher), 김치 (kimchi), 안녕하세요 (hello).'],
      problems: [p('block', 2), p('block', 3), p('letters', 2), p('letters', 3), p('sound', 3), p('hear', 1)], asks: [read('한국', 'hanguk', ['hangug', 'A closing ㄱ is written k']), read('사람', 'saram', ['salam', 'Between two vowels ㄹ is r']), read('강', 'gang', ['ga', 'ㅇ below is ng']), hear('문', 'door', ['물', 'The word ends with ㄴ. With ㄹ it is water'])],
      tools: [table(['Below', 'Said as', 'Word', 'It means'], 'ㄱ ㅋ ㄲ | k | 책 | book', 'ㄴ | n | 산 | mountain', 'ㄷ ㅌ ㅅ ㅆ ㅈ ㅊ | t | 꽃 | flower', 'ㄹ | l | 물 | water', 'ㅁ | m | 사람 | person', 'ㅂ ㅍ | p | 집 | house', 'ㅇ | ng | 강 | river')],
    },
    {
      id: 'double', name: 'Tight sounds: ㄲ ㄸ ㅃ ㅆ ㅉ', text: 'A doubled letter is said tight and without breath: 빵 (bread), 딸 (daughter), 아빠 (dad).', needs: ['below'],
      points: ['three steps: soft ㅂ, with breath ㅍ, tight ㅃ', 'the throat is tense and no air comes out', '방 is a room and 빵 is bread'],
      explain: ['Korean has three kinds of p where English has one. ㅂ is relaxed, ㅍ has a puff of air, ㅃ is squeezed out with no air at all.', 'To find the tight sound, say “spy” and drop the s. The p that is left is close to ㅃ.', 'The set 달 (moon), 탈 (mask), 딸 (daughter) shows why it is worth the trouble. Listen to the vowel too: after a tight sound the voice starts high and clean.', 'Read: 빵 (bread), 오빠 (older brother of a woman), 토끼 (rabbit), 꼬리 (tail), 딸기 (strawberry), 아저씨 (a middle-aged man).'],
      problems: [p('block', 4), p('hear', 1), p('hear', 2)], mixed: 'letters-4', asks: [read('아빠', 'appa', ['apa', 'The doubled letter is written twice']), hear('빵', 'bread', ['방', 'The first sound is tight: ㅃ. With ㅂ it is a room']), hear('딸', 'daughter', ['달', 'The first sound is tight: ㄸ. With ㄷ it is the moon'])],
      tools: [table(['Soft', 'With breath', 'Tight'], '달 moon | 탈 mask | 딸 daughter', '불 fire | 풀 grass | 뿔 horn', '자요 I sleep | 차요 it is cold | 짜요 it is salty'), voice('Say each row three times: 달, 탈, 딸. 불, 풀, 뿔. 자요, 차요, 짜요')],
    },
    {
      id: 'joined-vowels', name: 'Vowels joined together', text: 'Two vowels in one block slide together: ㅘ wa, ㅝ wo, ㅟ wi, ㅚ oe, ㅢ ui.', needs: ['below'],
      points: ['read the flat vowel first, then the standing one, quickly', 'ㅚ, ㅙ and ㅞ are all said “we” by most people', 'ㅢ at the start of a word is said in two quick steps'],
      explain: ['ㅗ and ㅏ in one block make ㅘ: say “o-a” fast and you hear “wa”. ㅜ and ㅓ make ㅝ, “wo”. ㅜ and ㅣ make ㅟ, “wi”.', 'You can always take them apart with your eyes: the flat part is underneath, the standing part on the right. 과 is ㄱ, ㅗ, ㅏ.', 'ㅚ is written oe, but most Koreans say “we”: 회사 (company) sounds like “hwesa”.', 'Read: 사과 (apple), 의사 (doctor), 회사 (company), 귀 (ear), 돼지 (pig), 병원 (hospital), 영화 (film).'],
      problems: [p('block', 4), p('sound', 2), p('hear', 2)], asks: [read('사과', 'sagwa', ['sagoa', 'ㅗ and ㅏ slide together into wa']), read('의사', 'uisa', ['isa', 'ㅢ is written ui']), read('병원', 'byeongwon', ['byeonguon', 'ㅜ and ㅓ slide together into wo'])],
      tools: [cards('ㅘ = wa, ㅝ = wo, ㅟ = wi, ㅚ = oe (said “we”), ㅙ = wae, ㅞ = we, ㅢ = ui, 사과 = sagwa: apple, 회사 = hoesa: company, 귀 = gwi: ear, 돼지 = dwaeji: pig')],
    },
    {
      id: 'linking', name: 'Sounds move into an empty place', text: 'When a block ends in a consonant and the next one starts with silent ㅇ, the consonant moves over: 한국어 is said 한구거.', needs: ['below'],
      points: ['the spelling stays, only the sound moves', 'the letter below fills the empty ㅇ', 'ㅎ falls silent there: 좋아요 is said 조아요', 'ㄷ and ㅌ before 이 become ji and chi: 같이 is said 가치'],
      explain: ['The silent ㅇ is an empty chair, and the consonant below the block before it sits down in it. 음악 (music) is said 으막, 먹어요 (I eat) is said 머거요.', 'Koreans don’t change the spelling, so you can always see the word: 먹 is “eat” in every form, whatever happens to its sound.', 'With two letters below, the second one moves: 읽어요 (I read) is said 일거요, 앉아요 (I sit) is said 안자요.', 'ㅎ is too weak to move. It simply disappears: 좋아요 is said 조아요.', 'This is why a sentence you can read may be hard to hear. Listen for whole words, not for blocks.'],
      problems: [p('sound', 4), p('hear', 2), p('hear', 3)], mixed: 'nose', asks: [read('한국어', 'hangugeo', ['hangukeo', 'ㄱ moves into the empty ㅇ and becomes g']), read('음악', 'eumak', ['eumag', 'A closing ㄱ is written k']), read('같이', 'gachi', ['gati', 'ㅌ before 이 becomes chi']), know('Which letter in 좋아요 is not heard?', 'ㅎ')],
      tools: [table(['Written', 'Said', 'It means'], '한국어 | 한구거 | Korean language', '음악 | 으막 | music', '먹어요 | 머거요 | I eat', '읽어요 | 일거요 | I read', '좋아요 | 조아요 | it is good', '같이 | 가치 | together')],
    },
    {
      id: 'nose', name: 'Sounds that go through the nose', text: 'Before ㄴ or ㅁ a stopped k, t, p turns into ng, n, m: 감사합니다 is said 감사함니다. ㄴ next to ㄹ becomes a double l: 연락 is said 열락.', needs: ['linking'],
      points: ['k → ng, t → n, p → m before ㄴ and ㅁ', 'it is in every polite sentence: 합니다 is said 함니다', 'ㄴ and ㄹ side by side are said as ll'],
      explain: ['Try to say “hap-ni-da” quickly. Your lips are closed for p, and the next sound needs air through the nose. The easy way is m: “hamnida”. Koreans take the easy way every time.', 'So 입니다 is said 임니다, 한국말 (Korean speech) is said 한궁말, 작년 (last year) is said 장년.', 'ㄴ and ㄹ don’t like to be neighbours. They both turn into l: 설날 (Lunar New Year) is said 설랄.', 'You don’t need to think about it while speaking. Say it fast and lazily, and it comes out right.'],
      problems: [p('sound', 4), p('hear', 3)], mixed: 'linking', asks: [read('감사합니다', 'gamsahamnida', ['gamsahapnida', 'Before ㄴ the closed ㅂ goes through the nose and becomes m']), read('작년', 'jangnyeon', ['jaknyeon', 'Before ㄴ the closed ㄱ becomes ng']), read('설날', 'seollal', ['seolnal', 'ㄴ and ㄹ side by side are both said l'])],
      tools: [cards('감사합니다 = 감사함니다: thank you, 입니다 = 임니다: is, 한국말 = 한궁말: Korean speech, 작년 = 장년: last year, 국물 = 궁물: broth, 설날 = 설랄: Lunar New Year'), voice('Say it fast and softly: 감사합니다. 한국 사람입니다.')],
    },
    {
      id: 'polite', name: 'Every sentence shows respect', text: 'The ending says how you treat the listener. 해요 is polite and everyday, 합니다 is formal, and the bare form is only for close friends.', needs: ['nose'],
      points: ['해요 style ends in 요 and is safe almost everywhere', '합니다 style is for speeches, news, work and first meetings', 'no 요 means close friends or children', '안녕하세요 is hello, 감사합니다 is thank you'],
      explain: ['In Korean you can’t say a sentence without showing who is listening. The words stay, the ending changes: 가요, 갑니다 and 가 all mean “I go”.', 'Learn 해요 first. It is warm and polite, and you can use it with a shopkeeper, a colleague or somebody you just met. Leave the bare form until a friend invites you to it.', 'Some greetings are fixed: 안녕하세요 (hello), 감사합니다 or 고마워요 (thank you), 죄송합니다 (I am sorry), 네 (yes), 아니요 (no).', 'Goodbye depends on who leaves. To somebody who stays: 안녕히 계세요. To somebody who goes: 안녕히 가세요.'],
      problems: [p('formal', 1)], asks: [say('Say “hello” politely', '안녕하세요', ['안녕하세요?', '안녕하십니까']), say('Say “thank you” politely', '감사합니다', ['고마워요', '고맙습니다', '감사해요']), say('You are leaving a shop and the shopkeeper stays. Say goodbye', '안녕히 계세요', ['안녕히계세요'], true)],
      tools: [cards('안녕하세요 = Hello, 감사합니다 = Thank you, 죄송합니다 = I am sorry, 네 = Yes, 아니요 = No, 안녕히 계세요 = Goodbye (to the one who stays), 안녕히 가세요 = Goodbye (to the one who leaves), 반갑습니다 = Nice to meet you')],
    },
    {
      id: 'topic', name: 'What we are talking about: 은, 는', text: '은 or 는 after a word says “as for this”. After a consonant 은, after a vowel 는: 저는, 선생님은.', needs: ['polite'],
      points: ['은 after a consonant and 는 after a vowel', 'it names the topic, often at the start', 'it can set one thing against another'],
      explain: ['Korean puts small endings after nouns to show their job. The first is 은 or 는: “as for …”. 저는 is “as for me”. 저 is the polite word for I.', 'Which of the two you use depends only on the last sound. 선생님 closes with ㅁ, so 선생님은. 저 is open, so 저는. The language avoids two consonants or two vowels crashing.', 'It also compares: 커피는 좋아해요. 차는 안 좋아해요. Coffee I like. Tea I don’t.', 'If it is clear who you mean, leave it out. Korean doesn’t repeat what both people know.'],
      problems: [p('particle', 1), p('fix', 1)], mixed: 'have', asks: [say('Say “as for me” politely', '저는'), say('Add 은 or 는 to 한국 (Korea)', '한국은', ['은'])],
      tools: [table(['Word', 'Last sound', 'With the topic ending'], '저 (I) | vowel | 저는', '친구 (friend) | vowel | 친구는', '선생님 (teacher) | consonant | 선생님은', '한국 (Korea) | consonant | 한국은')],
    },
    {
      id: 'i-am', name: 'I am, I am not', text: '“Is” is 이에요 after a consonant and 예요 after a vowel, joined to the noun: 학생이에요. “Is not” is 이 or 가 아니에요.', needs: ['topic'],
      points: ['이에요 after a consonant, 예요 after a vowel', 'it is written together with the noun', 'the opposite is 이 or 가 with 아니에요', 'one form for I, you, he, we and they'],
      explain: ['저는 학생이에요: I am a student. The same 이에요 serves for every person, so there is nothing more to learn.', 'The formal form is 입니다 after anything: 학생입니다, 의사입니다.', 'For “not”, the noun takes 이 or 가 and then 아니에요: 저는 의사가 아니에요, I am not a doctor.', 'Watch the spelling. It is 예요 after a vowel, but 아니에요 with 에. Koreans themselves mix these up.'],
      problems: [p('be', 1), p('be', 2), p('particle', 3)], asks: [say('Say “I am a student” (학생)', '저는 학생이에요', ['학생이에요', '저는 학생입니다', '학생입니다']), say('Say “I am not a teacher” (선생님)', '저는 선생님이 아니에요', ['선생님이 아니에요', '저는 선생님이 아닙니다', '선생님이 아닙니다'])],
      tools: [cards('I am a doctor = 저는 의사예요, I am a student = 저는 학생이에요, It is a book = 책이에요, It is coffee = 커피예요, I am not a student = 저는 학생이 아니에요')],
    },
    {
      id: 'have', name: 'There is, I have: 있어요', text: '있어요 means “there is” and also “I have”. Its opposite is 없어요. What exists takes 이 or 가.', needs: ['i-am'],
      points: ['이 after a consonant and 가 after a vowel', '이, 가 mark who or what the sentence is about, often something new', '있어요 and 없어요 are a pair: no 안 with 있어요', '저 with 가 becomes 제가'],
      explain: ['저는 시간이 있어요: as for me, time exists. That is how Korean says “I have time”. The thing you have is the one that exists, so it takes 이 or 가.', '이 or 가 points at who or what does it, often for the first time. 은 or 는 takes something known and says more about it. 누가 와요? Who is coming? 민수가 와요. It is Minsu.', 'The opposite is a word of its own: 없어요, there is none. In a shop: 우유 있어요? 없어요.', 'Some words grow together with it: 맛있어요 (it is tasty) is “taste exists”, 재미있어요 (it is fun) is “fun exists”.'],
      problems: [p('particle', 1), p('be', 3), p('not', 3)], mixed: 'topic', asks: [say('Say “I have a question” (질문)', '저는 질문이 있어요', ['질문이 있어요', '질문 있어요', '저는 질문 있어요', '질문이 있습니다', '저는 질문이 있습니다']), say('Say “There is no water” (물)', '물이 없어요', ['물 없어요', '물이 없습니다']), say('Say “it is tasty” in one word', '맛있어요', ['맛있습니다'], true)],
      tools: [cards('I have time = 시간이 있어요, I have no money = 돈이 없어요, There is a problem = 문제가 있어요, It is tasty = 맛있어요, It is not tasty = 맛없어요, It is fun = 재미있어요')],
    },
    {
      id: 'numbers', name: 'Two rows of numbers', text: 'Korean counts in two ways. 일, 이, 삼 are for money, dates, minutes and phone numbers. 하나, 둘, 셋 are for things, people and hours.', needs: ['polite'],
      points: ['일 이 삼 came from Chinese and builds like maths: 이십삼 is 2, 10, 3', '하나 둘 셋 is Korea’s own row and stops at 99', 'big numbers go by ten thousand, 만', 'no “one” before 십, 백, 천, 만'],
      explain: ['Why two? Long ago Korea took the Chinese numbers for trade and writing and kept its own for counting what is in front of you. Both stayed.', 'The first row is pure logic: 십 is 10, 이십 is 20, 이십삼 is 23. The second needs learning: 열 is 10, 스물 is 20, 서른 is 30, 마흔 is 40, 쉰 is 50.', 'Korean cuts big numbers after four digits, not three. 10,000 is 만, so 35,000 won is 삼만 오천 원: three 만 and five 천.', 'You meet it in every shop: 얼마예요? (How much is it?) 오천 원이에요.'],
      problems: [p('number', 1), p('number', 2), p('number', 4), p('hearnumber', 1), p('hearnumber', 3)], mixed: 'counting', asks: [say('Ask “How much is it?”', '얼마예요?', ['이거 얼마예요?', '얼마입니까?']), say('Write 15 as in a price', '십오'), say('Write the price 20,000 won in words', '이만 원', ['이만원'], true)],
      tools: [table(['Number', 'Money, dates, minutes', 'Things, people, hours'], '1 | 일 | 하나', '2 | 이 | 둘', '3 | 삼 | 셋', '4 | 사 | 넷', '5 | 오 | 다섯', '6 | 육 | 여섯', '7 | 칠 | 일곱', '8 | 팔 | 여덟', '9 | 구 | 아홉', '10 | 십 | 열', '20 | 이십 | 스물')],
    },
    {
      id: 'counting', name: 'Counting things', text: 'First the thing, then the number, then a counting word: 커피 두 잔, 책 세 권, 친구 네 명.', needs: ['numbers'],
      points: ['thing, number, counting word', '하나, 둘, 셋, 넷 become 한, 두, 세, 네', '스물 becomes 스무', 'the counting word depends on the thing'],
      explain: ['English counts some things this way too: two cups of coffee, three sheets of paper. Korean does it with everything.', 'Start with four: 개 for things in general, 명 for people, 잔 for cups, 권 for books. When you forget the right one, 개 will be understood.', 'Before a counting word the first four numbers lose their last sound: 한 개, 두 개, 세 개, 네 개. From five on nothing changes: 다섯 개.', 'In a café: 커피 두 잔 주세요. Two coffees, please.'],
      problems: [p('number', 3), p('hearnumber', 2), p('fix', 3)], mixed: 'numbers', asks: [say('Order two cups of coffee, please', '커피 두 잔 주세요', ['커피 두잔 주세요', '커피 2잔 주세요']), say('Say “three friends”', '친구 세 명', ['친구 세명', '친구 3명'])],
      tools: [cards('개 = things, 명 = people, 잔 = cups, 병 = bottles, 권 = books, 장 = sheets and tickets, 마리 = animals, 살 = years of age, one person = 한 명, two books = 책 두 권, three cats = 고양이 세 마리, twenty years old = 스무 살')],
    },
    {
      id: 'object', name: 'The verb waits till the end', text: 'A Korean sentence goes: who, what, verb. What the verb works on takes 을 after a consonant and 를 after a vowel: 저는 책을 읽어요.', needs: ['topic', 'have'],
      points: ['the verb is always last', '을 after a consonant and 를 after a vowel', 'the endings show the jobs, so the words before the verb can move', 'in fast speech 을 and 를 are often dropped'],
      explain: ['저는 커피를 마셔요: I coffee drink. Everything comes first and the verb closes it. If you know Uzbek or Turkish, this is the order you already think in.', 'Because 를 marks the coffee, nobody can mistake who drinks what. You may even say 커피를 저는 마셔요, and it still makes sense.', 'Friends drop 을 and 를 all the time: 커피 마셔요? Write them while you are learning, so that you always know what each word is doing.'],
      problems: [p('particle', 2), p('order', 1), p('say', 1), p('read', 1)], asks: [say('Say “I read a book” (책, 읽어요)', '저는 책을 읽어요', ['책을 읽어요']), say('Add 을 or 를 to 물 (water)', '물을', ['을'])],
      tools: [{ tool: 'order', data: { items: ['저는', '매일', '도서관에서', '책을', '읽어요'] } }, cards('I drink coffee = 커피를 마셔요, I eat bread = 빵을 먹어요, I watch a film = 영화를 봐요, I listen to music = 음악을 들어요, I study Korean = 한국어를 공부해요')],
    },
    {
      id: 'present', name: 'Everyday verbs: 해요', text: 'Take 다 off. If the last vowel is ㅏ or ㅗ add 아요, otherwise 어요. Vowels that meet melt together, and 하다 becomes 해요.', needs: ['object'],
      points: ['ㅏ or ㅗ takes 아요: 앉아요', 'everything else takes 어요: 먹어요', 'vowels melt: 오아요 → 와요, 마시어요 → 마셔요', '하다 → 해요'],
      explain: ['Every dictionary verb ends in 다: 먹다 (eat), 앉다 (sit). Take it off and you hold the stem.', 'Look at the stem’s last vowel. The bright vowels ㅏ and ㅗ want 아, all others want 어: 앉아요, 먹어요. It is a small harmony, a cousin of the vowel harmony in Turkish.', 'When the stem ends in a vowel, the two melt: 가다 → 가요, 오다 → 와요, 마시다 → 마셔요, 배우다 → 배워요.', '하다 (do) turns nouns into verbs: 공부 (study) → 공부하다 → 공부해요. Learn 해요 and you have hundreds of verbs.', 'One form covers “I eat” and “I am eating”. To stress that it is going on right now, say 먹고 있어요.'],
      problems: [p('now', 1), p('now', 2), p('now', 3), p('fix', 2), p('formal', 1), p('formal', 2)], mixed: 'past', asks: [say('Put 마시다 (drink) into the 해요 style', '마셔요'), say('Put 앉다 (sit) into the 해요 style', '앉아요'), say('Put 공부하다 (study) into the 해요 style', '공부해요', [], true)],
      tools: [table(['Dictionary', '해요 style', 'What happened'], '앉다 sit | 앉아요 | ㅏ takes 아', '먹다 eat | 먹어요 | ㅓ takes 어', '가다 go | 가요 | ㅏ + 아 = ㅏ', '오다 come | 와요 | ㅗ + 아 = ㅘ', '마시다 drink | 마셔요 | ㅣ + 어 = ㅕ', '배우다 learn | 배워요 | ㅜ + 어 = ㅝ', '하다 do | 해요 | on its own')],
    },
    {
      id: 'places', name: 'Two kinds of place: 에 and 에서', text: 'Where you go or are takes 에. Where you do something, or come from, takes 에서.', needs: ['present'],
      points: ['going and being: 에', 'doing something there: 에서', 'coming from: 에서', 'neither changes after a consonant or a vowel'],
      explain: ['학교에 가요: I go to school. 학교에서 공부해요: I study at school. The place is the same, what you do there decides the ending.', 'Think of 에 as a point: where you arrive, where something is. 집에 있어요, I am at home. 에서 is a stage where something happens, or the place you start from.', 'So 우즈베키스탄에서 왔어요 is “I came from Uzbekistan”, the usual way to say where you are from.', 'With 살다 (live) both are right: 서울에 살아요, 서울에서 살아요.'],
      problems: [p('particle', 4), p('say', 2), p('read', 2), p('fix', 3), p('particle', 3)], asks: [say('Say “I go to school” (학교)', '저는 학교에 가요', ['학교에 가요']), say('Say “I study at school” (학교, 공부하다)', '저는 학교에서 공부해요', ['학교에서 공부해요']), say('Say “I came from Uzbekistan” (우즈베키스탄)', '저는 우즈베키스탄에서 왔어요', ['우즈베키스탄에서 왔어요', '저는 우즈베키스탄에서 왔습니다', '우즈베키스탄에서 왔습니다'], true)],
      tools: [table(['What happens', 'Ending', 'Example'], 'going there | 에 | 시장에 가요', 'being there | 에 | 집에 있어요', 'doing something there | 에서 | 식당에서 일해요', 'coming from there | 에서 | 회사에서 와요')],
    },
    {
      id: 'time', name: 'Hours, days, dates', text: 'Hours use 한, 두, 세. Minutes use 일, 이, 삼. “At” is 에: 세 시 십 분에.', needs: ['counting', 'places'],
      points: ['hours with Korea’s own numbers, minutes with the Chinese ones', '반 is half', '에 after the time means “at” or “on”', 'dates go month, then day: 유월 and 시월 lose a letter'],
      explain: ['세 시 십 분 is 3:10. Both rows of numbers stand in one short phrase: 세 from Korea’s own row, 십 from the Chinese one.', 'Half past is 반: 세 시 반. 오전 is before noon and 오후 is after noon, and they come first: 오후 두 시.', 'To say when something happens add 에: 세 시에 만나요. Not after 오늘 (today), 어제 (yesterday), 내일 (tomorrow) and 지금 (now): these stand alone.', 'Months are number and 월: 삼월 is March. Two of them are smoothed for the tongue: 유월 (June) and 시월 (October).'],
      problems: [p('time', 1), p('time', 2), p('time', 3), p('time', 4), p('hearnumber', 4), p('order', 2)], asks: [say('Ask “What time is it?”', '몇 시예요?', ['지금 몇 시예요?', '지금 몇 시입니까?', '몇 시입니까?']), say('Say “I will see you at two” with 만나요 (meet)', '두 시에 만나요', ['두시에 만나요', '우리 두 시에 만나요'])],
      tools: [cards('1:00 = 한 시, 2:30 = 두 시 반, 3:10 = 세 시 십 분, 6:45 = 여섯 시 사십오 분, at 12 = 열두 시에, June = 유월, October = 시월, today = 오늘, tomorrow = 내일, yesterday = 어제')],
    },
    {
      id: 'past', name: 'What happened: 했어요', text: 'Start from the 해요 form, take 요 off, put ㅆ under it and add 어요: 가요 → 갔어요, 먹어요 → 먹었어요, 해요 → 했어요.', needs: ['present'],
      points: ['the 해요 form already did the hard work', 'ㅆ under the last block is the sign of the past', 'after ㅆ it is always 어요', 'formal: 갔습니다, 했습니다'],
      explain: ['If you know 마셔요, you know 마셨어요. The vowels have melted already, and ㅆ simply slides underneath.', 'It is the same for every person and covers “I ate” and “I have eaten”: 점심 먹었어요? Have you had lunch? People ask it almost as “How are you?”.', 'After ㅆ there is never 아요, even when the vowel is bright: 갔어요, 앉았어요. The choice between 아 and 어 was already made inside the block, so what follows is always the same.', '“Was” has two shapes, as “is” does: 학생이었어요 after a consonant, 의사였어요 after a vowel.'],
      problems: [p('past', 1), p('past', 2), p('say', 2), p('hear', 3), p('formal', 3)], mixed: 'present', asks: [say('Say “I ate” (먹다)', '먹었어요', ['저는 먹었어요']), say('Say “I met a friend yesterday” (어제, 친구, 만나다)', '어제 친구를 만났어요', ['저는 어제 친구를 만났어요', '어제 저는 친구를 만났어요']), say('Say “I did” (하다)', '했어요', ['저는 했어요'], true)],
      tools: [table(['Dictionary', 'Now', 'Past'], '가다 go | 가요 | 갔어요', '오다 come | 와요 | 왔어요', '먹다 eat | 먹어요 | 먹었어요', '마시다 drink | 마셔요 | 마셨어요', '배우다 learn | 배워요 | 배웠어요', '하다 do | 해요 | 했어요')],
    },
    {
      id: 'not', name: 'Not: 안, 못 and 지 않아요', text: '안 before the verb is “don’t”. 못 before the verb is “can’t”. The long form is stem + 지 않아요.', needs: ['present', 'have'],
      points: ['안 and 못 stand right before the verb, with a space', '안 is a choice, 못 is being unable', 'with noun + 하다 it goes in the middle: 공부 안 해요', '있어요 and 알아요 have their own opposites: 없어요, 몰라요'],
      explain: ['안 먹어요: I don’t eat it. 못 먹어요: I can’t eat it. The first may sound like a refusal, the second gives you a polite way out when a dish is too spicy.', '공부하다 is “do study”, a noun and 하다. The “not” belongs to the verb, so it stands before 하다: 공부 안 해요. But 좋아하다 is one word, so 안 좋아해요.', 'The long form says the same, a little softer and more written: 먹지 않아요. The first verb never changes, 않다 takes the time: 먹지 않았어요.', 'Don’t build 안 있어요 or 안 알아요. The language has better words: 없어요, 몰라요.'],
      problems: [p('not', 1), p('not', 2), p('not', 3), p('say', 3), p('order', 3), p('read', 3)], asks: [say('Say “I don’t drink coffee” (커피, 마시다)', '저는 커피를 안 마셔요', ['커피를 안 마셔요', '커피 안 마셔요', '저는 커피를 마시지 않아요', '커피를 마시지 않아요']), say('Say “I don’t know” in one word', '몰라요', ['모르겠어요', '모릅니다', '모르겠습니다']), say('Say “I didn’t study”, with 안', '공부 안 했어요', ['저는 공부 안 했어요', '공부를 안 했어요'], true)],
      tools: [cards('I don’t go = 안 가요, I can’t go = 못 가요, I don’t work = 일 안 해요, I don’t like it = 안 좋아해요, I don’t know = 몰라요, There isn’t any = 없어요, I did not eat = 먹지 않았어요')],
    },
    {
      id: 'changing', name: 'Verbs that change before a vowel', text: 'Some stems change when an ending starts with a vowel: 춥다 → 추워요, 듣다 → 들어요, 모르다 → 몰라요, 바쁘다 → 바빠요.', needs: ['past', 'not'],
      points: ['ㅂ → 우: 춥다 → 추워요', 'ㄷ → ㄹ: 듣다 → 들어요', '르 → ㄹ라 or ㄹ러: 모르다 → 몰라요, and a plain ㅡ falls out: 쓰다 → 써요', 'before a consonant nothing changes: 춥고, 듣고'],
      explain: ['These verbs aren’t wild. Each family makes one change, always at the same moment: when a vowel comes. Before a consonant they keep their dictionary face: 춥고, 듣습니다, 모르고.', 'The ㅂ family is mostly weather and feelings, so you need it at once: 추워요 (it is cold), 더워요 (it is hot), 매워요 (it is spicy), 어려워요 (it is difficult), 고마워요 (thank you). Some words with ㅂ stay plain: 입다 → 입어요, 좁다 → 좁아요.', 'ㅡ is the weakest vowel. It leaves as soon as another comes: 크다 → 커요, 바쁘다 → 바빠요. In 바쁘다 the vowel before it is ㅏ, so ㅏ comes. In 예쁘다 it isn’t, so ㅓ: 예뻐요.', 'ㄹ is polite to vowels but runs from ㄴ, ㅂ and ㅅ: 살다 → 살아요, but 삽니다 and 사세요.'],
      problems: [p('now', 3), p('now', 4), p('past', 3), p('formal', 2), p('fix', 2)], asks: [say('Say “It is cold” (춥다)', '추워요', ['날씨가 추워요', '춥습니다']), say('Say “I listen to music” (음악, 듣다)', '저는 음악을 들어요', ['음악을 들어요', '음악 들어요']), say('Say “I am busy” (바쁘다)', '바빠요', ['저는 바빠요', '바쁩니다', '저는 바쁩니다'], true)],
      tools: [table(['Dictionary', '해요', 'Past', 'The change'], '춥다 cold | 추워요 | 추웠어요 | ㅂ → 우', '듣다 listen | 들어요 | 들었어요 | ㄷ → ㄹ', '모르다 not know | 몰라요 | 몰랐어요 | 르 → ㄹ라', '부르다 call, sing | 불러요 | 불렀어요 | 르 → ㄹ러', '크다 big | 커요 | 컸어요 | ㅡ falls out', '낫다 get better | 나아요 | 나았어요 | ㅅ falls out')],
    },
    {
      id: 'want-can', name: 'Want and can', text: 'Want: stem + 고 싶어요. Can: stem + (으)ㄹ 수 있어요. Cannot: 수 없어요.', needs: ['changing'],
      points: ['고 goes straight on the stem: 먹고 싶어요', 'after a vowel ㄹ slides under: 갈 수 있어요', 'after a consonant 을: 먹을 수 있어요', '수 is “a way”: there is a way, there is no way'],
      explain: ['보고 싶어요 is “I want to see it”. Said to a person it means “I miss you”, and you will hear it in many Korean songs.', '수 있어요 is built from pieces you know: 갈 수 있어요 is “a way to go exists”. So “cannot” is simply 없어요: 갈 수 없어요.', 'The little 으 is there to help. 먹 and ㄹ can’t meet, so 으 steps between: 먹을. After a vowel it isn’t needed: 갈.', '못 가요 and 갈 수 없어요 both say “can’t go”. The short one is more common in talk.'],
      problems: [p('want', 1), p('want', 2), p('say', 4), p('read', 4), p('hear', 4)], asks: [say('Say “I want to go to Korea” (한국)', '한국에 가고 싶어요', ['저는 한국에 가고 싶어요', '한국에 가고 싶습니다', '저는 한국에 가고 싶습니다']), say('Say “I can read” (읽다)', '읽을 수 있어요', ['저는 읽을 수 있어요']), say('Say “I want to learn Korean” (한국어, 배우다)', '한국어를 배우고 싶어요', ['저는 한국어를 배우고 싶어요', '한국어를 배우고 싶습니다', '저는 한국어를 배우고 싶습니다'], true)],
      tools: [cards('I want to eat = 먹고 싶어요, I want to rest = 쉬고 싶어요, I can go = 갈 수 있어요, I can’t come = 올 수 없어요, I can read = 읽을 수 있어요, I miss you = 보고 싶어요')],
    },
    {
      id: 'future', name: 'What will happen: 할 거예요', text: 'Stem + (으)ㄹ 거예요: 갈 거예요, 먹을 거예요. ㄹ slides under a vowel, and 을 follows a consonant.', needs: ['want-can'],
      points: ['the same ㄹ or 을 as in “can”', 'a stem already in ㄹ stays: 살 거예요', '거예요 is written apart and with 예', 'for a plan or a guess'],
      explain: ['내일 갈 거예요: I am going to go tomorrow. 거 is a “thing”, so it says “it is a thing to go”.', 'You have done the hard part already. Whatever stood before 수 있어요 stands before 거예요: 갈, 먹을, 들을, 추울.', 'About other people or the weather it is a guess: 비가 올 거예요, it will probably rain.', 'It is said 꺼예요, with a tight sound, but written 거예요.'],
      problems: [p('future', 1), p('future', 2), p('future', 3), p('say', 3), p('order', 3)], asks: [say('Say “I will go home” (집)', '집에 갈 거예요', ['저는 집에 갈 거예요']), say('Say “I will eat” (먹다)', '먹을 거예요', ['저는 먹을 거예요']), say('Say “I will watch a film tomorrow” (내일, 영화, 보다)', '내일 영화를 볼 거예요', ['저는 내일 영화를 볼 거예요', '내일 저는 영화를 볼 거예요'], true)],
      tools: [table(['Dictionary', 'Will', 'How'], '가다 go | 갈 거예요 | ㄹ under the vowel', '먹다 eat | 먹을 거예요 | 을 after a consonant', '살다 live | 살 거예요 | ㄹ is there already', '듣다 listen | 들을 거예요 | ㄷ → ㄹ', '춥다 cold | 추울 거예요 | ㅂ → 우')],
    },
    {
      id: 'asking', name: 'Asking kindly', text: 'Please give me: 주세요. Please do it for me: 해 주세요. Please go: 가세요. Please don’t: 가지 마세요. Shall we: 갈까요?', needs: ['want-can', 'counting'],
      points: ['thing + 주세요 is “please give me”', 'the 아 or 어 form + 주세요 asks for a favour', '(으)세요 tells politely', '지 마세요 asks somebody not to'],
      explain: ['With one word you can live in Korea for a week: 물 주세요 (water, please), 이거 주세요 (this one, please), 영수증 주세요 (the receipt, please).', 'Put a verb before it and it becomes a favour: 도와주세요 (help me), 기다려 주세요 (please wait), 천천히 말해 주세요 (please speak slowly).', '가세요 and 앉으세요 are polite directions: please go, please sit. 세요 also honours the person in a question: 어디 가세요? Where are you going?', '까요 asks what the other person thinks: 같이 갈까요? Shall we go together?'],
      problems: [p('want', 3), p('want', 4)], asks: [say('Ask for water in a restaurant (물)', '물 주세요', ['물 좀 주세요', '물을 주세요']), say('Say “Please wait” (기다리다), as a favour', '기다려 주세요', ['기다려주세요', '잠깐만 기다려 주세요', '기다리세요']), say('Say “Shall we go together?” (같이, 가다)', '같이 갈까요?', [], true)],
      tools: [cards('Water please = 물 주세요, This one please = 이거 주세요, Please help me = 도와주세요, Please speak slowly = 천천히 말해 주세요, Please sit = 앉으세요, Please don’t go = 가지 마세요, Shall we eat? = 먹을까요?'), voice('Order in a café: greet, ask for two coffees and water, ask the price, say thank you')],
    },
    {
      id: 'joining', name: 'And, but, because, if', text: 'The first verb carries the link: 고 and, 지만 but, 아서 or 어서 because, (으)면 if. Only the last verb shows time and politeness.', needs: ['future'],
      points: ['고 and 지만 go on the bare stem', '아서, 어서 is built like 해요 without 요', '(으)면 takes 으 after a consonant', 'no past before 서: 바빠서 못 갔어요'],
      explain: ['English joins two sentences with a word in the middle. Korean joins them with an ending on the first verb, and the listener hears at once that more is coming.', '배가 고파서 빵을 먹었어요: I was hungry, so I ate bread. The hunger was in the past too, but only the last verb says so.', '비가 오면 집에 있을 거예요: if it rains, I will be at home. 한국어는 어렵지만 재미있어요: Korean is difficult but fun.', '아서 also joins two steps that need each other: 시장에 가서 과일을 샀어요, I went to the market and bought fruit there. With 고 they are just side by side.'],
      problems: [p('join', 1), p('join', 2), p('join', 3), p('join', 4), p('order', 4)], asks: [say('Say “I am busy, so I can’t go” (바쁘다, 못 가요)', '바빠서 못 가요', ['저는 바빠서 못 가요', '바빠서 갈 수 없어요']), say('Say “Korean is difficult but fun” (한국어, 어렵다, 재미있다)', '한국어는 어렵지만 재미있어요', ['한국어가 어렵지만 재미있어요', '한국어는 어렵지만 재미있습니다']), say('Say “if there is time” (시간, 있다)', '시간이 있으면', ['시간 있으면'], true)],
      tools: [table(['Link', 'Goes on', 'Example', 'It means'], '고 | the stem | 먹고 | eat and', '지만 | the stem | 맵지만 | spicy but', '아서, 어서 | the 해요 form without 요 | 추워서 | because it is cold', '(으)면 | the stem | 있으면 | if there is')],
    },
    {
      id: 'talk', name: 'A first conversation', text: 'Greet, say your name and country, say what you do and why you learn Korean, and ask the same back.', needs: ['asking', 'joining', 'time'],
      points: ['저는 … 예요 or 이에요 is “I am …”', '만나서 반갑습니다 is “nice to meet you”', '어느 나라 사람이에요? asks for the country', '다시 한번 말해 주세요 asks to hear it again'],
      explain: ['안녕하세요. 저는 마디나예요. 우즈베키스탄에서 왔어요. 학생이에요. 한국 음악을 좋아해서 한국어를 배우고 있어요. Every ending in it is one you know.', 'Koreans rarely say “you”. They use the name, or nothing: 이름이 뭐예요? (What is the name?) 뭐 해요? (What are you doing?) The word 당신 from the dictionary can sound rude.', 'When you are lost: 다시 한번 말해 주세요 (please say it once more), 천천히 말해 주세요 (please speak slowly), 잘 모르겠어요 (I don’t really know).', 'People may ask your age early. It isn’t nosy: they need it to choose the right level of politeness. 스무 살이에요 is a full answer.'],
      problems: [p('hear', 4), p('say', 4), p('read', 4), p('order', 4)], asks: [say('Say “Nice to meet you”', '만나서 반갑습니다', ['반갑습니다', '만나서 반가워요', '반가워요']), say('Ask somebody’s name politely', '이름이 뭐예요?', ['성함이 어떻게 되세요?', '이름이 어떻게 되세요?', '이름이 뭐예요']), say('Say “Please say it once more”', '다시 한번 말해 주세요', ['다시 한번 말해주세요', '다시 말해 주세요', '한 번 더 말해 주세요', '다시 한 번 말해 주세요'], true)],
      tools: [{ tool: 'order', data: { items: ['안녕하세요. 저는 마디나예요.', '안녕하세요. 저는 민수예요. 어느 나라 사람이에요?', '우즈베키스탄 사람이에요. 학생이에요.', '한국어를 왜 배워요?', '한국 음악을 좋아해서 배워요.'] } }, voice('Introduce yourself in five sentences: greeting, name, country, what you do, why Korean')],
    },
  ],
};
export default pack;
