import { course, courseVersion, recordingScript } from '../../supabase/functions/_shared/english-course.ts';

console.log(JSON.stringify(course.map((week, index) => ({
  asset: `${courseVersion}/week-${index + 1}`,
  title: week.title,
  lines: recordingScript(week).map((text, turn) => ({ speaker: turn % 2 === 0 ? 'A' : 'B', text })),
})), null, 2));
