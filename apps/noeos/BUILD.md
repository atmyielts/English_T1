# Building Noeos

Noeos (noeos.schood.online) is a place to learn anything. A person makes a **space** for one subject, brings books or opens a pack, and works there. What sets it apart from a notebook is one thing: **every idea remembers what the person has shown they can do with it**: met, recalled, used, explained.

## Rules that decide everything

1. **Knowing is shown, never assumed.** Time spent and pages read count for nothing. A tool earns its place by showing something about the person.
2. **Answers are computed, not guessed.** Problems come from code, so the answer is always right. No AI anywhere in this app for now.
3. **A wrong answer says what went wrong.** Problems carry the mistakes people really make (`slips`), each with the answer that mistake gives.
4. **Depth over number.** One tool that does something nobody else's notebook can do beats five that look nice. Nothing may be a mock: every button works, every result is real.
5. **Never invent** statistics, testimonials, users, guarantees or claims about results.

## Words

- Plain, short, warm English. Short sentences. A 14 year old who learned English at school understands it.
- No long dashes in sentences, no "unlock", "supercharge", "journey", "seamless". Buttons say what happens: "Check", "Give me another", "Hide one more step".
- Every visible sentence goes through `t()` from `src/say.ts`; counts through `many()`. The English sentence is the key. Slots: `t('Solve {equation}', { equation })`. Never build a sentence by joining translated pieces. Russian and Uzbek are added at the end from these keys.
- In code: comments explain why, in one plain sentence. The code is dense but readable; match the files around it.

## The look (decided by the owner, not up for change)

- **No pictures, illustrations, emoji, gradients, notebook or paper looks.** Flat colour, big rounded panels, tight smooth type, real working pieces of the app.
- Only the tokens at the top of `src/style.css`: `--ground --sheet --ink --soft --line --hush --aqua --warm --bad`, radii `--r-xl --r-l --r-m --r-s`, `--settle --move --press`, `--lift --float`. Never a new colour, never a paler or darker aquamarine. Text on aqua or warm is always `--ink`.
- Right is aqua, wrong is ink on `--hush` or the `--bad` word, warm is for warmth and "look here". Never colour alone: always a word too.
- Spacing on a 4 px scale. Type: Onest through `--text`/`--head`; `--read` only for passages people read. No small capitals, no tracked labels, no middle dots.
- Motion only for a reason: `transform` and `opacity`, under 300 ms, ease-out (`--press`), press `scale(.97)`, hover only inside `@media (hover: hover) and (pointer: fine)`. Nothing animates on keyboard actions. Reduced motion is handled globally.
- Works at 360 px wide and with keyboard only. Targets are at least 40 px. Every control has a name. Results are announced (`aria-live="polite"`).
- Use `.btn`, `.btn.pale`, `.btn.clear`, `.btn.small`, `.btn.aqua`, `.round`, `.soft`, `.tool-row`, `.tool-title`, `Grow`, `Icon`, `Over` from `src/style.css`, `src/app/app.css` and `src/parts.tsx` before making anything new. A tool sits on a `--hush` panel (`.tool`), so its inner surfaces are `--sheet`.

## The parts

| Where | What |
|---|---|
| `src/learn.ts` | What a person has shown, and what comes back today |
| `src/notice.ts` | What the app notices, as plain rules |
| `src/engine/types.ts` | `Problem`, `ProblemKind`, `Slip`, seeded randomness |
| `src/engine/check.ts` | Compares answers: numbers, sets, expressions, words |
| `src/sums.ts` | Reads formulas safely |
| `src/kinds/*.ts` | Kinds of endless problems. Each file exports one array of `ProblemKind`. Ids are `file.name`, such as `maths.linear`, `tr.plural` |
| `src/packs/*.ts` | Subjects ready to open. Each file default-exports one `Pack` |
| `src/tools/*.tsx` | Tools for a page. Each file exports `Tool`s; its styles sit beside it |
| `src/app/ways.ts` | Frameworks: ways of learning without a subject |
| `src/store.ts` | Everything a person has, on the device and in their Schood account |

### A kind of problem
`make(rand, level)` must be pure: the same `rand` gives the same problem. Use only `rand`, never `Math.random` or the clock. Numbers come out clean (no 17-digit decimals), the hard part is the idea and not the arithmetic. `work` is the full solution, one step a line, and its last line is the answer. `slips` are real misconceptions, computed from the same numbers, dropped when they equal the right answer or each other. Tests run each kind at each level with at least 300 seeds: the answer passes `check`, no slip passes as right, every slip is recognised, nothing prints `NaN`, `undefined` or `+ -3`.

### A tool
`View({ data, set, proof })`. `data` is plain JSON (it is saved and synced), `set` replaces it. Call `proof({ right, kind, said, cause, helped })` once for each real attempt, never for looking. A tool that only keeps things leaves `shows` out. No network. Sound and microphone only after a press.

### A pack
Ideas in the order they stand on each other (`needs`), each with a plain sentence, points a good explanation must contain, an explanation that says why, and problems or questions that make a person use it. Facts must be right; when unsure, leave it out.
