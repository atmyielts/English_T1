# Schood Coach: shared code

What the Telegram worker (`workers/schood-coach-bots`), the coach area of the `schood-ai` function
and the Mini App share. Pure TypeScript: no I/O, no packages.

| File | What |
|---|---|
| `src/any.ts` | The coach's id, its public profile (names, descriptions, commands) and every fixed text in Uzbek, Russian and English. |
| `src/calc.ts` | Exact maths: a small expression evaluator and equation check. The SAT practice app uses it too. |
| `src/wire.ts` | The shape of an update, an answer and a reminder between the worker and the function. |
| `src/text.ts` | Escaping, placeholders, plurals. |

The six subject coaches (IELTS, Speaking, Admission Maths, Sales, Career, Public Speaking) and
their pack format were retired in December 2026; git history has them.

**Texts.** Write the Uzbek and the Russian from the meaning, not word for word, and read them
aloud. Russian addresses the learner as «вы», Uzbek as «siz». No promises, scores or prices.
