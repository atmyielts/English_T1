// Plain line icons for the menu. Each is a few strokes on a 20 by 20 grid.
import React from 'react';
const PATHS = {
  home: 'M3 9.5 10 3.5l7 6V16a1 1 0 0 1-1 1h-3.5v-4.5h-5V17H4a1 1 0 0 1-1-1z',
  people: 'M7.5 9a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5zM2.5 16.5c.3-3 2.300-4.500 5-4.500s4.700 1.500 5 4.500M13 4a2.500 2.500 0 0 1 0 4.800M14.700 12.200c1.700.6 2.700 2 2.800 4.300',
  vacancies: 'M4 6.500h12a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM7.500 6.500V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.500M3 10.500h14',
  interviews: 'M4 5h12a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 8.700h14M6.700 3v3M13.300 3v3',
  messages: 'M4 4.500h12a1 1 0 0 1 1 1v7.500a1 1 0 0 1-1 1H9.500L6 17v-3H4a1 1 0 0 1-1-1V5.500a1 1 0 0 1 1-1z',
  days: 'M3.500 10.500 8 15l8.500-10',
  library: 'M4 3.500h3.500v13H4zM7.500 3.500H11v13H7.500zM11.600 4.300l3.300-.9 3 12.600-3.300.9z',
  // An open book.
  book: 'M10 5.200C8.300 4 6 3.600 3 3.700v11.500c3-.1 5.300.3 7 1.500 1.700-1.200 4-1.600 7-1.500V3.700c-3-.1-5.300.3-7 1.500zM10 5.200v11.500',
  learning: 'M2.5 7.500 10 4l7.500 3.500L10 11zM5.500 9v4.200c1.200 1.200 2.800 1.800 4.500 1.800s3.300-.6 4.500-1.800V9M17.500 7.500v4.800',
  numbers: 'M4 16.500V11M8 16.500V4M12 16.500V8M16 16.500v-3.500',
  settings: 'M3 6h7M14 6h3M3 14h3M10 14h7M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 16a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  // People in three columns of different height: who can do what.
  team: 'M3.500 16.500v-5h3.500v5M8.300 16.500V8h3.500v8.500M13 16.500v-6.500h3.500v6.500M2.500 16.500h15M5.200 8.800h.01M10 5.200h.01M14.800 7.300h.01',
  skills: 'M10 3l2.100 4.300 4.700.7-3.400 3.300.8 4.700L10 13.800 5.800 16l.8-4.700L3.200 8l4.700-.7z',
  steps: 'M3.5 5.500l1.300 1.300L7.300 4.300M3.500 13.500l1.300 1.300 2.500-2.500M10.500 5.500H17M10.500 13.800H17',
  offer: 'M5 3h7l3.500 3.500V17H5zM12 3v3.500h3.500M7.800 11.500l1.700 1.700 3-3.200',
  person: 'M10 10a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 10 10zM4 17c.4-3.200 2.800-4.800 6-4.800s5.600 1.600 6 4.800',
  more: 'M4 10h.01M10 10h.01M16 10h.01',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="w-icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 2.6 : 1.6} strokeLinecap="round" strokeLinejoin="round"/></svg>;
