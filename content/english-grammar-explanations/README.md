# Grammar rules in Uzbek and Russian

Each English grammar unit can carry a short explanation in Uzbek and in Russian. The grammar handbook shows it to learners who use Schood in that language; without one they see the English text.

One file per level (`A1.json` … `C2.json`): `{ "<unit slug>": { "uz": "…", "ru": "…" } }`.

## What a good explanation does

- **It explains; it does not translate.** Read the English rule, close it, and tell a learner what they need, the way a good teacher at a language centre would say it aloud. If a sentence only makes sense after reading the English, write it again.
- **It starts with the use:** when do I need this? Then how to build it, then the mistake people really make.
- **It is short.** 350–900 characters for A1–B1, up to 1,300 for B2–C2. Leave out what the examples already show.
- **It has paragraphs.** Two to four, with an empty line between them. One idea in each. Example lines of one list follow each other without an empty line.
- **Every rule has an English example** right after it. Take examples from the unit. A new one must be simple and certainly correct.
- **It compares with the learner's language where that helps.** Uzbek has no articles, no gender and puts the verb last; Russian drops "is" in the present. The Uzbek and Russian texts may use different comparisons.
- **It gives the meaning of an example in brackets or «…»** when an A1–A2 learner may not know it.
- **It contradicts nothing** in the English rule, and adds no rule that is not certain.

## Words

Follow `supabase/migrations/20261024123000_english_grammar_handbook.sql`, which learners already see: ega, feʼl, yordamchi feʼl, asosiy feʼl, ot, sifat, ravish, olmosh, artikl, birlik, koʻplik, inkor gap, soʻroq gap, feʼlning uchinchi shakli; подлежащее, глагол, вспомогательный глагол, третья форма глагола, существительное. Tense names stay in English (present simple). A term a learner may not know from school is explained in a few words the first time.

Uzbek is written in the Latin alphabet with ʻ in oʻ and gʻ, and ʼ in words such as feʼl and maʼno. Address the learner as siz / вы. English inside the text keeps its own straight apostrophe: I'd, don't.

An ending added to an English word is written with a hyphen or avoided: «like soʻzidan keyin», not «likedan keyin».

## Samples

`a1-would-like-at-a-food-counter`

uz:

> Kafe yoki doʻkonda biror narsa soʻraganda I'd like … deng: I'd like a muffin, please. Bu «menga … bering, iltimos» degan muloyim gap. I'd like — I would like ning qisqa shakli.
>
> Birovga biror narsa taklif qilsangiz, soʻroq gap tuzing: Would you like a cookie? («Pechenye yeysizmi?»)
>
> Narsaning nomi like soʻzidan keyin toʻgʻridan-toʻgʻri keladi: I'd like a salad. Harakat aytilsa, oldiga to qoʻyiladi: I'd like to pay. «I'd like to a salad» — xato.
>
> Adashtirmang: Would you like some tea? — hozir choy taklif qilyapsiz. Do you like tea? — umuman choyni yoqtirishini soʻrayapsiz.

ru:

> Когда вы что-то заказываете в кафе или магазине, говорите I'd like …: I'd like a muffin, please. Это вежливое «мне, пожалуйста, …». I'd like — краткая форма I would like.
>
> Если предлагаете сами, задайте вопрос: Would you like a cookie? («Хотите печенье?»)
>
> Название еды или вещи идёт сразу после like: I'd like a salad. Перед действием нужно to: I'd like to pay. Сказать «I'd like to a salad» нельзя.
>
> Не путайте: Would you like some tea? — вы предлагаете чай сейчас. Do you like tea? — вы спрашиваете, любит ли человек чай вообще.
