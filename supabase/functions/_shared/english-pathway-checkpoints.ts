import { course, courseVersion, type Brief, type Week } from './english-course.ts';
import type { IntensiveLevel } from './english-intensive.ts';

type Prompt = [title: string, source: string, question: string, choices: Brief['choices'], correct: Brief['correct'],
  explanation: string, writing: string, detail: string, variants: string[], speaking: string];

const brief = ([title, notice, question, choices, correct, explanation, writing, label, phrases, speaking]: Prompt): Brief =>
  ({ title, notice, question, choices, correct, explanation, writing, detail: { label, phrases }, speaking });

type Rehearsal = { turns: [string, string, string]; clarify: [string, string, string] };
type Studio = { script: [string, string, string, string]; question: string; choices: Brief['choices']; correct: Brief['correct']; explanation: string };

function unit(title: string, outcome: string, practiceUnit: string, prompts: [Prompt, Prompt, Prompt, Prompt],
  rehearsal: Rehearsal, listening: Studio): Week {
  return { title, outcome, practiceUnit, briefs: [brief(prompts[0]), brief(prompts[1]), brief(prompts[2]), brief(prompts[3])],
    conversation: rehearsal.turns, clarifications: rehearsal.clarify, listening };
}

const beginner: Week[] = [
  unit('Find the right place', 'Give directions to one place using a clear landmark.', 'the-quiet-corner-sign', [
    ['Two doors at the pool', 'The big door is closed today. For lessons, use the blue door next to the bike racks. The front desk is just inside.',
      'Which door is open for lessons?', ['The big door', 'The blue door', 'The office door'], 1,
      'The sign names the blue door. The bike racks help you find it.', 'Text a friend who has a lesson. Say which door to use and what is next to it.',
      'the blue door', ['blue door'], 'Ask a worker how to find the desk from the blue door.'],
    ['A box at the bakery', 'Your bread is in Box 4 behind the counter. Box 2 has cakes for the café. Show your order number to the person at the counter.',
      'Where is your bread?', ['In Box 4', 'In Box 2', 'At the café'], 0,
      'Box 4 is for the bread in your order. Box 2 is for the café.', 'Send your brother a note so he can collect the bread. Include the box and what to show.',
      'Box 4', ['box 4', 'box four'], 'Ask a worker where to stand while you wait for the box.'],
    ['The small book room', 'The book group is in Room 6 this morning. Room 3 is for quiet study. Go upstairs. Room 6 is next to the window at the end of the hall.',
      'Where does the book group meet?', ['In Room 3', 'By the entrance', 'In Room 6'], 2,
      'Room 6 is for the group. Room 3 has a different purpose.', 'Tell a new member the room and one place they can see nearby.',
      'Room 6', ['room 6', 'room six'], 'Ask another member what is next to the room.'],
    ['Pick up the keys', 'The office opens at ten. Before ten, get the hall keys from the kiosk opposite the car park. Leave your name with the person there.',
      'Where do you get the keys at nine?', ['The office', 'The kiosk', 'The car park'], 1,
      'At nine the office is closed, so the kiosk has the keys.', 'Leave a short message for someone arriving at nine. Say where to go and what to tell the worker.',
      'the kiosk', ['kiosk'], 'Ask which side of the road the kiosk is on.'],
  ], {
    turns: ['Hello. Are you here for a swimming lesson?', 'Please go to the blue door. Can you see the bike racks?', 'Yes, that is the door. Where will you go first when you get inside?'],
    clarify: ['This is the pool. The sports shop is next door.', 'The blue door is beside the racks, past the big door.', 'The desk is just through the blue door, on your left.'],
  }, {
    script: ['Are the ticket machines still outside the library?', 'Only the small one. The big machine is inside now.', 'Where is it inside?', 'It is by the returns desk, across from the lift.'],
    question: 'Where is the big machine now?', choices: ['By the returns desk', 'Outside the library', 'Inside the lift'], correct: 0,
    explanation: 'The second speaker says the big machine is inside near the returns desk.',
  }),
  unit('Pass on a simple change', 'Tell someone the new time and what they need to bring or do.', 'aprons-for-the-cooking-room', [
    ['The bike lesson starts later', 'The Saturday bike lesson starts at eleven, not ten. Bring your helmet. You do not need to bring a bike.',
      'When does the lesson start now?', ['At ten', 'At eleven', 'At twelve'], 1,
      'Eleven is the new start time. Ten is the old time.', 'Write a message about the new time and what your friend needs to bring.',
      'eleven', ['eleven', '11'], 'Ask whether you can borrow a bike at the lesson.'],
    ['Breakfast in the hall', 'Breakfast for visitors is at eight today. It is in the hall, not the café. Bring the white ticket from your room.',
      'Where do visitors eat breakfast?', ['In the hall', 'In the café', 'In their room'], 0,
      'The location has moved from the café to the hall.', 'Tell your relative the new place, the time, and which ticket to bring.',
      'the white ticket', ['white ticket'], 'Tell a visitor which ticket to show and ask if they have it.'],
    ['Plants for the classroom', 'Please bring your classroom plant on Tuesday. Do not bring it on Monday. Put your name on the pot and leave it by the sink.',
      'What should students put on the pot?', ['The plant price', 'Their name', 'The room number'], 1,
      'The notice asks students to put their own names on the pots.', 'Tell someone the right day and where to leave the plant.',
      'Tuesday', ['tuesday'], 'Ask your classmate whether they know where the sink is.'],
    ['The shoe shop opens early', 'The shoe shop opens at nine tomorrow, one hour earlier than usual. If you are collecting a repair, bring the green card. The shop closes at four.',
      'What does a repair customer bring?', ['The receipt from the café', 'A green bag', 'The green card'], 2,
      'The green card is for repair collection. No green bag is mentioned.', 'Text your aunt about the opening time and the card she needs.',
      'the green card', ['green card'], 'Ask the worker whether eleven is a good time to collect shoes.'],
  ], {
    turns: ['Are you coming to the bike lesson tomorrow?', 'The coach changed the start time. What will you tell your friend?', 'Good. Tell them one thing to bring and one thing they can leave at home.'],
    clarify: ['It is the outdoor class on Saturday morning.', 'It starts at eleven now, one hour later.', 'Bring a helmet. The club has bikes to borrow.'],
  }, {
    script: ['Is the birthday lunch still at twelve?', 'No, it is at half past twelve. The kitchen needs a little more time.', 'Should I bring the paper plates?', 'Yes, please. Leave the cups at home.'],
    question: 'What should the visitor bring?', choices: ['Cups', 'Paper plates', 'Food from home'], correct: 1,
    explanation: 'The host asks for the plates and says to leave the cups at home.',
  }),
];

const elementary: Week[] = [
  unit('Agree on a workable handover', 'Compare two options and confirm a time, place and way to get in.', 'a-windproof-field-class', [
    ['Collect a sewing machine', 'The machine is ready for collection. The repair shop can open its side entrance at 4:30, or you can collect it from the café at 5:15. The café closes at 5:30. Your sister finishes work at five and will collect it for you.',
      'Which collection plan can your sister use?', ['The side entrance at 4:30', 'The café at 5:15', 'The café after 5:30'], 1,
      'Your sister can arrive after five. The café option fits between that time and closing.', 'Confirm the option to your sister. Say where to go and ask her to bring the repair number.',
      'the café at 5:15', ['5:15', 'quarter past five', 'five fifteen'], 'Call the café to ask who will have the machine.'],
    ['The art cupboard key', 'The tutor can drop the key off at the main office at noon. It closes at one. She can also leave it with the caretaker in the gym at two. David arrives at 1:40 and needs the key before 2:30.',
      'Who should David ask?', ['The tutor at noon', 'Someone at the closed office', 'The caretaker in the gym'], 2,
      'David misses the office hours. At two he can collect the key from the caretaker.', 'Write to David. Tell him the location and time and ask him to return the key to the same person.',
      'the caretaker', ['caretaker'], 'Ask which door David should use if the gym is busy.'],
    ['Return the hiking boots', 'The rental counter is open until three on Friday. The shop has a returns locker open until seven, but you must have the code. Your bus arrives at 4:10. The shop can text you the code before your journey.',
      'What will make the Friday return possible?', ['The locker code', 'A visit to the counter at 4:10', 'A later bus'], 0,
      'You arrive after the counter closes. The locker is open and requires a code.', 'Ask for the code and tell the shop when you expect to return the boots.',
      'the locker code', ['code', 'pin'], 'Explain why you need the code before you start travelling.'],
    ['Share the projector', 'Mina can bring the projector to Class 2 at 8:30 or leave it in reception after 9:15. The lesson starts at nine, but Jamal can enter Class 2 at 8:20. The cable is in a separate bag.',
      'Which plan gets the equipment to Jamal in time?', ['Reception after 9:15', 'Class 2 at 8:30', 'Reception five minutes after nine'], 1,
      'Jamal is there before 8:30 and the lesson has not yet started.', 'Confirm the earlier handover and remind Mina about the separate bag.',
      'the cable', ['cable', 'lead'], 'Ask where to put the projector after the lesson.'],
  ], {
    turns: ['I can put the machine in the café after five, or you can come to the shop earlier.', 'When can your sister leave work? The café closes at half past five.', 'That works. What number will she show when she comes in?'],
    clarify: ['The shop option is half past four at the side entrance.', 'We agreed on quarter past five. There is time to collect it before closing.', 'It is the repair number on the small slip, below your name.'],
  }, {
    script: ['I finished the hems on your curtains. Do you want them left at the workroom?', 'I can come after six, but the workroom shuts at five.', 'I can leave them at the dry cleaner until seven. Take the yellow receipt.', 'Great. I’ll collect them at twenty past six.'],
    question: 'What proof will the customer need?', choices: ['A yellow receipt', 'A workroom pass', 'A new order form'], correct: 0,
    explanation: 'The dry cleaner can hand over the curtains when the customer shows the yellow receipt.',
  }),
  unit('Explain who needs to do what', 'Combine a request and a limit into an update that another person can act on.', 'making-copies-for-the-study-circle', [
    ['Print maps for the walking group', 'There are fourteen walkers. Six already have the old map, which shows the right route but the wrong starting point. You can print eight new maps. Everyone needs to know that the group now starts at the clock tower.',
      'Who needs to get the starting-point update?', ['Only the people with no map', 'Only the six with the old map', 'All fourteen walkers'], 2,
      'The new starting point applies to everyone even though only eight need a copy.', 'Write a group notice. Say where you will start and explain who needs a new map.',
      'the clock tower', ['clock tower'], 'Tell a walker with an old map whether to use it and what to change.'],
    ['Labels for the donation shelves', 'The book stall is collecting hardback books today. Paperbacks go to a different group on Sunday. The sign on the hall door still says ‘all books today’. Two volunteers are already waiting inside.',
      'Which change belongs on the hall sign?', ['Hardbacks only today', 'No books this week', 'Paperbacks only today'], 0,
      'The sign must tell people which books can be brought today. Paperbacks are collected later.', 'Write a new sign that gives today’s rule and the right day for paperbacks.',
      'Sunday for paperbacks', ['sunday'], 'Explain the change to a volunteer who brought both types.'],
    ['Seats for a model train show', 'The early session is full. Four seats are free at three. The platform next to the entrance has one step. A visitor asks about a way in without steps. Volunteers can open the ramp door at the back.',
      'Which entrance should the volunteer offer?', ['The platform by the entrance', 'The ramp door at the back', 'The door on the early-session platform'], 1,
      'The back door has a ramp. The platform next to the entrance has a step.', 'Reply to the visitor. Offer a time and give the step-free route.',
      'the back ramp', ['ramp door', 'back door', 'ramp at the back'], 'Ask how many seats the visitor needs before you reserve them.'],
    ['Move the practice piano', 'The piano can be moved on Thursday morning if the studio is empty. Students have a class there at ten. The movers can arrive at eight or at 10:30. The caretaker asks for a plan and needs twenty minutes to unlock the side gate.',
      'Which time should the caretaker confirm?', ['10:30 during the class', 'Ten, when students arrive', 'Eight, before the class'], 2,
      'Eight gives time for the move before the room is in use.', 'Write to the caretaker with the arrival time and ask for the side gate to be open before then.',
      'eight o’clock', ['eight', '8:00', '8 am'], 'Explain why you ruled out the later time.'],
  ], {
    turns: ['I can only print eight copies. Do all fourteen people actually need one?', 'Some walkers are using the old map. Will they know where to meet?', 'Before I send anything, tell me what belongs in the same message for everybody.'],
    clarify: ['Six people already own the earlier map.', 'Their route still works, but the marked start is wrong.', 'The clock tower is the new meeting point for all walkers.'],
  }, {
    script: ['I have ten paint trays for the twelve people on the list.', 'Leila and Tomas have their own. You only need to set out ten.', 'Should I email just the ten people who need one?', 'Email everyone about the studio change. Room 5 is closed.'],
    question: 'Who should receive the room update?', choices: ['The two who own trays', 'Only the ten using shared trays', 'All twelve people'], correct: 2,
    explanation: 'Tray ownership reduces the equipment needed, but everyone needs to know the new studio plan.',
  }),
];

const upperIntermediate: Week[] = [
  unit('Separate an outcome from its explanation', 'Compare accounts and tell a stakeholder what the evidence can support.', 'b2-the-two-versions-of-a-meal-voucher', [
    ['A faster tool desk', 'The workshop log shows that average waits fell from twelve to seven minutes during the reservation trial. The coordinator credits the booking form. An assistant says the desk also had an extra worker on every trial day. The log does not record waits during a trial day with ordinary staffing.',
      'Which conclusion is best supported?', ['The form accounts for all five minutes', 'Waits fell during the trial; the cause is uncertain', 'The extra worker made no difference'], 1,
      'The log supports the change in waits. The two changes happened together.', 'Write a short update for the committee. Separate the result from the two possible explanations and propose a fair comparison.',
      'the staffing change', ['extra worker', 'extra staff', 'staffing', 'additional worker'], 'Explain to the coordinator why the lower wait can be reported even while its cause is uncertain.'],
    ['Why fewer trays came back', 'A canteen reported fewer discarded trays after replacing printed menus with a board. The cleaning team confirms the drop, but the board went up during a week with no after-school clubs. The manager has only tray counts, not the number of meals served each day.',
      'What evidence would best strengthen the comparison?', ['Meals served on matched club days', 'A photograph of the new menu', 'The price of the old trays'], 0,
      'Matched days and meals served would help distinguish a real rate change from fewer customers.', 'Brief the manager on the finding and name a fair denominator for reporting the trend.',
      'meals served', ['meals served', 'meals sold', 'per meal', 'number of meals'], 'Explain what the raw tray counts cannot tell you about individual behavior.'],
    ['A quieter repair workshop', 'Reported complaints dropped from eighteen to eleven after a repair hall changed its opening hours. At the same time, the complaints form began requiring an account. A set of sound readings was collected for only two of the new evenings. The team wants to announce that people now hear less noise.',
      'What is the most responsible headline?', ['Noise fell by seven units', 'Longer hours solved the problem', 'Recorded complaints declined'], 2,
      'Complaint counts changed, but reporting barriers and limited sound measurements complicate the noise claim.', 'Draft an accurate headline and a two-sentence caveat. Say what data the team should collect next.',
      'a change in the reporting process', ['account', 'reporting change', 'harder to report'], 'Answer a resident who says the figures prove the hall is quieter.'],
    ['A popular study counter', 'Study-room bookings increased after a help counter began operating. During the same month the site also added a second study room. Most visitors who answered the exit survey praised the counter, but only people who made a booking were asked to respond.',
      'Which statement accounts for the limits of the data?', ['The counter alone increased bookings', 'Bookings rose while capacity and support changed', 'Nobody was helped by the counter'], 1,
      'Both changes could affect bookings. A survey of bookers cannot distinguish their effects.', 'Write a briefing that credits the evidence about the counter and explains how increased capacity affects interpretation.',
      'the second study room', ['second room', 'second study room', 'more capacity', 'increased capacity'], 'Ask for a comparison that includes people who did not complete a booking.'],
  ], {
    turns: ['Can I tell the committee that the form cut waiting times?', 'The desk had one more worker on trial days. How would you word the change?', 'We only have capacity for one more trial week. What would you keep the same?'],
    clarify: ['Both the form and the extra worker started on the same days.', 'The waits are real data. Which change caused them is a separate question.', 'A fair comparison could keep staffing constant while the booking method changes.'],
  }, {
    script: ['Our bicycle repair queue got shorter when we added time slots.', 'Yes, but the spare-parts stall moved into the hall the same week.', 'Could the stall be why people finished sooner?', 'Possibly. Run both booking methods on days with the stall in the same place.'],
    question: 'What does the second speaker propose holding constant?', choices: ['The stall location', 'The queue length', 'The booking method'], correct: 0,
    explanation: 'The proposal compares booking methods while the stall stays in one location.',
  }),
  unit('Negotiate a conditional recommendation', 'State who can review a decision, protect fair process, and explain the next step.', 'b2-before-the-festival-panel-votes', [
    ['A judge knows a supplier', 'A festival judge volunteered to score three equipment quotes. After receiving the list, she says she helped one supplier set up its catalogue and still advises it informally. The panel rules let a judge explain technical terms but require someone unconnected to score that supplier.',
      'Which action follows the rules?', ['Ignore an informal link', 'Ask the judge to withdraw from all technical discussion', 'Use an independent scorer for the linked quote'], 2,
      'The rules permit technical explanation and separate the scoring decision.', 'Write a note to the panel chair. Name the connection, propose a fair arrangement, and say what to record.',
      'independent scoring', ['independent scorer', 'independent review', 'unconnected reviewer'], 'Explain the arrangement to a judge who wants to defend the technical advice already given.'],
    ['A local film shortlist', 'An events committee has shortlisted four films. Omar translated one of them as a paid freelance job last year. The chair can invite a substitute to vote on that film. Omar has important information about the venue’s accessible subtitles and may explain it before leaving the vote.',
      'How can the group use Omar’s expertise fairly?', ['Let him explain subtitle options, then use the substitute for the vote', 'Count his vote twice for technical films', 'Remove subtitles from the decision'], 0,
      'The information can be useful without Omar taking part in the decision about his film.', 'Write an instruction for the minute-taker covering the technical input and the voting arrangement.',
      'the substitute vote', ['substitute', 'replacement voter'], 'Answer someone who thinks Omar’s expertise automatically makes his vote impartial.'],
    ['Decide on the demo room', 'A research club is choosing a room for a public demo. One member works for the center offering a free room. The club’s published rule says a member with a direct connection may answer factual questions before the other members decide. The room has the best recording facilities but unreliable step-free access.',
      'What should the decision record include?', ['Only the no-cost offer', 'The declared link, who decided, and the access issue', 'A statement that free rooms need no review'], 1,
      'The decision must record the conflict process and the real trade-off over access.', 'Recommend a process and name the condition the venue must resolve before the club confirms it.',
      'reliable step-free access', ['step-free access', 'step free access', 'confirmed ramp'], 'Ask the venue for evidence that the access problem can be solved.'],
    ['A shared logo design', 'Five volunteers are choosing a logo. One has submitted a design under a collective name and wants to stay in the discussion. The procedure permits makers to answer the same written questions as other applicants. It leaves the score to volunteers who did not submit.',
      'Which decision applies the same procedure to everyone?', ['Let the maker explain the design through the shared questions and leave the scoring', 'Let a collective entry bypass the rule', 'Remove all questions about the entry'], 0,
      'Using the same questions gives equal opportunity. Independent scoring addresses the link.', 'Send a process note that explains the two stages and who can take part in each.',
      'the same written questions', ['same questions', 'shared questions', 'standard questions'], 'Calmly explain the procedure to the maker if they ask why they cannot score.'],
  ], {
    turns: ['I helped one supplier, but I know the equipment better than anyone here.', 'Can I at least answer questions about the trade names on the quote?', 'Who will score the quote, and how do we explain the decision afterward?'],
    clarify: ['The connection is ongoing advice, even without a formal job.', 'Explain catalogue terms as long as someone unconnected does the scoring.', 'The minutes can record the declared connection and who scored each quote.'],
  }, {
    script: ['One judge mentored the designer whose entry is next.', 'Ask her to explain the technical brief if needed. Someone independent must score that entry.', 'Shall I just write down the final score?', 'Record the connection and the name of the replacement scorer as well.'],
    question: 'What must be written besides the score?', choices: ['The designer’s later plans', 'The connection and replacement scorer', 'A claim that the judge had no link'], correct: 1,
    explanation: 'The decision record should explain the declared link and the independent substitution.',
  }),
];

const advanced: Week[] = [
  unit('Align competing definitions of success', 'Explain which measure helps a decision and which claim remains unresolved.', 'c1-one-flight-two-good-landings', [
    ['The successful night shuttle', 'Operations calls the orbital shuttle pilot a success because ninety-five percent of vehicles left the depot within two minutes of the plan. Passenger support reports that people routinely missed the last train. The timetable counted departure from the depot, while the survey tracked people’s arrival at the station. Neither record includes all intermediate traffic delays.',
      'How can the two accounts both be accurate?', ['They measure different parts of the trip', 'Frequent missed connections make the departure data false', 'The timetable already counts passenger arrivals'], 0,
      'A departure can be punctual while a connection fails. The records measure different outcomes.', 'Write a recommendation for the program director. Name both measures and propose a third observation that connects them.',
      'passenger connections', ['connections', 'connecting train', 'last train', 'missed train'], 'Defend one reason to retain the operations measure when the team adds passenger evidence.'],
    ['Attendance on a library trial', 'The outreach lead counts a session as attended if a family signs in at least once. Tutors count it only if the child joins the activities for fifteen minutes or more. Weekly data shows rising attendance on the outreach dashboard and stable participation in tutor notes. The program uses both measures to plan staffing.',
      'What should the revised staffing report distinguish?', ['Sign-ins from sustained participation', 'Staffing from the day of the week alone', 'Paid activities from unpaid activities'], 0,
      'The definitions capture initial reach and sustained engagement. Both are useful when named accurately.', 'Draft an advisory note with labels for the two measures and one risk of relying on just the sign-in count.',
      'sustained participation', ['fifteen minutes', 'sustained participation', '15 minutes', 'time in activities'], 'Suggest which measure best informs tutor assignments and justify the choice.'],
    ['Reaching the appointment desk', 'The clinic’s appointment tool logs the time until a request is acknowledged. A patient group logs how long it takes to receive an appointment that meets the person’s needs. A redesign improved the first metric but left the group’s median time unchanged. The team intends to describe the whole process as faster.',
      'Which account should a public update give?', ['Patients always receive suitable appointments earlier', 'Acknowledgment improved; time to a suitable appointment stayed similar', 'Nothing in the process got faster'], 1,
      'The change shortened acknowledgment time but did not measurably reduce the longer end-to-end measure.', 'Write two publishable sentences about what improved and one practical test for the next release.',
      'time to a suitable appointment', ['suitable appointment', 'appointment that meets', 'time to get an appointment'], 'Respond to a colleague who argues that response time and resolution time should be combined into one number.'],
    ['Remote exhibition visits', 'The digital team records visits when an exhibition page opens. An accessibility group considers a visit successful when a user can find and understand the description of at least one object. The updated page drew many more opens from a prominent homepage link but the small accessibility trial showed comparable success to the previous page.',
      'Which change is actually supported?', ['Visits and accessibility both improved equally', 'Accessibility declined because page opens increased', 'More page opens were observed; better accessibility was not established'], 2,
      'Exposure increased, while the available accessibility trial supports no clear change in the targeted outcome.', 'Write a summary that preserves the positive result while proposing a stronger test of access and comprehension.',
      'comprehension of descriptions', ['understand the description', 'comprehension', 'object descriptions'], 'Explain why a larger count of opens cannot substitute for the access evidence.'],
  ], {
    turns: ['We hit the punctuality target. Why is Passenger Support pushing back on calling this a success?', 'Would you keep the depot data or move entirely to the connection figures?', 'The director wants a decision in one paragraph. Which uncertainty belongs in it?'],
    clarify: ['The depot metric ends when the vehicle leaves. It cannot observe a passenger’s transfer.', 'Keep both if each is named for the part of the trip it measures.', 'Neither measure locates the intermediate delay. Pair trip timestamps before changing the timetable.'],
  }, {
    script: ['The bridge report says the reopening improved walking times.', 'For the direct route, yes. Its stopwatch starts at the lift exit.', 'So the lift queue is outside the measurement?', 'Exactly. Report the crossing time and measure the accessible journey from the street as well.'],
    question: 'Which part was excluded from the original measurement?', choices: ['The lift queue', 'Time on the bridge deck', 'The route beyond the crossing'], correct: 0,
    explanation: 'Starting at the lift exit excludes time spent waiting to use the lift.',
  }),
  unit('Write a correction that stays accurate', 'Give the corrected claim, its scope and the action readers should take.', 'c1-what-the-correction-has-to-reach', [
    ['The stipend figure', 'A student newsletter said all mentors would receive a flat seventy-pound travel stipend. The corrected policy reimburses verified travel costs up to seventy pounds. The training and eligibility dates have not changed. Screen captures of the original announcement are already circulating.',
      'What needs to travel with a shortened correction?', ['The amount and the fact that it is a reimbursement cap', 'Only the unchanged eligibility dates', 'A claim that mentors will receive nothing'], 0,
      'A bare figure of seventy pounds invites the original misunderstanding. The cap and reimbursement condition belong together.', 'Write a standalone correction suitable for forwarding. State what mentors should submit and what part of the announcement still holds.',
      'the reimbursement cap', ['up to', 'maximum', 'capped'], 'Explain which part of the first announcement someone should replace in their records.'],
    ['How long the west gate closes', 'A construction bulletin mistakenly said the west gate would be closed all day. The approved closure is from 10:00 to 11:30 on Tuesday. Delivery drivers also need to know that the east entrance has a height limit. Most people will see the correction as an isolated message.',
      'Which wording best preserves scope?', ['The west gate is closed Tuesday', 'The west gate closes Tuesday from 10:00 to 11:30', 'The east entrance will close after 11:30'], 1,
      'The date and time window need to appear together. The east gate’s height limit is a separate constraint.', 'Write the correction for drivers. Include the full time window and say how a tall vehicle should avoid the height restriction.',
      'the end time of 11:30', ['11:30', 'half past eleven'], 'Tell a colleague why “opens later” does not fix the forwarded error.'],
    ['Who can enter the reading room', 'A museum invitation wrongly said its reading room was closed to everyone during digitization. Booked researchers with reservations confirmed by Friday can still enter. The public reference desk remains available by email. Night access was never part of the program.',
      'Which notice would avoid unnecessary cancellations?', ['Anyone can walk in after Friday', 'Nothing has changed for visitors', 'Booked researchers who meet the Friday confirmation rule can still enter'], 2,
      'The exception depends on confirmed bookings. The alternative for the public is email.', 'Draft text that members can forward. Give the exact exception and the next step for visitors without a qualifying booking.',
      'confirmation by Friday', ['confirmed by friday', 'confirmation by friday', 'friday confirmation'], 'Respond to a visitor who thinks a tentative reservation gives access.'],
    ['Correcting a survey caption', 'A council poster said sixty percent of residents supported a new night route. The full survey reports that sixty percent of the respondents who had used the route in a pilot supported extending it. The poster omitted the subgroup. The decision on service remains open.',
      'Which correction retains the result faithfully?', ['Sixty percent of all households support the route', 'Sixty percent of surveyed pilot users support extending it', 'The route has been approved by sixty percent'], 1,
      'The percentage describes a subgroup of respondents and relates to extension, not an approved decision.', 'Write a caption and one supporting line. Keep the subgroup and the survey action explicit, and explain what readers may still contribute.',
      'surveyed pilot users', ['surveyed pilot users', 'respondents who used', 'respondents who had used', 'pilot users who responded'], 'Explain why just adding the word “surveyed” would not be precise enough.'],
  ], {
    turns: ['People are sharing an old screenshot saying everyone gets seventy pounds. What needs correcting?', 'Can we just post “the amount may vary” under the old announcement?', 'I can send only two sentences in the next group message. What do you keep?'],
    clarify: ['The policy repays documented travel expenses up to the cap.', 'A correction may be seen without the earlier post. The amount and condition must be stated together.', 'Include what mentors should submit. The training and eligibility dates still apply.'],
  }, {
    script: ['Our poster promised free entry on Saturdays. The offer is just for the first Saturday of each month.', 'The poster is already in several group chats. Shall we link to a corrected page?', 'Add the actual rule in the message as well. Some people won’t open a link.', 'I’ll include the reopening time, which stays at nine.'],
    question: 'What must the correction include for people who only see the message?', choices: ['The link alone', 'The names of those who forwarded it', 'The first-Saturday-only rule'], correct: 2,
    explanation: 'The corrected scope needs to survive forwarding even when the recipient never opens the link.',
  }),
];

const proficient: Week[] = [
  unit('Synthesize interpretations without flattening them', 'Preserve the scope and provenance of conflicting claims in a joint briefing.', 'c2-the-study-that-didnt-repeat', [
    ['Reopening a field archive', 'An earlier catalogue describes coastal entries from a single archive as representative of regional trade. A new editor reports that the entries rarely mention inland markets and proposes narrowing the description. A local historian agrees on the omission but argues that silence in this archive tells us little about whether trade occurred elsewhere. The director wants one sentence for a new public index.',
      'Which sentence respects both arguments?', ['Inland trade did not occur', 'The archive documents coastal transactions and cannot establish the extent of inland trade', 'All regional trade appears in the archive'], 1,
      'The editor questions representativeness; the historian distinguishes absence from absence of evidence.', 'Draft a public index sentence and a short editorial note. Attribute both concerns without presenting the historians as having proved the same thing.',
      'the archive’s coastal scope', ['coastal transactions', 'coastal records', 'coastal entries'], 'Explain how you would respond if the director insists that the narrower description removes the archive’s regional value.'],
    ['Language in a festival oral history', 'Two interviewees remember a local festival under different names. One says the newer name marks a break with earlier practice. The other recalls the names alternating before the formal change and says the rituals continued. The recording dates are reliable, but nothing in the collection confirms how widely each remembered usage was shared.',
      'How should the contextual note frame the accounts?', ['As conflicting recollections on the meaning and timing of the name change', 'As identical evidence of a sharp break', 'As proof that the names are interchangeable today'], 0,
      'The accounts differ in their interpretation of continuity and chronology. Neither demonstrates prevalence.', 'Write a two-part note for a listening exhibit. Attribute the two views and identify the uncertainty a visitor should keep in mind.',
      'uncertainty about how common each use was', ['how widespread', 'how widely', 'prevalence', 'common each'], 'Explain why the exhibit should distinguish what interviewees recalled from what the collection establishes.'],
    ['An editor’s discarded footnote', 'An exhibition text says an unsigned notebook belongs to a named designer. The attribution comes from handwriting on the cover. A conservator points out that the cover was attached years after the pages were written. The curator argues that the sketches match designs known to be the designer’s, while an assistant notes several workshops copied those designs.',
      'Which revision reflects the available evidence?', ['The pages have been conclusively linked to the cover author', 'The shared sketches exclude other workshops', 'The notebook is tentatively attributed, with both the later cover and copied styles limiting certainty'], 2,
      'Both sources support inquiry but each has alternative explanations. Neither can settle the attribution alone.', 'Write a label with a careful attribution and an internal note proposing evidence that could reduce the uncertainty.',
      'the later cover', ['later cover', 'cover was added', 'cover was attached', 'replacement cover'], 'Tell a curator how to communicate uncertainty without making the object seem unimportant.'],
    ['A pause on corridor funding', 'A report attributes fewer evening visitors to the cancellation of corridor lighting funding. Its comparison spans a week with maintenance scaffolding that made the entrance harder to find. A volunteer diary shows that several regular visitors continued coming through a side door. The publication draft treats these accounts as directly contradictory.',
      'Which distinction best resolves the apparent conflict?', ['A change in the aggregate count can coexist with continued visits by regulars', 'The diary disproves the aggregate count', 'The cancellation is the only plausible cause'], 0,
      'The report and diary measure different units and neither rules out the effect of scaffolding.', 'Draft a note distinguishing the measures, raising a plausible alternative explanation, and stating what evidence would confirm an access effect.',
      'the scaffolding', ['scaffolding', 'scaffold'], 'Test a colleague’s proposal to merge the two accounts under one conclusion.'],
  ], {
    turns: ['If we narrow the headline to coastal trade, are we saying the archive is no longer important to the region?', 'Why can’t we mention inland trade as absent?', 'Give me one formulation that a catalogue reader cannot easily misread.'],
    clarify: ['The editor is narrowing the scope of the evidence, not the value of the collection.', 'The historian says the records do not establish whether inland trade occurred either way.', 'Describe the documented coastal transactions and state the specific limit on inference.'],
  }, {
    script: ['The survey catalogue says the routes fell out of use after the bridge opened.', 'The official maps dropped them. The walkers’ diaries include routes not printed on any map.', 'So we can describe the change in what maps show, while leaving actual use open?', 'Yes. And note both source types so future visitors can test that interpretation.'],
    question: 'Which distinction is the editor protecting?', choices: ['Changes in maps versus changes in route use', 'Maps versus the date the diaries were printed', 'Counts of bridges versus numbers of readers'], correct: 0,
    explanation: 'The route’s disappearance from official maps is evidence about publication, not definitive evidence of actual travel.',
  }),
  unit('Negotiate a temporary policy with safeguards', 'Define a conditional decision, explain exceptions and identify a clear review trigger.', 'c2-what-the-smoke-is-allowed-to-mean', [
    ['An interim notice for a closed wing', 'A gallery wants to label a closed wing “temporarily inaccessible” after the evacuation system failed inspection. Its alternative corridor can be opened with supervision for planned archive appointments, but is not staffed for general access. The facilities team thinks it can fix the system by March; the notice must still be accurate if that slips.',
      'Which commitment can the institution responsibly make now?', ['A public reopening by March', 'General access through the alternative corridor', 'A supervised appointment exception and an update after a passed inspection'], 2,
      'The appointment exception already exists. A passed inspection, rather than an estimated date, can trigger the next decision.', 'Write policy wording with the closure rule, the appointment exception, and the condition for changing the notice.',
      'a passed inspection', ['passed inspection', 'passes inspection', 'successful inspection', 'inspection approval'], 'Negotiate wording with someone who wants to promise a firm date to reassure visitors.'],
    ['An alias for an index entry', 'A speaker approves listing a former spelling of their name as a search alias for six months while a teaching guide is updated. They reject showing it on public display cards. The index team can remove an alias from the source catalogue, although partner sites may refresh their copies less often.',
      'What safeguard belongs in the agreement?', ['Use the alias publicly because it is searchable', 'Set an expiry and tell partners when to refresh their indexes', 'Wait indefinitely for every guide to be replaced'], 1,
      'The lifetime of the alias and the limits of distributed copies must both be addressed.', 'Write a short agreement for the speaker and the index team. State the display boundary, the expiry, and a plan for partner copies.',
      'a six-month expiry', ['six months', 'six-month', '6 months'], 'Explain the difference between removing a search alias and guaranteeing that all external cached copies vanish.'],
    ['Issuing provisional access tokens', 'A shared space issues a short-term entry token to volunteers while its permanent badge supplier is delayed. Some volunteers need access on weekends; the old supplier is still able to disable individual cards. The draft policy says tokens expire when badges arrive but does not say how the team will notice delayed delivery or track unused tokens.',
      'What would make the temporary rule operationally enforceable?', ['A dated review, a token register and a documented replacement or withdrawal event', 'An open-ended promise of permanent access', 'A blanket assumption that arrival cancels all tokens automatically'], 0,
      'A review date and a named withdrawal event prevent unused or delayed credentials from drifting beyond the exception.', 'Write an interim rule with responsibility for the register, one necessary exception for weekend coverage and an expiry or renewal decision.',
      'a review date', ['review date', 'dated review', 'review on', 'review by'], 'Respond to a coordinator who wants to avoid defining renewal because the supplier may deliver soon.'],
    ['Provisionally counting a walkway as open', 'A community center lists a walkway as open while construction finishes. Visitors can traverse it with a staff escort, but the surface is uneven, and staff are available only during booked times. The mapping partner treats “open” as unassisted public access. The center wants to keep the walkway visible on the map.',
      'Which mapping rule best protects the intended distinction?', ['Mark it open at all times', 'Use an escorted-access label and review it after an unassisted-access test', 'Remove all access information until work ends'], 1,
      'An explicit conditional status keeps the route visible without misrepresenting autonomy or availability.', 'Write a rule for the map owner with the temporary label, booking requirement and concrete threshold for switching status.',
      'unassisted access', ['unassisted', 'without an escort', 'independent access'], 'Answer an editor who says the map only allows “open” or “closed,” and propose usable wording alongside that field.'],
  ], {
    turns: ['Can we simply say the wing is closed until March?', 'Researchers are asking whether already confirmed appointments will be cancelled.', 'What specific evidence should let us change the public notice?'],
    clarify: ['March is an estimate. The closure depends on the evacuation system.', 'Supervised archive access can continue by appointment if the alternative corridor is staffed.', 'Facilities need a passed inspection before reopening general access.'],
  }, {
    script: ['The caption archive still accepts correction notes while the public upload form is closed.', 'Is it safe to say submissions are open?', 'Only if we qualify that archived captions go through the help desk. No new uploads can be accepted.', 'Then the notice should change once the public form passes the end-to-end upload test.'],
    question: 'What condition marks the end of the temporary notice?', choices: ['The help desk closes', 'A publisher asks for new captions', 'The public form passes a complete upload test'], correct: 2,
    explanation: 'The final speaker ties the change to evidence from the actual public upload workflow.',
  }),
];

export const guidedCheckpoints: Record<IntensiveLevel, { version: string; weeks: readonly Week[] }> = {
  A1: { version: 'a1-2026-12-v1', weeks: beginner },
  A2: { version: 'a2-2026-12-v1', weeks: elementary },
  B1: { version: courseVersion, weeks: course },
  B2: { version: 'b2-2026-12-v1', weeks: upperIntermediate },
  C1: { version: 'c1-2026-12-v1', weeks: advanced },
  C2: { version: 'c2-2026-12-v1', weeks: proficient },
};
