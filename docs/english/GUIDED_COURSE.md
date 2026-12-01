# English Hub guided course

The course builds on the Hub’s paid skill access, intensive library, and competency evidence. A1–C2 have guided practice sequences linked to the intensive library. B1 is the first course with stored responses, targeted recommendations and scheduled checks. Each B1 unit addresses an observable task across reading, writing and speaking, with linked grammar and vocabulary practice.

The course gives learners an initial check, feedback and a revision of the same task. A different scenario then checks application. A one-week and a four-week check use different material. The server selects the next task and verifies due dates at write time. The learner can open any entitled practice activity while an assessment is waiting.

## Decision

Keep the course, ordinary practice, and verified competency evidence as separate records. The Hub can show a course recommendation beside its existing daily plan. The course can link to an existing activity without awarding competency evidence for opening or completing it. This gives the daily experience a consistent path while keeping the strength of progress claims tied to what each check actually measures.

The first release uses keyed comprehension and a narrow detector for a detail in the learner’s written response. The feedback identifies the detail and quotes where it appears. A learner can rehearse with scripted conversation turns and record and replay two tries on the device. Typed speaking notes document rehearsal. An intelligibility rating requires an acoustic assessment and calibration.

## Recordings

Run `deno run --no-lock scripts/english-content/export-course-recordings.ts` to export the four authored dialogues. Each asset contains a two-speaker script and a linked comprehension exercise. After Schood’s Google Cloud recording workflow is available, generate those dialogues and verify that each released file plays and matches its script before adding its HTTPS URL to the `ENGLISH_COURSE_RECORDINGS` JSON mapping on the Edge Function. The course shows **Coming soon** while those assets are pending.

## Paid learner pilot

The course-quality screen gives authorized administrators eligible and submitted counts by unit and phase, Reading results, detail detections, and counts of written speaking notes. Administrators can independently rate Writing responses that learners choose to share. The screen counts agreement between reviewers and compares the automated detail detector to the pair’s judgment of the key action. The work remains private and learners can withdraw review access.

For the first cohort, record the number of enrolled learners and the period covered. Review per-stage completion each week and compare each learner’s baseline with a fresh task and delayed checks. Sample both clear and ambiguous Writing results for two independent ratings. Use differences between the human judgment and the detector to identify missed paraphrases and false detections. The first baseline has no eligibility denominator until a cohort start roster is supplied. Broader Writing assessment, speaking intelligibility, and CEFR advancement need validated evidence beyond these course checks.

## Release order

The B1 API runs at `/english-mastery/course/b1` on the existing Edge Function. The frontend can deploy before the additive migration and the updated function. Until both are ready, the B1 page shows its preparation state and the optional Today panel stays hidden. After deployment, verify an entitled learner, an unentitled learner, the reviewer boundary, and resumption of a saved course response. Leave Listening in its pending state until its release assets pass playback and content review.
