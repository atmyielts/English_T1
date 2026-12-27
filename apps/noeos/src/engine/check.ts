import { t } from '../say.ts';
import { formula } from '../sums.ts';
import type { Problem, Slip } from './types.ts';

const plain = (s: string) => s.replace(/→|⟶|⇒|=>/g, '->').replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[‘’ʻʼ`´]/g, "'").replace(/\u00a0/g, ' ').trim();
/** Reads "3/4", "1 1/2", "-0,5", "√2", "2π" and "25%" as numbers. */
export function toNumber(raw: string): number | null {
  let s = plain(raw).toLowerCase().replace(/^[a-z][₀-₉\d]?\s*=\s*/, '').replace(/\s*°$/, '').replace(/^≈\s*/, '').replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s(?=\d{3}(\D|$))/g, '$1');
  const mixed = /^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s); if (mixed) return (mixed[1] ? -1 : 1) * (Number(mixed[2]) + Number(mixed[3]) / Number(mixed[4]));
  const pct = /^(-?[\d.]+)\s*%$/.exec(s); if (pct) return Number(pct[1]) / 100;
  if (/^-?\d+(\.\d+)?e[-+]?\d+$/.test(s)) return Number(s);
  const f = formula(s); if (!f || f.letters.length || s.replace(/exp/g, '').includes('x')) return null;
  const n = f.run({}); return Number.isFinite(n) ? n : null;
}
export const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
// Units, so that "12 m/s", "12 м/с" and "43.2 km/h" are one answer, and "12 km/h" is not. Each is a size and its base units.
const UNIT: Record<string, [number, Record<string, number>]> = {};
const unit = (size: number, base: string, names: string) => { const b = Object.fromEntries(base.split(' ').filter(Boolean).map((x) => { const [, l, n] = /^([A-Za-z]+)(-?\d*)$/.exec(x)!; return [l, Number(n || 1)]; })); for (const n of names.split(' ')) UNIT[n] = [size, b]; };
unit(1, 'm', 'm м metre metres meter meters'); unit(1000, 'm', 'km км'); unit(.01, 'm', 'cm см'); unit(.001, 'm', 'mm мм'); unit(.1, 'm', 'dm дм'); unit(1e-6, 'm', 'µm μm мкм'); unit(1e-9, 'm', 'nm нм');
unit(1, 'kg', 'kg кг'); unit(.001, 'kg', 'g г gram grams'); unit(1e-6, 'kg', 'mg мг'); unit(1000, 'kg', 't т'); unit(1, 's', 's с sec second seconds'); unit(60, 's', 'min мин minute minutes'); unit(3600, 's', 'h ч hr hour hours'); unit(.001, 's', 'ms мс');
unit(1, 'kg m s-2', 'N Н newton newtons'); unit(1000, 'kg m s-2', 'kN кН'); unit(1, 'kg m2 s-2', 'J Дж joule joules'); unit(1000, 'kg m2 s-2', 'kJ кДж'); unit(1e6, 'kg m2 s-2', 'MJ МДж'); unit(1, 'kg m2 s-3', 'W Вт watt watts'); unit(1000, 'kg m2 s-3', 'kW кВт'); unit(3.6e6, 'kg m2 s-2', 'kWh кВтч');
unit(1, 'kg m-1 s-2', 'Pa Па'); unit(1000, 'kg m-1 s-2', 'kPa кПа'); unit(1e6, 'kg m-1 s-2', 'MPa МПа'); unit(1, 'A', 'A А amp amps'); unit(.001, 'A', 'mA мА'); unit(1, 'kg m2 s-3 A-1', 'V В volt volts'); unit(1, 'kg m2 s-3 A-2', 'Ω Ом ohm ohms'); unit(1000, 'kg m2 s-3 A-2', 'kΩ кОм'); unit(1, 's-1', 'Hz Гц'); unit(1000, 's-1', 'kHz кГц'); unit(1e6, 's-1', 'MHz МГц'); unit(1, 'A s', 'C Кл');
// The names people write out, in Russian and in Uzbek.
unit(1, 'm', 'метр метра метров metr'); unit(1000, 'm', 'километр километра километров kilometr'); unit(.01, 'm', 'sm сантиметр сантиметра сантиметров santimetr'); unit(1, 's', 'сек секунда секунды секунд sek soniya sekund'); unit(60, 's', 'минута минуты минут daq daqiqa minut'); unit(3600, 's', 'час часа часов soat'); unit(.001, 'kg', 'грамм грамма граммов gramm gr гр'); unit(1, 'kg', 'килограмм килограмма килограммов kilogramm');
unit(1, 'kg m s-2', 'ньютон ньютона ньютонов nyuton'); unit(1, 'kg m2 s-2', 'джоуль джоуля джоулей joul'); unit(1000, 'kg m2 s-2', 'килоджоуль килоджоуля килоджоулей kilojoul'); unit(1, 'kg m2 s-3', 'ватт ватта Vt vatt'); unit(1000, 'kg m2 s-3', 'kVt киловатт'); unit(3.6e6, 'kg m2 s-2', 'кВтч kVtsoat'); unit(1, 'kg m-1 s-2', 'паскаль паскаля паскалей paskal'); unit(1, 'A', 'ампер ампера amper'); unit(1, 'kg m2 s-3 A-1', 'вольт вольта'); unit(1, 'kg m2 s-3 A-2', 'Om ом ома'); unit(1000, 'kg m2 s-3 A-2', 'kOm'); unit(1, 's-1', 'Gts герц герца'); unit(1000, 's-1', 'kGts'); unit(1, 'A s', 'Kl'); unit(.001, 'm3', 'литр литра литров litr'); unit(1e-6, 'm3', 'миллилитр миллилитра миллилитров millilitr'); unit(1, 'mol', 'моля молей'); unit(1, 'kg m s-2', 'н'); unit(1, 'kg m2 s-2', 'дж'); unit(1, 'kg m2 s-3', 'вт'); unit(1, 'kg m-1 s-2', 'па');
unit(1, 'mol', 'mol моль mole moles'); unit(.001, 'mol', 'mmol ммоль'); unit(.001, 'm3', 'L l л litre litres liter liters'); unit(1e-6, 'm3', 'mL ml мл'); unit(1000, 'mol m-3', 'M М'); unit(1, 'deg', '°C °С градус градуса градусов gradus'); unit(1, 'K', 'K К');
export type Amount = { n: number; size: number; base: string; unit: string };
/** Reads a number with a unit after it. Nothing comes back when the letters are not a unit. */
export function amount(raw: string): Amount | null {
  const m = /^\s*(?:[a-zA-Z]{1,2}\s*=\s*)?([-+]?\d[\d\s.,]*(?:\/\s*\d+)?(?:\s*[*x]\s*10\s*\^?\s*\(?-?\d+\)?)?)\s*([^\d\s+*^=-].*)$/.exec(plain(raw).replace(/10([⁻⁺]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, a, d) => `10^${a === '⁻' ? '-' : ''}${[...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}`));
  if (!m) return null; const n = toNumber(m[1].trim().replace(/\s*x\s*/, '*').replace(/[.,]$/, '')); if (n === null) return null;
  const text = m[2].trim().replace(/[.;]$/, ''), parts = text.replace(/([⁻⁺]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, a, d) => `^${a === '⁻' ? '-' : ''}${[...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}`).match(/[A-Za-zА-Яа-яёµμΩ°]+|\^?-?\d+|[()/*]/g); if (!parts) return null;
  let size = 1, under = false, inside = false; const base: Record<string, number> = {};
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]; if (p === '/') { under = true; continue; } if (p === '(') { inside = true; continue; } if (p === ')') { inside = under = false; continue; } if (p === '*') continue;
    const u = UNIT[p] ?? UNIT[p.toLowerCase()]; if (!u) return null;
    let k = 1; if (/^\^?-?\d+$/.test(parts[i + 1] ?? '')) k = Number(parts[++i].replace('^', '')); if (under) k = -k; if (!inside) under = false;
    size *= u[0] ** k; for (const b in u[1]) { base[b] = (base[b] ?? 0) + u[1][b] * k; }
  }
  return { n, size, unit: text.replace(/\*/g, '·'), base: Object.keys(base).filter((b) => base[b]).sort().map((b) => b + base[b]).join(' ') };
}
const both = (s: string) => (s.includes('±') ? [s.replace('±', '+'), s.replace('±', '-')] : [s]);
const toSet = (raw: string): number[] | null => { const parts = plain(raw).split(/;|\band\b|\bor\b|(?<=\s)(?:ва|и|или)(?=\s)|\bva\b|\byoki\b|,(?!\d)/i).map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^[a-z][₁₂₃\d]?\s*=\s*/i, '')).flatMap(both); const n = parts.map(toNumber); return n.length && n.every((x) => x !== null) ? (n as number[]).sort((a, b) => a - b).filter((x, i, l) => !i || !near(x, l[i - 1])) : null; };
/** Two expressions are the same when they agree at many points where both exist. */
export function sameExpr(a: string, b: string): boolean {
  const f = formula(a), g = formula(b); if (!f || !g) return false;
  const letters = [...new Set([...f.letters, ...g.letters, 'x'])]; let met = 0;
  for (let i = 0; i < 40; i++) { const v = Object.fromEntries(letters.map((l, k) => [l, ((i * 0.7318 + k * 1.931) % 5.3) * (i % 3 === 0 ? -1 : 1) + .137])), p = f.run(v), q = g.run(v); if (!Number.isFinite(p) && !Number.isFinite(q)) continue; if (!Number.isFinite(p) || !Number.isFinite(q)) return false; if (Math.abs(p - q) > 1e-7 * Math.max(1, Math.abs(p), Math.abs(q))) return false; met++; }
  return met >= 6;
}
export const flat = (s: string) => plain(s).toLowerCase().replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).replace(/([⁻]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, a, d) => `^${a ? '-' : ''}${[...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}`).replace(/ё/g, 'е').replace(/[.,;:!?¿¡"“”«»]+/g, ' ').replace(/\s+/g, ' ').trim();
const tight = (s: string) => flat(s).replace(/\s+/g, '').replace(/\*/g, '');
const agree = (typed: string, right: string, how: Problem['check']): boolean => {
  if (!typed.trim()) return false;
  if (how === 'number') { const a = toNumber(typed), b = toNumber(right); if (a !== null && b !== null) return near(a, b); const p = a === null ? amount(typed) : null, q = b === null ? amount(right) : null; return p && q ? p.base === q.base && near(p.n * p.size / q.size, q.n) : tight(typed) === tight(right); }
  if (how === 'set') { const a = toSet(typed), b = toSet(right); return a && b ? a.length === b.length && a.every((x, i) => near(x, b[i])) : tight(typed) === tight(right); }
  if (how === 'expr') return tight(typed) === tight(right) || sameExpr(typed.replace(/^\s*[a-z][ₙ₀-₉n\d]?['′]?\s*(\([a-z]\))?\s*=/i, ''), right);
  // Korean is often typed without the spaces, by Koreans too: 두시간 for 두 시간. The words are what counts.
  if (how === 'text') return flat(typed) === flat(right) || (/[가-힣]/.test(right) && tight(typed) === tight(right));
  return tight(typed) === tight(right);
};
export type Verdict = { right: boolean; slip?: Slip; /** Right apart from marks above or below letters. */ almost?: boolean };
const bare = (s: string) => flat(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/ß/g, 'ss');
/** `ask` is looked at only to notice an expression that was handed back unchanged. */
export function check(typed: string, q: Pick<Problem, 'answer' | 'accept' | 'check' | 'slips'> & { ask?: string }): Verdict {
  const good = [q.answer, ...(q.accept ?? [])];
  if (q.check === 'expr' && q.ask && /[-+(^/²³]/.test(plain(typed).slice(1)) && !good.some((a) => tight(a) === tight(typed)) && tight(q.ask).includes(tight(typed)) && tight(typed).length > 3 && good.some((a) => agree(typed, a, q.check))) return { right: false, slip: { id: 'unchanged', answer: typed, says: t('That is the same thing the question gave you. Take it one step further.') } };
  if (good.some((a) => agree(typed, a, q.check))) return { right: true };
  let slip = q.slips?.find((s) => agree(typed, s.answer, q.check));
  const has = !slip && q.check === 'number' ? amount(typed) : null;
  if (has) {
    // A known mistake is still that mistake with a unit after it; and a right number with a wrong unit is a mistake of its own.
    const want = good.map(amount).find((a) => a);
    if (want && want.base === has.base) { const n = has.n * has.size / want.size; slip = q.slips?.find((s) => { const m = toNumber(s.answer); return m !== null && near(m, n); }); }
    if (want && !slip && near(want.n, has.n)) slip = { id: 'unit', answer: typed, says: t('The number is right, but it is measured in {unit}.', { unit: want.unit }) };
  }
  return { right: false, slip, almost: q.check === 'text' && !slip && !!typed.trim() && good.some((a) => bare(a) === bare(typed)) };
}
