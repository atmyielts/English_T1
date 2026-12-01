import type { IntensiveLevel } from './english-intensive.ts';

type Choice = { label: string; response: string; next: string };
type Node = { line: string; choices: Choice[]; finish?: string };
type Scenario = { title: string; goal: string; nodes: Record<string, Node> };

type Script = {
  title: string; goal: string; opening: string; question: string; explanation: string;
  assumption: string; correction: string; repair: string; change: string;
  confirm: string; fallback: string; resolution: string; missed: string;
};

function branch(s: Script): Scenario {
  const change: Node = { line: s.change, choices: [
    { label: s.confirm, response: s.resolution, next: 'resolved' },
    { label: s.fallback, response: s.missed, next: 'retry' },
  ] };
  return { title: s.title, goal: s.goal, nodes: {
    opening: { line: s.opening, choices: [
      { label: s.question, response: s.explanation, next: 'change' },
      { label: s.assumption, response: s.correction, next: 'repair' },
    ] },
    repair: { line: s.correction, choices: [
      { label: s.repair, response: s.explanation, next: 'change' },
      { label: s.fallback, response: s.missed, next: 'retry' },
    ] },
    change,
    retry: { line: s.missed, choices: [{ label: s.question, response: s.explanation, next: 'change' }] },
    resolved: { line: s.resolution, choices: [], finish: s.confirm },
  } };
}

export const guidedDialogues: Record<IntensiveLevel, Scenario> = {
  A1: branch({ title: 'Find a chair at the community hall', goal: 'Ask where to go and repeat the new place clearly.',
    opening: 'Can you bring two chairs to the small hall?', question: 'Where is the small hall?',
    explanation: 'It is upstairs, next to the kitchen.', assumption: 'OK. I will go to the big hall.',
    correction: 'Sorry, I said the small hall. Where will you look?', repair: 'Sorry, can you show me where the small hall is?',
    change: 'One change. The stairs are closed. Leave the chairs near the lift downstairs.',
    confirm: 'Two chairs by the lift downstairs. Is that right?', fallback: 'I will take them up the stairs.',
    resolution: 'Yes, leave both by the lift. Thank you.', missed: 'The stairs do not work today. Ask me which place you can use.' }),
  A2: branch({ title: 'Pick up a repaired jacket', goal: 'Clarify which ticket you need and agree on a pickup that fits both people.',
    opening: 'Your jacket is ready. Someone else can collect it if they show the right ticket.', question: 'Which ticket does my friend need?',
    explanation: 'The short repair ticket, with the number ending in forty-two.', assumption: 'She can bring my bus ticket.',
    correction: 'A bus ticket will not show the repair number. Which one do you mean?', repair: 'I misunderstood. Which number is on the repair ticket?',
    change: 'We’re closing at four today. Your friend can only come at five. I can leave the jacket at the shoe shop next door.',
    confirm: 'She’ll go to the shoe shop at five with the repair ticket ending in forty-two.', fallback: 'She’ll come to your counter at five.',
    resolution: 'Yes. I’ll let the shoe shop know. Your friend can show the repair ticket there.', missed: 'Our own counter is closed by five. Ask again what proof your friend will need.' }),
  B1: branch({ title: 'Deal with a missed class handout', goal: 'Work out which version is current and agree on a way to reach absent learners.',
    opening: 'Some people missed the handout. Can we send the old file to the whole class?', question: 'Which part of the old file changed?',
    explanation: 'Only the venue and the link to the signup form. The preparation questions still apply.', assumption: 'I will send both files and let people choose.',
    correction: 'Two versions could send people to the old place. What do they actually need?', repair: 'Can we isolate the changes and send one clear update?',
    change: 'The new link still fails on phones. We can accept replies to the class email until tomorrow.',
    confirm: 'I’ll give the new venue and ask people to reply by email until the form works.', fallback: 'I’ll lead with the new link and send it now.',
    resolution: 'Please send that update and keep the original preparation questions attached.', missed: 'People using phones would be stuck. Ask again what else changed.' }),
  B2: branch({ title: 'Agree on a reliable launch date', goal: 'Untangle what is confirmed and agree on evidence for the announcement.',
    opening: 'The supplier says the demonstration can go ahead on Friday. Shall we email everyone?', question: 'What did the supplier actually confirm for Friday?',
    explanation: 'Only when the display arrives. We still need an hour to test it.', assumption: 'Yes, Friday is confirmed. I will publish the invitation.',
    correction: 'Arrival is confirmed. A working display is still uncertain. Can you separate those claims?', repair: 'I treated delivery as readiness. What still needs testing?',
    change: 'The engineer is now unavailable on Friday. There is a loan display that the team can test on Thursday.',
    confirm: 'Use the loan display if Thursday’s test passes, then invite people for Friday.', fallback: 'Publish Friday and test the original display on arrival.',
    resolution: 'Agreed. We’ll record Thursday’s test and prepare the invitation in the meantime.', missed: 'The engineer will not be available for that test. Clarify what Friday’s delivery guarantees.' }),
  C1: branch({ title: 'Negotiate the scope of a correction', goal: 'Keep an exception and its limits clear in a correction that may be forwarded.',
    opening: 'The committee wants to say that access is available after all. Should we retract the closure notice?', question: 'Who has access, during what hours, and what should others do?',
    explanation: 'Registered volunteers can enter between four and six through the north door. Visitor bookings still move to the annex.', assumption: 'I’ll retract the notice in full so nobody is inconvenienced.',
    correction: 'That would tell visitors to use a closed building. How can you preserve the exception?', repair: 'Let me distinguish volunteer access from the visitor arrangement.',
    change: 'The north door alarm is being serviced at five. Volunteers arriving then must use the entrance beside the workshop.',
    confirm: 'State the volunteer exception and the five o’clock entrance change. Keep the visitor move to the annex.', fallback: 'Repeat the original five-word closure notice for everybody.',
    resolution: 'That works as a standalone correction. Add the front desk number for anyone unsure.', missed: 'A single blanket instruction leaves someone without a way in. Ask who each part of the notice is for.' }),
  C2: branch({ title: 'Report a contested workshop outcome', goal: 'Negotiate a defensible public statement and a credible review condition.',
    opening: 'The director wants “the workshop increased confidence across the region” as a headline.', question: 'Which group was actually measured, and when was the comparison taken?',
    explanation: 'We have self-reports from volunteers who stayed to the end. There is no comparison group.', assumption: 'The volunteers improved, so the regional headline is fair.',
    correction: 'The returns support a narrower claim, and an effect is stronger than self-report. How would you revise that?', repair: 'I conflated participant responses with a regional effect. What can we attribute precisely?',
    change: 'Two sites have now supplied follow-up responses, but they used different questions from the first survey.',
    confirm: 'Describe the completers’ self-reports, keep the new site evidence separate, and agree common measures for the next trial.', fallback: 'Combine the two surveys into one percentage so the headline reflects both.',
    resolution: 'Agreed. Publish the limited observation and name the comparison we’ll need before making a broader claim.', missed: 'The questions are not equivalent. Clarify whose responses support the original statement.' }),
};

export function resolveDialogue(level: IntensiveLevel, path: readonly number[]): Node | null {
  const nodes = guidedDialogues[level].nodes;
  let current = nodes.opening;
  for (const action of path) {
    const choice = current?.choices[action];
    if (!choice) return null;
    current = nodes[choice.next];
  }
  return current ?? null;
}
