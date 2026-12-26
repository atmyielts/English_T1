import type { ReviewSessionResponse } from '../../lib/platformClient';

type UnitRow = ReviewSessionResponse['units'][number];

/** Why each answer in a question group is right, with the words that prove it. */
export function ReviewNotes({ notes, listening }: { notes: UnitRow['review_notes']; listening: boolean }) {
  const rows = Object.entries(notes ?? {})
    .filter(([, note]) => Boolean(note?.why))
    .sort(([a], [b]) => Number(a) - Number(b));
  if (rows.length === 0) return null;
  return (
    <details className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3" open={rows.length === 1}>
      <summary className="cursor-pointer font-semibold text-gray-900">
        {rows.length === 1 ? 'Why this is the answer' : 'Why these are the answers'}
      </summary>
      <ul className="mt-3 space-y-3">
        {rows.map(([number, note]) => (
          <li key={number}>
            <p>
              {rows.length > 1 ? <span className="font-semibold text-gray-900">{number}. </span> : null}
              {note.why}
            </p>
            {note.where ? (
              <p className="mt-1 text-gray-600">
                {listening ? 'You hear: ' : 'In the text: '}
                <span className="italic">“{note.where}”</span>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Script of a recording. Closed by default, so a learner can listen again before reading. */
export function ReviewTranscript({ lines }: { lines: UnitRow['transcript'] }) {
  if (!lines?.length) return null;
  return (
    <details className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
      <summary className="cursor-pointer font-semibold text-gray-900">Read the script</summary>
      <div className="mt-3 space-y-2 max-h-[60vh] overflow-y-auto">
        {lines.map((line, index) => (
          <p key={index}>
            {line.speaker ? <span className="font-semibold text-gray-900">{line.speaker}: </span> : null}
            {line.text}
          </p>
        ))}
      </div>
    </details>
  );
}
