# English Hub guided course

Each level from A1 to C2 has eleven study weeks. The plan arranges the published intensive units and extra activities by level, with multi-day projects for work, study and everyday life. Today’s suggestions use the learner’s individual skill levels and study-time settings. Completion comes from actual activity submissions and saved project runs. The plan keeps lessons available while checkpoints follow their own schedule.

The checkpoints give learners an initial check, feedback and a revision of the same task. A different scenario checks application. The one-week and four-week checks each use new material. The course contains 56 distinct briefs, including the original 16 B1 briefs. The server selects the next task and verifies due dates at write time. The review queue counts independent misses and clears an item when the learner succeeds on a fresh check.

## Decision

Keep the course, ordinary practice, and verified competency evidence as separate records. The Hub can show a course recommendation beside its existing daily plan. The course can link to an existing activity without awarding competency evidence for opening or completing it. This gives the daily experience a consistent path while keeping the strength of progress claims tied to what each check actually measures.

The immediate check uses keyed comprehension and identifies a specific detail in the learner’s writing. A comparison highlights the changes between drafts. Level-specific writing examples show decisions about task completion, organization, tone, and accuracy. Learners can also share writing for independent assessment. In a branching dialogue, learners can clarify an instruction, repair a misunderstanding and respond to a change. The course saves the completed dialogue path with the revision. Microphone recordings remain on the learner’s device. An intelligibility rating requires an acoustic assessment and calibration.

## Recordings

Run `deno run --no-lock scripts/english-content/export-course-recordings.ts` to export 14 checkpoint dialogues and 12 pronunciation drills. The dialogue scripts alternate speakers and have separate comprehension exercises. The pronunciation scripts include cues for final consonants, stress, confirmation questions, thought groups, and qualified statements. After Schood’s Google Cloud recording workflow is available, verify playback and correspondence with the script before adding an HTTPS asset URL to `ENGLISH_COURSE_RECORDINGS`. Until then, course recordings show **Coming soon**.

## Paid learner pilot

The course-quality screen gives authorized administrators coverage by level and skill, estimated playable hours, pending Listening work, and retention checks over time. CI checks for near-duplicate checkpoint passages and reuse of practice passages. For consented samples, reviewers give four independent judgments and a revision note backed by an exact excerpt. The learner receives feedback once two reviewers have rated the work. The screen reports agreement by criterion. Consent withdrawal removes the response from the queue and suppresses its shared feedback.

For the first cohort, record the number of enrolled learners and the period covered. Review per-stage completion each week and compare each learner’s baseline with a fresh task and delayed checks. Sample both clear and ambiguous Writing results for two independent ratings. Use differences between the human judgment and the detector to identify missed paraphrases and false detections. The first baseline has no eligibility denominator until a cohort start roster is supplied. Broader Writing assessment, speaking intelligibility, and CEFR advancement need validated evidence beyond these course checks.

## Release order

The existing `english-mastery` function serves `/course/<level>` and `/course/pathway/<level>`. Apply the additive pathway migration before deploying the updated `immersion-missions`, `hub`, and `english-mastery` functions. Verify paid and unpaid access, reviewer authorization, private progress after reload, a completed sample project, and B1 evidence created before this release. Leave the recordings map empty for this release.
