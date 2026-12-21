// Parts of this site that show a sister service (Kleon, Noeos) wear a small touch of its own colour, so people
// recognise it. The colours are in sisterServices.ts.
import React from 'react';
import type { Sister } from './sisterServices';

type Props = { of: Sister | null };

/** An edge of its colour along the top of a card. The card needs `relative overflow-hidden`. */
export const SisterEdge: React.FC<Props> = ({ of }) =>
  of ? <span aria-hidden="true" data-testid={`${of.key}-edge`} className={`absolute inset-x-0 top-0 h-1.5 ${of.fill}`} /> : null;

/** The full stop of its logo, after its name, for a service that has one. */
export const SisterDot: React.FC<Props> = ({ of }) =>
  of?.dot ? <span aria-hidden="true" className={`ml-[.1em] inline-block h-[.3em] w-[.3em] rounded-full ${of.fill}`} /> : null;
