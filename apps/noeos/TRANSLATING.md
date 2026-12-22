# Saying Noeos in Russian and Uzbek

English sentences are the keys. `deno run -A --no-lock --unstable-sloppy-imports words.ts` counts what is missing in each part;
add a language and a part (`words.ts ru maths`) to get the missing sentences as JSON.

- Part `app` goes to `src/words/ru.ts` and `src/words/uz.ts`. Any other part goes to `src/words/ru-<part>.ts`. Each file is `export default { 'English': 'Перевод', … } as Record<string, string>;`
- Keys are copied exactly, with the same curly quotes, dashes and `{slots}`. Every slot in the key must be in the translation, spelled the same. Slots can move.
- `"idea|ideas"` is a counted word. Russian gives three forms: `'идея|идеи|идей'`. Uzbek gives one form twice: `'tushuncha|tushuncha'`. The number is put before it.
- Meanings and sentences in Turkish, Korean and German come from tables of whole forms: `'ev = house'`, `'elma = apple|apples'`, `'read/reads/read/reading'`, `'I came|you came|…'`. How each key is written is said at the top of `src/engine/reader.ts`. A key such as `'after|after it|…'` holds answers people type: give every natural one, the best first, split by `|`.
- Never change formulas, numbers, code, or words of the language being taught (Turkish in `tr`, Korean in `ko`, German in `de`, English examples in `en`). Translate the explanation around them. In Russian maths a decimal comma is used in prose; leave numbers in slots alone.

## Voice
Warm, plain, short: a calm friend who knows the subject. Say what an equal would say, not what a manual says. No exclamation marks, no bureaucratic nouns, no word-for-word English. Buttons are short: they must fit where the English fits.
- Russian: **вы** (lower case). Avoid forms that give the reader a gender: «Получилось» and not «Вы сделал». ё where it changes the reading.
- Uzbek: Latin script, **siz**, with `o‘ g‘` (U+2018) and `’` (U+2019) for tutuq belgisi. Everyday modern Uzbek, not officialese, no Russian loan where a normal Uzbek word is used. Say what the sentence is for, in the words an Uzbek speaker would choose; an English picture (a room, a shelf, a thing that stands on another) is replaced, not translated. If a sentence only makes sense after reading the English, write it again.

## The same word every time
| English | Russian | Uzbek |
|---|---|---|
| idea (something to know) | идея | tushuncha |
| page | страница | sahifa |
| space | пространство | bo‘lim |
| desk | стол | stol |
| way (of learning) | способ | usul |
| tool | инструмент | asbob |
| problem (to solve) | задача | masala |
| to practise | повторить, потренироваться | mashq qilish |
| mistake | ошибка | xato |
| rehearsal | репетиция | sinov imtihoni |
| subject (ready) | предмет | fan |
| first check | первая проверка | birinchi tekshiruv |
| Close the book | Закрыть книгу | Kitobni yopish |
| Met / Recalled / Used / Explained | Знакомо / Вспомнилось / Применено / Объяснено | Tanishdingiz / Eslab qoldingiz / Qo‘lladingiz / Tushuntirdingiz |
| Start (button) | Начать | Boshlash |

## Ready subjects
The texts of the subjects in `src/packs/` are translated from numbered lists, so no key has to be typed. See the top of `packwords.ts`:
`list algebra` writes `words-work/algebra.txt`; write `words-work/algebra.ru.txt` beside it with the same numbers (`12<tab>перевод`); `make ru algebra` turns it into `src/words/ru-pack-algebra.ts` and says what looks wrong.
- `12<tab>=` leaves a line as it is: a formula, code, a word of the language being taught.
- A line that starts with `= ` is an **answer somebody types**. Give every natural way of saying it, the best first, split by `|`: `знаменатели|знаменатель|общий знаменатель`. The leading `= ` is not repeated. The English answers stay accepted as well.
- The same term every time, in the question, the explanation and the answer: a person must be able to answer with the word they have just read.
