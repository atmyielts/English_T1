import { recordingScript } from '../../supabase/functions/_shared/english-course.ts';
import { guidedCheckpoints } from '../../supabase/functions/_shared/english-pathway-checkpoints.ts';
import { pronunciationDrills } from '../../supabase/functions/_shared/english-guided-pronunciation.ts';
import { intensiveLevels } from '../../supabase/functions/_shared/english-intensive.ts';

const assets = intensiveLevels.flatMap((level) => {
  const { version, weeks } = guidedCheckpoints[level];
  return [
    ...weeks.map((week, index) => ({
      asset: `${version}/week-${index + 1}`, level, kind: 'listening', title: week.title,
      lines: recordingScript(week).map((text, turn) => ({ speaker: turn % 2 === 0 ? 'A' : 'B', text })),
    })),
    ...pronunciationDrills(level).map(({ asset, title, focus, lines }) => ({
      asset, level, kind: 'pronunciation', title, cue: focus,
      lines: lines.map((text, turn) => ({ speaker: turn === 1 ? 'B' : 'A', text })),
    })),
  ];
});
console.log(JSON.stringify(assets, null, 2));
