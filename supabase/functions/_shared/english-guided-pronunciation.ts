import type { IntensiveLevel } from './english-intensive.ts';

export type PronunciationDrill = { asset: string; title: string; focus: string; lines: [string, string, string] };
type Drill = [key: string, title: string, focus: string, lines: PronunciationDrill['lines']];
const drills: Record<IntensiveLevel, Drill[]> = {
  A1: [
    ['clock', 'Make the time clear', 'Stress the part of the time that changes. Leave a short pause before the correction.', ['The class is at one, right?', 'No, the class is at three.', 'It starts at three, not at one.']],
    ['place', 'Keep the last sound clear', 'Keep the last consonant when the next word starts quickly. Say the place as one short phrase.', ['The shop is next to the park.', 'Leave the bag by the stop.', 'Meet me at the desk.']],
  ],
  A2: [
    ['numbers', 'Confirm a repair number', 'Contrast the stressed syllables in thirteen and thirty. Repeat each number as a listener would hear it over the phone.', ['The last two digits are thirteen.', 'Did you say thirty?', 'Thirteen. One, three.']],
    ['instructions', 'Make two steps easy to follow', 'Separate the two steps. Put the stress on the object or place that helps the listener act.', ['First, take the cable out of the box.', 'Then leave the cable on my desk.', 'The empty box goes on the bottom shelf.']],
  ],
  B1: [
    ['changes', 'Give a corrected instruction', 'Place the strongest stress on the corrected location, then keep the unchanged time in a separate thought group.', ['We’re in Room Seven now.', 'The start time hasn’t changed.', 'Same time, different room.']],
    ['turns', 'Check you heard correctly', 'Let the confirmation question rise naturally. Leave a pause after the earlier option.', ['I can meet at the ticket office or at the café.', 'So you’re coming to the ticket office, right?', 'That’s right. Please wait on the café side of the street.']],
  ],
  B2: [
    ['conditionals', 'Make the condition audible', 'Pause between the condition and the recommendation. Emphasize the information that determines the choice.', ['If the display passes the test, we can open on Friday.', 'If it fails, we’ll use the loan display.', 'Either way, send the final date after the test.']],
    ['stance', 'Disagree without escalating', 'Keep the opening soft and move the main stress to the alternative interpretation.', ['I agree that the queue got shorter.', 'I’m less sure the booking form was the cause.', 'Could we test that with the staffing held constant?']],
  ],
  C1: [
    ['emphasis', 'Highlight the correction', 'Place contrastive stress on the narrow exception. Leave space for the next instruction.', ['Visitors should use the annex.', 'Registered volunteers can still enter through the north door.', 'After five, even volunteers should use the workshop entrance.']],
    ['chunks', 'Group complex information', 'Use a small pause to separate the recorded observation from its interpretation.', ['The depot figures measure when vehicles leave.', 'The passenger figures measure whether people catch the connection.', 'We need both before we revise the timetable.']],
  ],
  C2: [
    ['qualification', 'Carry a qualification through a long sentence', 'Keep the qualifying group together and make the point of contrast audible without flattening the uncertainty.', ['Among the volunteers who stayed to the end, reported confidence increased.', 'The follow-up responses used a different scale.', 'The two observations are useful, but they do not support a single regional estimate.']],
    ['agreement', 'Signal a provisional agreement', 'Use phrasing and intonation to keep the agreement clear while leaving the review condition open.', ['We can publish the limited result now.', 'That agreement applies until we have a comparable set of responses.', 'Once we have those data, we can revisit the broader wording.']],
  ],
};

export const pronunciationDrills = (level: IntensiveLevel): PronunciationDrill[] => drills[level].map(([key, title, focus, lines]) => ({
  asset: `pronunciation-2026-12-v1/${level.toLowerCase()}/${key}`, title, focus, lines,
}));
