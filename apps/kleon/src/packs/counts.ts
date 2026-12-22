// What each pack holds, for the site, which must not download every pack to say so.
// The Kleon server tests fail if a pack changes and this does not.
export const PACKS = [{ id: 'warehouse', lessons: 2, questions: 30, days: 6 }, { id: 'bank', lessons: 2, questions: 27, days: 10 }, { id: 'shop', lessons: 2, questions: 27, days: 6 },
  { id: 'cafe', lessons: 3, questions: 26, days: 6 }, { id: 'hotel', lessons: 3, questions: 26, days: 10 }, { id: 'courier', lessons: 3, questions: 26, days: 6 }, { id: 'calls', lessons: 3, questions: 26, days: 10 }, { id: 'factory', lessons: 3, questions: 26, days: 6 }] as const;
