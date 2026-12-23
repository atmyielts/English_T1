import type { RequestContext, WorkspaceAccess } from '../types.ts';

// What the one coach needs from the learner area: the under-18 consent step and Schood's
// own practice links. seams/one-coach.ts fills it in, so neither area imports the other.
// Until it is filled the coach teaches nobody (consent fails closed).

export interface LearnerSeam {
  /** Throws consent_required (details.state) until the learner, or their parent, has agreed. */
  consent(ctx: RequestContext, access: WorkspaceAccess): Promise<void>;
  links: readonly { id: string; label: string; url: string }[];
}
let seam: LearnerSeam | null = null;
export const registerLearnerSeam = (next: LearnerSeam): void => { seam = next; };
export function learnerSeam(): LearnerSeam {
  if (!seam) throw new Error('The learner seam is not registered.');
  return seam;
}
