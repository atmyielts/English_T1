// Kleon (kleon.schood.online) is sold here like every other service. Its parts of this site wear a
// small touch of its own colour, exactly #cf9fff with dark text on it, so people recognise it.
import React from 'react';

type WithMetadata = { metadata?: unknown } | null | undefined;

export const KLEON_URL = 'https://kleon.schood.online/w';

export const isKleon = (item: WithMetadata): boolean =>
  !!item?.metadata && typeof item.metadata === 'object' && (item.metadata as Record<string, unknown>).service === 'kleon';

/** A violet edge along the top of a card. The card needs `relative overflow-hidden`. */
export const KleonEdge: React.FC = () => <span aria-hidden="true" data-testid="kleon-edge" className="absolute inset-x-0 top-0 h-1.5 bg-[#cf9fff]" />;

/** The full stop of Kleon's logo, after its name. */
export const KleonDot: React.FC = () => <span aria-hidden="true" className="ml-[.1em] inline-block h-[.3em] w-[.3em] rounded-full bg-[#cf9fff]" />;
