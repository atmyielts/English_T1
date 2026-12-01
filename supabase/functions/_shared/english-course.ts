export const courseVersion = 'b1-2026-12-v1';
export const phases = ['baseline', 'revision', 'transfer', 'week', 'month'] as const;
export type CoursePhase = typeof phases[number];
export type Focus = 'reading' | 'writing';

// Each later check changes the setting and facts while exercising the same communicative outcome.
export type Brief = {
  title: string;
  notice: string;
  question: string;
  choices: [string, string, string];
  correct: 0 | 1 | 2;
  explanation: string;
  writing: string;
  detail: { label: string; phrases: string[] };
  speaking: string;
};

export type Week = {
  title: string;
  outcome: string;
  practiceUnit: string;
  briefs: [Brief, Brief, Brief, Brief];
  conversation: [string, string, string];
  clarifications: [string, string, string];
  listening: { question: string; choices: [string, string, string]; correct: 0 | 1 | 2; explanation: string; script: string[] };
};

export const course: Week[] = [
  {
    title: 'Handle a change of plan',
    outcome: 'Confirm an arrangement, resolve uncertainty and tell someone what to do.',
    practiceUnit: 'b1-the-library-trolley-at-three-stops',
    briefs: [
      {
        title: 'A different room',
        notice: 'The first-aid workshop still begins at 16:15. The session has moved from Room 2 to Room 7. Please bring the confirmation email on your phone. Anyone who uses the lift should enter through the side door.',
        question: 'What changed for every attendee?',
        choices: ['The start time', 'The room', 'The entrance'],
        correct: 1, explanation: 'The start time is unchanged. Only the room change applies to every attendee.',
        writing: 'Write to a coworker who has the old notice. Give the new room, confirm the time, and ask if they can still come.',
        detail: { label: 'the new room, Room 7', phrases: ['room 7', 'room seven'] },
        speaking: 'Call the organizer. Confirm the new room, then find out whether you can join if the bus makes you ten minutes late.',
      }, {
        title: 'A later arrival',
        notice: 'Tomorrow’s cycle repair session is still in the market hall. The instructor can no longer begin at 09:00. Everyone should now arrive at 09:40. People with a flat tyre can leave their bikes by the west gate beforehand.',
        question: 'When should a person without a flat tyre arrive?',
        choices: ['09:40', '09:00', 'Before the instructor arrives'],
        correct: 0, explanation: 'The new arrival time is for everyone. The early drop-off is optional for a specific group.',
        writing: 'Message a friend who plans to meet you there. Explain the updated arrival time and ask them to confirm they received it.',
        detail: { label: 'the new arrival time, 09:40', phrases: ['09:40', '9:40', 'nine forty', 'twenty to ten'] },
        speaking: 'Ask the organiser whether you need to sign in if you drop off a bike early. Check that you have understood their instructions.',
      }, {
        title: 'A new collection point',
        notice: 'Parcels for Saturday’s book exchange can now be collected from the ticket office. The main hall remains the place to donate books. Collection runs from 11:00 to 13:00, as before.',
        question: 'Where do you go if you only need to collect a parcel?',
        choices: ['The main hall', 'Either place', 'The ticket office'],
        correct: 2, explanation: 'The ticket office is for collection. Donations remain in the main hall.',
        writing: 'Send instructions to someone collecting your parcel. Identify the collection point and the time window.',
        detail: { label: 'the collection point, the ticket office', phrases: ['ticket office'] },
        speaking: 'Ask a volunteer what to do if your parcel is missing, then repeat their instructions in your own words.',
      }, {
        title: 'An entry change',
        notice: 'The street-facing entrance to the concert hall will close for a repair. For Thursday’s show, use the garden entrance on Lane Street. Doors still open at 19:10. People collecting printed tickets can do so inside.',
        question: 'What instruction applies to all Thursday ticket holders?',
        choices: ['Collect a printed ticket', 'Use the garden entrance', 'Arrive earlier than usual'],
        correct: 1, explanation: 'The garden entrance is the new way in. Ticket collection applies only to some people.',
        writing: 'Send a clear update to someone meeting you at the hall. Tell them which entrance to use and when doors open.',
        detail: { label: 'the garden entrance', phrases: ['garden entrance', 'entrance by the garden'] },
        speaking: 'Call to check whether the garden entrance is suitable for a guest who cannot use steps. Confirm an alternative if necessary.',
      },
    ],
    conversation: [
      'You’ve reached the workshop desk. Which session are you calling about?',
      'You have the right session. The time is unchanged, but the room moved. What will you tell your coworker?',
      'Your coworker says their bus might be late. What should we agree before you hang up?',
    ],
    clarifications: [
      'It’s the first-aid session that starts at 16:15. Is that the booking you have?',
      'Room 7 replaces Room 2. The time shown on your original booking still applies.',
      'The front desk stays open until 16:30. Ask your coworker to call the desk if the bus is delayed.',
    ],
    listening: {
      question: 'What should the late attendee do?',
      choices: ['Wait at Room 2', 'Call the front desk', 'Come to the workshop the next day'],
      correct: 1, explanation: 'The last reply says to contact the front desk if the bus is delayed.',
      script: [
        'Hello, I’m calling about the first-aid workshop. My confirmation says Room 2.',
        'We’ve moved it to Room 7, but it still starts at quarter past four.',
        'Thanks. My coworker is taking the bus. What should they do if it’s held up?',
        'Ask them to call the front desk. It stays open until half past four.',
      ],
    },
  }, {
    title: 'Choose between practical options',
    outcome: 'Compare options, explain a trade-off and recommend one that meets the constraints.',
    practiceUnit: 'b1-what-to-put-in-the-harvest-box',
    briefs: [
      {
        title: 'A cart for Saturday',
        notice: 'The garden club must move twelve bags of soil. The handcart takes four bags per trip and fits through both gates. The electric cart takes six bags per trip, but it only fits through the east gate. The east gate is locked on Saturday.',
        question: 'Which plan works for Saturday?',
        choices: ['Two trips with the electric cart', 'Three trips with the handcart', 'One trip with each cart'],
        correct: 1, explanation: 'Only the handcart fits through a gate that will be open, and it takes three loads of four.',
        writing: 'Recommend a cart to a volunteer. Give the reason and explain what they will need to do.',
        detail: { label: 'the handcart', phrases: ['handcart', 'hand cart', 'hand-cart'] },
        speaking: 'Explain your recommendation to a volunteer who wants to save a trip. Ask what would change their choice.',
      }, {
        title: 'A room for a workshop',
        notice: 'Fourteen volunteers need a room with a projector. The Maple Room seats sixteen and has a projector after 15:00. The River Room has a projector all day and seats twelve. The volunteers can meet at 16:00.',
        question: 'Which option meets both requirements?',
        choices: ['The River Room at 16:00', 'The Maple Room at 14:00', 'The Maple Room at 16:00'],
        correct: 2, explanation: 'The Maple Room has space for fourteen and the projector is available at 16:00.',
        writing: 'Recommend one room and time to the trainer. Explain why the other room is unsuitable.',
        detail: { label: 'the Maple Room', phrases: ['maple room'] },
        speaking: 'State your recommendation. Respond to a colleague who would prefer the meeting to start before 15:00.',
      }, {
        title: 'A route to the museum',
        notice: 'A group must reach the museum by 10:20. Bus 4 leaves at 09:50 and arrives at 10:25. Bus 9 leaves at 09:40 and arrives at 10:10. The group leader can meet everyone from 09:30.',
        question: 'Which bus should the group take?',
        choices: ['Bus 9', 'Bus 4', 'Either bus'],
        correct: 0, explanation: 'Both departure times are possible, but only Bus 9 arrives before 10:20.',
        writing: 'Tell the group leader which bus to take, when it leaves, and why you chose it.',
        detail: { label: 'Bus 9', phrases: ['bus 9', 'bus nine', 'number 9 bus'] },
        speaking: 'Explain your plan to someone who wants the later bus. Ask whether they can meet the group at 09:30.',
      }, {
        title: 'A place for a community meal',
        notice: 'The community meal needs space for twenty people and access to a kitchen. Willow Hall seats eighteen and includes a kitchen. Market Hall seats twenty-four. Its kitchen is available only on Sundays, and either day works for the organiser.',
        question: 'Which booking meets the group’s requirements?',
        choices: ['Willow Hall on Sunday', 'Market Hall on Saturday', 'Market Hall on Sunday'],
        correct: 2, explanation: 'Market Hall has room for twenty and includes kitchen access on Sundays.',
        writing: 'Tell the organiser which venue to book. Give the day and explain why the other venue fails.',
        detail: { label: 'Market Hall', phrases: ['market hall'] },
        speaking: 'Explain the available booking and agree what information you still need before confirming it.',
      },
    ],
    conversation: [
      'We can make fewer trips with the bigger cart. What limit should we check first?',
      'The east gate is locked. What workable plan would you suggest?',
      'I can help with one trip. What do we still need to arrange?',
    ],
    clarifications: [
      'The electric cart fits through the east gate only. That gate is locked this Saturday.',
      'The handcart carries four bags, and there are twelve in all. How many trips does that leave us?',
      'I’ll take the first load. We need someone to do the other two trips and put the empty cart back.',
    ],
    listening: {
      question: 'How many trips are still unassigned after the speaker offers to help?',
      choices: ['One', 'Three', 'Two'],
      correct: 2, explanation: 'The speaker offers to take one of the three loads. Two loads still need someone.',
      script: [
        'The bigger cart won’t fit through the gate that’s open. Can we get everything through with the small one?',
        'Yes. It holds four bags, and we have twelve. So we’ll need three trips.',
        'I can take the first load before I go. Could you find someone to help with the rest?',
        'Sure. I’ll put a note in the volunteer chat now.',
      ],
    },
  }, {
    title: 'Give someone usable instructions',
    outcome: 'Identify the order of steps and explain an exception clearly.',
    practiceUnit: 'b1-sort-costumes-for-a-fast-change',
    briefs: [
      {
        title: 'Returns at the repair café',
        notice: 'Put the repaired item in a bag, then write its job number on the label. Leave bagged items on the collection shelf. If an item needs another check, keep it on the orange tray instead of bagging it.',
        question: 'What happens to an item that needs another check?',
        choices: ['It goes straight to the orange tray', 'It is bagged before going to the orange tray', 'It is put on the collection shelf'],
        correct: 0, explanation: 'The orange tray is the exception. That item is kept out of the usual bagging process.',
        writing: 'Write instructions for a new volunteer. Explain the usual order and what to do with an unchecked item.',
        detail: { label: 'the orange tray', phrases: ['orange tray'] },
        speaking: 'Explain the process to a volunteer who has just started. Check how they would handle an unchecked item.',
      }, {
        title: 'Setting up a badge table',
        notice: 'Print name badges after checking names against the list, then arrange them by surname. If a person is missing from the list, give them a temporary badge and ask the coordinator to confirm their booking.',
        question: 'What should you do first if a name is missing?',
        choices: ['Print a badge with the name they give you', 'Give them a temporary badge', 'Ask them to join a different queue'],
        correct: 1, explanation: 'A missing name uses the temporary badge process, followed by a booking check.',
        writing: 'Leave a short guide for someone taking over the badge table. Include what happens when a name is missing.',
        detail: { label: 'a temporary badge', phrases: ['temporary badge'] },
        speaking: 'Walk a new helper through the normal process, then deal with a visitor whose name is missing.',
      }, {
        title: 'Boxing seedlings',
        notice: 'Wait for volunteers to attach a plant label before putting a seedling in the transport box. Set a seedling with a broken pot on the blue mat, even if a plant label is already attached. A supervisor will help later.',
        question: 'A seedling has a label and a broken pot. Where should it go?',
        choices: ['The transport box', 'Back at the labelling table', 'The blue mat'],
        correct: 2, explanation: 'The special rule for a broken pot applies even when the plant has a label.',
        writing: 'Explain the normal boxing rule and what to do with a broken pot.',
        detail: { label: 'the blue mat', phrases: ['blue mat'] },
        speaking: 'A volunteer says a labelled seedling can always be packed. Clarify when that is true and when it changes.',
      }, {
        title: 'Preparing borrowed tablets',
        notice: 'Charge each returned tablet before returning it to its numbered slot. Check the screen as you plug it in. If the screen is cracked, leave the tablet in the locked drawer and tell the technician. Do this even if the battery is full.',
        question: 'Where does a fully charged tablet with a cracked screen go?',
        choices: ['The locked drawer', 'Its numbered slot', 'The charging table'],
        correct: 0, explanation: 'A cracked screen is a separate exception. Charge level does not change it.',
        writing: 'Write a short handover to a colleague. Give the normal rule and the exception for a cracked screen.',
        detail: { label: 'the locked drawer', phrases: ['locked drawer'] },
        speaking: 'Explain the exception to a coworker, then ask them to repeat what they will do next.',
      },
    ],
    conversation: [
      'I’ve just arrived to help. What should I do with a repaired item when I receive it?',
      'There are two items here. One still needs checking. Where would you put it?',
      'I’m about to hand over the desk. How can I explain the exception to the next person clearly?',
    ],
    clarifications: [
      'If it’s ready, bag it first and then label it with the job number.',
      'There’s an orange tray for items that still need a check. Those items stay out of the bags.',
      'Say which items go on the orange tray and what you do with everything else.',
    ],
    listening: {
      question: 'Does a repair that needs a final check go into a bag?',
      choices: ['No, keep it unpacked on the orange tray', 'Yes, then take it to the orange tray', 'Yes, once its number is on the label'],
      correct: 0, explanation: 'In the second reply, the speaker says that items on the orange tray stay out of the bags.',
      script: [
        'I’m taking over the returns desk. Do I put everything into bags straight away?',
        'Only if the repair has been checked. Label those bags with the job number.',
        'What if the person who fixed it has left a note asking for one more check?',
        'Leave it unpacked on the orange tray. The person doing the final check will look there first.',
      ],
    },
  }, {
    title: 'Report what is known and what is missing',
    outcome: 'Summarise evidence, flag an unknown and propose a practical next step.',
    practiceUnit: 'b1-before-the-walkway-opens-litter-survey',
    briefs: [
      {
        title: 'A report on a park sign',
        notice: 'On Monday, three walkers said the path sign was hard to read at dusk. The caretaker found a loose angle bracket on Tuesday and tightened it. Nobody has reported whether the sign is easier to read at dusk now.',
        question: 'What is still unknown?',
        choices: ['Which component was loose', 'Whether the sign is now easier to read at dusk', 'When the caretaker visited'],
        correct: 1, explanation: 'The repair is reported, but there has been no observation of dusk visibility since then.',
        writing: 'Brief a colleague on the problem and repair. Explain what you would check next before saying the problem is solved.',
        detail: { label: 'a check at dusk', phrases: ['at dusk', 'around dusk', 'after sunset'] },
        speaking: 'Give a short update to the park coordinator. Explain one fact and one unknown, then propose a specific check.',
      }, {
        title: 'A repair to a loudspeaker',
        notice: 'The auditorium speaker cut out during Tuesday’s rehearsal. A technician replaced a worn cable. The speaker worked in an empty room for ten minutes on Wednesday. No one has tested it at rehearsal volume with the hall full.',
        question: 'Which conclusion is supported?',
        choices: ['The speaker works during full rehearsals', 'The new cable failed on Wednesday', 'The speaker worked during the short test, and a full rehearsal test is still needed'],
        correct: 2, explanation: 'The short Wednesday test succeeded, but the rehearsal conditions have not been tested.',
        writing: 'Update the rehearsal leader. Specify the test that passed and the next test still needed.',
        detail: { label: 'a test at rehearsal volume or in a full hall', phrases: ['rehearsal volume', 'full hall', 'full rehearsal', 'hall is full', 'crowded hall'] },
        speaking: 'Tell a musician what the technician found. Respond if they ask whether the next rehearsal is guaranteed to run without interruptions.',
      }, {
        title: 'A trial of revised labels',
        notice: 'The library moved shelf labels from the bottom to eye level. Five adults found a sample book without help. The children’s group was away during the trial, so there are no results from children yet.',
        question: 'What additional evidence would support a conclusion about children?',
        choices: ['A repeat of the task with children', 'More information about the height of the old labels', 'Another trial with the same adults'],
        correct: 0, explanation: 'To know whether children can use the labels, run the same kind of task with children.',
        writing: 'Summarise the adults’ result and propose a check that addresses the missing evidence.',
        detail: { label: 'a check involving children', phrases: ['with children', 'with the children', 'ask children', 'ask the children', 'test children', 'children try', 'children repeat'] },
        speaking: 'Give the head librarian an update and be clear about which users the result currently covers.',
      }, {
        title: 'A change to lunch service',
        notice: 'An office moved its lunch counter closer to the door. The queue was shorter on Tuesday and Wednesday. Both days had fewer visitors than usual. The next busy day is Friday.',
        question: 'Why can’t the manager yet say the new location reduced waiting?',
        choices: ['The counter was moved back on Wednesday', 'Fewer visitors could also explain the shorter queue', 'No one recorded the queue on Tuesday'],
        correct: 1, explanation: 'Visitor numbers changed at the same time as the location, so the short queue alone does not resolve the cause.',
        writing: 'Report what happened, give another possible explanation, and recommend a specific check on Friday.',
        detail: { label: 'the Friday check', phrases: ['friday'] },
        speaking: 'Explain to the manager why the first observations are encouraging and what would give you stronger evidence.',
      },
    ],
    conversation: [
      'A colleague says the sign is fixed. Which observation can we confirm?',
      'The bracket is tighter. What question about dusk remains open?',
      'We can send a volunteer tomorrow. What should they record?',
    ],
    clarifications: [
      'We know the bracket was loose and that the caretaker tightened it on Tuesday.',
      'Nobody has tried to read the sign at dusk since the repair.',
      'Ask them to record the time and whether they could read the sign from the path.',
    ],
    listening: {
      question: 'What evidence should the volunteer collect?',
      choices: ['A count of the walkers who passed', 'The time and whether the sign was readable from the path', 'A measurement of the bracket’s angle'],
      correct: 1, explanation: 'The last reply says to check the time and readability from the path.',
      script: [
        'The caretaker tightened the bracket, so can we tell people the sign is fixed?',
        'We can say the bracket’s secure. We still don’t know if anyone can read it easily at dusk.',
        'I’ll ask a volunteer to walk that way this evening. What details do we need?',
        'Ask them to note the time and whether they could read the sign from the path.',
      ],
    },
  },
];

export function briefFor(week: number, phase: CoursePhase, weeks: readonly Week[] = course): Brief {
  const brief = weeks[week - 1]?.briefs[phase === 'revision' ? 0 : Math.max(0, phases.indexOf(phase) - 1)];
  if (!brief) throw new RangeError('Unknown English course brief');
  return brief;
}

export const recordingScript = (week: Week): string[] => week.listening.script;

export const listeningExercise = ({ script: _script, ...exercise }: Week['listening']) => exercise;

export const publicBrief = ({ correct: _correct, explanation: _explanation, detail: _detail, ...learner }: Brief) => learner;

export type ResponseInput = { choice: number; writing: string; speaking: string; interaction?: number[] };
export type CourseResult = {
  reading: boolean;
  readingFeedback: string;
  writingDetail: boolean;
  writingTarget: string;
  writingExcerpt: string | null;
  speakingSample: boolean;
};

const normalize = (text: string) =>
  text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}:]+/gu, ' ').trim();

export function evaluate(brief: Brief, input: ResponseInput): CourseResult {
  const chunks = input.writing.trim().match(/[^.!?\n]+[.!?]?/g) ?? [];
  const evidence = chunks.find((chunk) => brief.detail.phrases.some((phrase) =>
    ` ${normalize(chunk)} `.includes(` ${normalize(phrase)} `),
  ));
  return {
    reading: input.choice === brief.correct,
    readingFeedback: brief.explanation,
    writingDetail: Boolean(evidence),
    writingTarget: brief.detail.label,
    writingExcerpt: evidence?.trim().slice(0, 240) ?? null,
    speakingSample: Boolean(input.speaking.trim()),
  };
}

export type CourseAttempt = {
  week: number;
  phase: CoursePhase;
  submitted_at: string;
  result: CourseResult;
  input: ResponseInput;
};

export const phaseDelay = { baseline: 0, revision: 0, transfer: 0, week: 7, month: 28 };
const dayMs = 86_400_000;
export type NextTask = { week: number; phase: CoursePhase; dueAt: string | null };

export function nextTask(attempts: CourseAttempt[], now: number, weekCount = course.length): NextTask | null {
  const path: NextTask[] = [];
  const start = attempts.find((row) => row.week === 1 && row.phase === 'baseline')?.submitted_at;
  for (let week = 1; week <= weekCount; week++) {
    const rows = attempts.filter((row) => row.week === week);
    const phase = phases.find((stage) => !rows.some((row) => row.phase === stage));
    if (!phase) continue;
    if (phase === 'baseline' && week > 1 &&
        !attempts.some((row) => row.week === week - 1 && row.phase === 'transfer')) continue;
    const transfer = rows.find((row) => row.phase === 'transfer')?.submitted_at;
    const due = phaseDelay[phase] && transfer ? Date.parse(transfer) + phaseDelay[phase] * dayMs
      : phase === 'baseline' && start ? Date.parse(start) + (week - 1) * 7 * dayMs : null;
    path.push({ week, phase, dueAt: due === null ? null : new Date(due).toISOString() });
  }
  const ready = path.filter((item) => !item.dueAt || Date.parse(item.dueAt) <= now);
  return ready.find((item) => phaseDelay[item.phase] > 0) ?? ready[0]
    ?? path.sort((left, right) => Date.parse(left.dueAt ?? '') - Date.parse(right.dueAt ?? ''))[0] ?? null;
}

export const focusFor = (attempt: Pick<CourseAttempt, 'result'> | null | undefined): Focus | null =>
  attempt ? !attempt.result.reading ? 'reading' : !attempt.result.writingDetail ? 'writing' : null : null;

export type CourseReview = { week: number; skill: Focus; title: string; practiceUnit: string; misses: number; dueAt: string | null };

export function courseReviews(attempts: readonly CourseAttempt[], weeks: readonly Week[]): CourseReview[] {
  const review: CourseReview[] = [];
  weeks.forEach((week, index) => {
    const independent = attempts.filter((item) => item.week === index + 1 && item.phase !== 'revision');
    const latest = independent.at(-1);
    if (!latest) return;
    const transfer = independent.find((item) => item.phase === 'transfer');
    const delay = latest.phase === 'transfer' ? phaseDelay.week : latest.phase === 'week' ? phaseDelay.month : null;
    const dueAt = transfer && delay ? new Date(Date.parse(transfer.submitted_at) + delay * dayMs).toISOString() : null;
    for (const skill of ['reading', 'writing'] as const) {
      const passed = (item: CourseAttempt) => skill === 'reading' ? item.result.reading : item.result.writingDetail;
      if (passed(latest)) continue;
      const misses = independent.filter((item) => !passed(item)).length;
      review.push({ week: index + 1, skill, title: week.title, practiceUnit: week.practiceUnit, misses, dueAt });
    }
  });
  return review.sort((a, b) => b.misses - a.misses || a.week - b.week);
}
