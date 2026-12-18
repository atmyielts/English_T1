/** The launch switch (pricing.launch): `launched` is the function's own reading of it. */
const LAUNCH = 'pricing.launch';

interface Switches { features: Record<string, boolean>; readOnly: string[]; launched: boolean | null }

/** The switches this console saves, and the ones the function marks read-only (shown, never sent). */
export function splitSwitches({ features, readOnly, launched }: Switches): { editable: Record<string, boolean>; fixed: Record<string, boolean> } {
  return {
    editable: Object.fromEntries(Object.entries(features).filter(([key]) => !readOnly.includes(key))),
    fixed: Object.fromEntries(readOnly.map((key) => [key, key === LAUNCH && launched !== null ? launched : features[key] === true])),
  };
}
