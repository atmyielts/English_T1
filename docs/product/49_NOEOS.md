# 49. Noeos: the idea, matured

**Status:** concept, written 2026-12-21 from the owner's description. Nothing is built or promised.
**Tags:** `[OWNER]` is what the owner said. `[ASSUMPTION]` is our judgement and needs a test. `[VERIFY]` must be checked before we rely on it.

---

## 1. The idea in one breath

**Noeos is a notebook that knows whether you understand what is in it.**

You can learn anything in it, from anything: a lecture, a book, a video, your own thoughts. You write as in any notebook. The difference is that any line can become something you must be able to recall, use or explain, and the notebook keeps coming back to it until you can.

`[OWNER]` "The operating system for learning. Not a course marketplace. Not an LMS. A system for becoming knowledgeable."

That line is right as our compass. It is weak as a promise, because nobody wakes up wanting an operating system. To a learner, say what they get: *a notebook that knows what you know*.

---

## 2. What was missing in the first description

The six capabilities (graph, learning engine, practice, verified expertise, mentorship, academy) describe six companies. Each has strong rivals, and together they are years of work before the first person can use anything.

The notebook solves this. `[OWNER]` "It's like a notebook… ready to use tools… molds… in its core the notebook people can use to learn something, anything." With the notebook as the core, the six stop being products. They become things the notebook grows as it is used:

| Capability | In the first plan | In the notebook |
|---|---|---|
| Knowledge graph | A map someone must build for every subject | Appears by itself from the links between your ideas and from packets. Never a starting task |
| Learning engine | Chooses your path | Chooses only today's 20 minutes, and says why. You can always overrule it |
| Practice | A separate environment | A kind of block on the page |
| Verified expertise | A portable record | What the notebook has seen you do, which you may show to someone |
| Mentors, collaboration | A network | One person you invite to a page. Later |
| Institutional academy | A sixth product | A school or company that shares packets and sees agreed results. Later; Kleon and Academy already do most of it |

---

## 3. How it is made: three layers

### Layer 1. The page and its blocks

| Kind | What it is | Examples |
|---|---|---|
| **Keep** | What you want to have | Text, picture, link, video, file, formula, code |
| **Ask** | What you want to be able to recall or decide | A question you wrote, one drafted from your text, a sorting task, a worked step to finish |
| **Prove** | What you want to be able to do | Explain it in your own words, solve a new case, write, record, build |

A learner turns a *Keep* into an *Ask* with one action. That action is the whole product: it is the moment a note becomes learning.

### Layer 2. Molds: a way of learning, without the subject

A mold gives an empty page a shape and a rhythm. It is not content.

| Mold | Shape |
|---|---|
| **A chapter** | Guess first, read, close the book, write what stayed, compare, make five questions |
| **An exam by a date** | Topics, a first check, a plan counted back from the day, mixed practice, two full trials |
| **A skill by doing** | One small project, what I must know for it, attempts, what went wrong, the next project |
| **A talk or a video** | Three questions before, short notes during, a summary from memory after |
| **Teach it** | Explain the subject to a beginner; the gaps in your explanation become the next pages |

People can change molds and save their own. This is what makes it "ever flexible" without becoming an empty page that asks the learner to design their own school.

### Layer 3. Packets: a subject, ready to open

A packet is a mold already filled for one subject: ideas, sources, checks and tasks, written and reviewed by a named person. It opens **inside your notebook as your pages**. You can cross out, add, and mix it with your own notes. That is the difference from a course, which you attend and leave.

---

## 4. What the notebook knows about you

For every idea it keeps the evidence, not a feeling:

1. **Met.** It is in your notebook.
2. **Recalled.** You answered without looking, more than once, days apart.
3. **Used.** You solved a case you had not seen before.
4. **Explained.** You put it in your own words, and the explanation held against a checklist.

Rules:
- Time spent and pages opened are never counted as knowing.
- Knowledge fades, so every state has a date. "Recalled in March" is not "knows".
- The learner sees all of it and can correct it.
- A person or a checked test is needed before anything is called *verified* to someone else. AI may draft and give feedback; it does not certify.

**What a day looks like.** You open Noeos and see *Today*: three things to recall, one thing to use, and the page you were on. About 20 minutes, with the reason beside each item. Then the notebook is yours.

---

## 5. Does this work? What the evidence says

- **AI tutoring built on good teaching can help.** In a Harvard physics trial students learned more in less time than in an active class ([study](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/)). A supervised tutor also did well in a trial with 165 UK pupils ([paper](https://arxiv.org/abs/2512.23633v1)).
- **AI on its own is not enough.** A field experiment with more than 6,000 pupils found it worked best inside a mastery routine, while mastery practice alone did not improve later results ([NBER](https://www.nber.org/papers/w35621)).
- **Free access to answers can harm learning.** Reading or trying first is safer ([IZA](https://docs.iza.org/dp18338.pdf)). Brookings advises the same caution ([review](https://brookings.edu/articles/what-the-research-shows-about-generative-ai-in-tutoring)).

What this means for the design: **attempt first, help second.** Noeos never shows an answer before the learner has tried, and its AI asks more than it tells.

---

## 6. Who else is close

| Product | Strong at | What it leaves open |
|---|---|---|
| **RemNote** | Notes, cards, spaced review and a graph together | Hard to learn; knowing means recalling cards, not using or explaining |
| **NotebookLM** | Answers, quizzes and cards from your sources | Works on a source, not on a person. We found no record of what you have mastered |
| **Notion** | Freedom, templates | Does not know or care whether you learned |
| **Course platforms** | Content | You attend; it is never yours |

`[ASSUMPTION]` The open place is *own notes + molds + proof of understanding*, in Uzbek and Russian as well as English. The honest risk: RemNote or Google could add any single part of it. What they cannot copy quickly is good packets in our languages and schools that already work with us.

---

## 7. The first person and the smallest version

**First person:** a student of 17 to 25 with one hard subject and a date: an admission exam, a university course, IELTS writing. They already take notes, they already feel the pain, and Schood already speaks to them. Not "everyone who wants to learn", not schools, not professionals.

**The smallest version that is truly Noeos**

| In | Out, on purpose |
|---|---|
| Pages with Keep, Ask and Prove blocks | A graph to look at |
| *Today*, with reasons | Automatic learning paths |
| Three molds: a chapter, an exam by a date, teach it | A marketplace of molds or packets |
| One packet, in one subject we already have reviewed content for | Labs, simulations, code running |
| AI that drafts questions from your own page and checks an explanation | AI that writes your notes for you |
| Works well on a phone | Teams, mentors, institutions, certificates |

**What we can reuse:** the review schedule from Schood English vocabulary, question types and lesson blocks from Kleon, tutor and material drafting from Schood AI, mastery by topic from Admission maths. One Schood account. `[VERIFY]` Production already holds 100 of its 100 allowed functions and 500 MB of data at most, so Noeos needs a paid Supabase plan or its own project before launch.

---

## 8. Test it before building it

Four weeks, ten people, almost no code:

1. Ten students bring one subject and one date.
2. They use an ordinary shared document with our three molds. We make their questions and *Today* list by hand each morning, with AI helping us.
3. In weeks 2 and 4 they solve new cases, not the ones they practised.

**Go on** if at least six still open it unasked in week 4, and most can solve new cases on ideas from week 1.
**Change the idea** if they like taking notes but skip *Today*: then it is only another notebook.
**Stop** if fewer than three return without a reminder.

These numbers are our proposal, small and rough by design. They tell us whether the habit forms, not whether Noeos teaches better than something else.

---

## 9. How it could earn `[ASSUMPTION]`

- **The notebook is free**, because people must trust it with years of notes, and they can always export everything.
- **People pay** for AI help and for packets.
- **Schools and companies pay** to give their own packets and see agreed results. Kleon customers are the natural first ones.

No prices are set. They are the owner's decision.

---

## 10. What can kill it

| Risk | Answer |
|---|---|
| **The empty page.** Freedom scares learners | It never opens empty: choose a mold, bring a file, or open a packet |
| **It becomes six products again** | Nothing enters the first version unless it makes *Keep → Ask → Prove* better |
| **Too few users.** Of 129 real Schood accounts, 5 signed in over 90 days (2026-12-17, [47](47_SHARED_LEARNER_CORE.md)) | The four-week test finds the first ten people before we write code |
| **It takes time from what can already be sold** | Kleon is live and has prices. Noeos stays a test until Kleon has its first paying company |
| **"Verified" that means nothing** | The word is not used until a person or a checked test stands behind it |

---

## 11. The name

*Noeos* is close to the Greek *noesis*, understanding, which fits. Two web searches found no company or trademark spelled exactly like it. Near names exist: **neoos** (a registered EU trademark for audio), **NEOS** (several US software marks) and **Noesis** (education). People will also misspell it. `[VERIFY]` A proper search in the EU, US and Uzbek registers, plus the domains, before any public use.

---

## 12. Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | Is the notebook the core, with the six capabilities growing out of it? | Yes |
| 2 | Who is first? | A student with one hard subject and a date |
| 3 | Build now, or test with ten people first? | Test first, four weeks |
| 4 | Part of Schood, or its own brand? | Same Schood account, own name, like Kleon |
| 5 | Which subject for the first packet? | The one where we can find ten students this month |
