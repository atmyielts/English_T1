import type { ReactNode } from 'react';
import type { Kind } from '../learn';
/** What a tool saw a person do. It joins the same record as everything else, when the tool is tied to an idea. */
export type Proof = (p: { right: boolean; kind: Kind; said?: string; /** Id and words of the mistake, when it is known. */ cause?: { id: string; says: string }; helped?: boolean }) => void;
export type ToolData = Record<string, any>;
export type ToolView = (p: { data: ToolData; set: (d: ToolData) => void; proof: Proof }) => ReactNode;
export type Tool = {
  id: string; name: string; what: string;
  /** Where it sits on the shelf of tools. */
  shelf: 'any' | 'maths' | 'science' | 'language' | 'programming' | 'history' | 'music' | 'own';
  /** What it can show about a person, or nothing when it only keeps things. */
  shows?: Kind;
  make: () => ToolData; View: ToolView;
};
