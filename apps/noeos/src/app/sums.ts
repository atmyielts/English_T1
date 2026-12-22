// A sum in the middle of writing: "12 × 7 =" gets its answer the moment the sign is typed, "5 km in miles" when it is asked for.
import { tape } from '../tools/work-units';
/** The answer to what is written, when it is a sum or a change of units and nothing else. */
export function sumOf(text: string): string | undefined {
  const s = text.trim().replace(/=$/, '').trim(); if (s.length > 120 || !/\d/.test(s) || !(/\d\s*[a-z°%²³)]*\s*[+*/×·÷^:−–-]\s*[(\d√.]/i.test(s) || /√|sqrt|\b(in|to)\b/.test(s))) return undefined;
  if (/^\d{1,4}\s*[-–/.:]\s*\d{1,4}(\s*[-–/.:]\s*\d{1,4})?$/.test(s) && !/=\s*$/.test(text)) return undefined;   // a date, a score, pages 12–15
  const [l] = tape([s.replace(/×|·/g, '*').replace(/÷|(?<=\d)\s*:\s*(?=\d)/g, '/')]); return l.kind === 'good' && !l.name && Number.isFinite(l.q.n) ? l.text : undefined;
}
/** Finishes the last sum of a line that has just been given its "=". */
export function finish(text: string): string | undefined { const m = /(?:^|[\s(,;])((?:[\d(√.][\d\s.,()+*/×·÷^:−–√²³-]*))=$/.exec(text); if (!m) return undefined; const x = sumOf(`${m[1].trim().replace(/,(?=\d)/g, '.')}=`); return x && `${text} ${x}`; }
