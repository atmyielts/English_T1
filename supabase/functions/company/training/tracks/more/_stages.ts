// Joins added lessons to a track when some of them are foundation lessons. Foundation
// lessons go before the professional ones, as the track rules ask; every lesson keeps
// its code, so saved progress and links stay valid.
import { extendTrack, type TrackMore } from '../_compact.ts';
import type { Track } from '../../content.ts';

export const extendStages = (track: Track, more: TrackMore): Track => {
  const joined = extendTrack(track, more);
  return { ...joined, lessons: [...joined.lessons.filter((lesson) => lesson.stage === 'foundation'), ...joined.lessons.filter((lesson) => lesson.stage === 'professional')] };
};
