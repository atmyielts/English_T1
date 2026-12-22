# Templates

50 ways through anything somebody wants to learn. A template is about **what a person is trying to do** (start, understand,
remember, get good at, pass, make), never about one subject. "Any language from zero" must work for Korean and for Arabic;
"Everything on one page" for law and for cooking. If a sentence only makes sense in one subject, it is wrong.

One file each: `templates/<id>.json`. Every text is `{ "en": "…", "ru": "…", "uz": "…" }`. `deno run -A templates.ts` checks all of
them and writes what the app loads (`src/templates/made/`). `deno run -A templates.ts <id> <id>` only checks those.

## Shape
- `id`, `group` (`start` `understand` `remember` `skill` `language` `exam` `make`), `minutes` on an ordinary day (10 to 60).
- `length`: how long it runs, in words ("about three weeks", "one evening"). An honest range, no promise of a result.
- `name`: 2 to 5 words. `what`: what happens in it, one or two sentences, at most 170 letters. `when`: the situation it is for, said as the person would ("You finish books and forget them.").
- `for`: exactly 4 short examples from fields far apart ("Contract law", "The guitar", "Organic chemistry", "A new language").
- `stages`: 3 to 5. Each has `name`, `do` (what and WHY, 1 to 3 sentences), `until` (when the stage is over, see below) and `day`: 1 to 3 things to do on an ordinary day, `{ "do": …, "to"?: … }`, most useful first.
- `pages`: 6 to 9 pages that are already there when somebody opens it. `{ "stage": 0, "title": …, "put": […] }`. In `put`: a text (a guiding question or a sentence to finish, not a lecture), `{ "todo": text }`, or `{ "tool": id, "data"?: … }`. Every page has something to answer or to do. Exactly one page may instead be `{ "stage": 1, "chapters": true, "or": [text, text, text] }`: one page for each part of the book they bring, or these titles.
- `trap`: the way this usually goes wrong, and what to do then. 1 to 3 sentences.
- `signs`: how you can tell that it works, something a person can see themselves. 1 or 2 sentences.
- `next`: 1 to 3 ids of templates that follow naturally.

### `until`
`{"by":"pages"}` the pages of this stage are marked done · `{"by":"ideas","n":5}` ideas kept · `{"by":"level","level":"recalled"|"used"|"explained","share":0.7}` ·
`{"by":"days","n":7}` different days worked · `{"by":"tries","kind":"recall"|"use"|"explain","n":20}` right answers without help · `{"by":"clean"}` all mistakes closed · `{"by":"runs","n":3,"score":0.75}` rehearsals

### `to` in a day (a button that opens it)
`practise` what is due today · `close` close the book on a page and write · `mixed` ten mixed problems · `mistakes` · `rehearse` · `explain` · `first` the first check of what is already known · `page` the next page of this stage

### Tools
`cards` `{cards:[{front,back}]}` · `table` `{head:[…],rows:[["",…]]}` (columns get covered and said from memory; give 3 or 4 empty rows of the same length as head) · `order` `{title,items:[…]}` (3 to 6; mixed up and put back) ·
`steps` `{title,steps:[…],hide:0}` (a solved example that loses its steps) · `voice` `{title,takes:[]}` · `explain` (tell it to a listener) · `twins` (two things that get mixed up) · `argue` (reasons, evidence, objections) · `timeline` · `sketch` (draw from memory) · `label` (name the parts of a picture) ·
`gaps` (a text with holes) · `heart` (words that fade) · `dictation` · `shadow` (say it after a voice) · `build` (a sentence in pieces) · `numbers` (look at data) · `spot` (find the wrong line) · `mysteps` (check own lines) ·
`log` `{title,aim,rows:[]}` (each try: what I did, how it went from 1 to 5, what I change next time; shows the line over time; for ANY skill) · `routine` `{title,steps:[{do,minutes}]}` (a session that leads through its steps with a clock) · `map` `{centre,links:[]}` (ideas joined by words such as "causes" or "needs")
Tools without a shape here go in without `data`. Do not use tools that belong to one subject (plot, code, kata, balance, ear, units).

## How it should read
Warm, plain and exact, like a good teacher sitting beside you. Short everyday words. Say the reason. No slogans, no praise, no "unlock", "journey", "master", no exclamation marks, no emojis, no dashes as punctuation (use a comma or a full stop).
No invented research, percentages, names or promises. Never say something is free. AI is not mentioned.
Russian: «вы», natural, not translated word by word. Uzbek: Latin script with ‘ in o‘ and g‘ and ’ elsewhere, "siz", natural everyday language. In both, write what a good teacher would say, not what the English sentence says. Keep the same meaning, numbers and order.
Each template must have an idea of its own. Two templates must not be the same steps with other names.
