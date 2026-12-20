// What each pack holds, for the site, which must not download every pack to say so.
// The Kleon server tests fail if a pack changes and this does not.
export const PACKS = [{ id: 'warehouse', lessons: 2, questions: 22, days: 6 }, { id: 'bank', lessons: 2, questions: 19, days: 10 }, { id: 'shop', lessons: 2, questions: 19, days: 6 }] as const;
