// Formulas and reactions, counted exactly. Balancing is solved with fractions, never by trying numbers.
export type Element = { z: number; name: string; mass: number };
/** Relative atomic masses as IUPAC gives them, shortened. For elements without a stable kind of atom: the longest-lived one. */
const LIST = `H Hydrogen 1.008|He Helium 4.0026|Li Lithium 6.94|Be Beryllium 9.0122|B Boron 10.81|C Carbon 12.011|N Nitrogen 14.007|O Oxygen 15.999|F Fluorine 18.998|Ne Neon 20.180|Na Sodium 22.990|Mg Magnesium 24.305|Al Aluminium 26.982|Si Silicon 28.085|P Phosphorus 30.974|S Sulfur 32.06|Cl Chlorine 35.45|Ar Argon 39.95|K Potassium 39.098|Ca Calcium 40.078|Sc Scandium 44.956|Ti Titanium 47.867|V Vanadium 50.942|Cr Chromium 51.996|Mn Manganese 54.938|Fe Iron 55.845|Co Cobalt 58.933|Ni Nickel 58.693|Cu Copper 63.546|Zn Zinc 65.38|Ga Gallium 69.723|Ge Germanium 72.630|As Arsenic 74.922|Se Selenium 78.971|Br Bromine 79.904|Kr Krypton 83.798|Rb Rubidium 85.468|Sr Strontium 87.62|Y Yttrium 88.906|Zr Zirconium 91.224|Nb Niobium 92.906|Mo Molybdenum 95.95|Tc Technetium 97|Ru Ruthenium 101.07|Rh Rhodium 102.91|Pd Palladium 106.42|Ag Silver 107.87|Cd Cadmium 112.41|In Indium 114.82|Sn Tin 118.71|Sb Antimony 121.76|Te Tellurium 127.60|I Iodine 126.90|Xe Xenon 131.29|Cs Caesium 132.91|Ba Barium 137.33`;
const MORE: [number, string, string, number][] = [[57, 'La', 'Lanthanum', 138.91], [58, 'Ce', 'Cerium', 140.12], [60, 'Nd', 'Neodymium', 144.24], [74, 'W', 'Tungsten', 183.84], [76, 'Os', 'Osmium', 190.23], [77, 'Ir', 'Iridium', 192.22], [78, 'Pt', 'Platinum', 195.08], [79, 'Au', 'Gold', 196.97], [80, 'Hg', 'Mercury', 200.59], [81, 'Tl', 'Thallium', 204.38], [82, 'Pb', 'Lead', 207.2], [83, 'Bi', 'Bismuth', 208.98], [86, 'Rn', 'Radon', 222], [88, 'Ra', 'Radium', 226], [90, 'Th', 'Thorium', 232.04], [92, 'U', 'Uranium', 238.03]];
export const elements: Record<string, Element> = Object.fromEntries([...LIST.split('|').map((x, i): [string, Element] => { const [s, name, mass] = x.split(' '); return [s, { z: i + 1, name, mass: Number(mass) }]; }), ...MORE.map(([z, s, name, mass]): [string, Element] => [s, { z, name, mass }])]);
const LOW = '₀₁₂₃₄₅₆₇₈₉';
export type Atoms = Record<string, number>;
/** "Ca(OH)2" → { Ca: 1, O: 2, H: 2 }. Reads brackets inside brackets, water of crystals ("CuSO4·5H2O") and small digits. */
export function parseFormula(text: string): Atoms | null {
  const src = text.trim().replace(/[₀-₉]/g, (c) => String(LOW.indexOf(c))).replace(/[[{]/g, '(').replace(/[\]}]/g, ')'); if (!src) return null;
  const total: Atoms = {};
  for (const part of src.split(/[·*•.]/)) {
    const m = /^(\d*)(.+)$/.exec(part.trim()); if (!m) return null;
    const tokens = m[2].match(/[A-Z][a-z]?|\d+|[()]/g) ?? []; if (tokens.join('') !== m[2]) return null;
    const stack: Atoms[] = [{}]; const put = (to: Atoms, what: Atoms, n: number) => { for (const e in what) to[e] = (to[e] ?? 0) + what[e] * n; };
    for (let i = 0; i < tokens.length; i++) {
      const s = tokens[i], times = () => (/^\d/.test(tokens[i + 1] ?? '') ? Number(tokens[++i]) : 1);
      if (s === '(') stack.push({}); else if (s === ')') { const inner = stack.pop()!; if (!stack.length) return null; put(stack.at(-1)!, inner, times()); }
      else if (elements[s]) put(stack.at(-1)!, { [s]: 1 }, times()); else return null;
    }
    if (stack.length !== 1) return null; put(total, stack[0], Number(m[1] || 1));
  }
  return Object.keys(total).length && Object.values(total).every((n) => n > 0) ? total : null;
}
/** School tables round every mass to a whole number, except chlorine (35.5). Copper is given as 64. */
export const schoolMass = (e: string) => (e === 'Cl' ? 35.5 : Math.round(elements[e].mass));
/** Grams in one mole. `school` uses the rounded masses. */
export function molarMass(text: string, school = false): number | null { const a = parseFormula(text); return a && Math.round(Object.entries(a).reduce((s, [e, n]) => s + n * (school ? schoolMass(e) : elements[e].mass), 0) * 1e4) / 1e4; }
/** "Ca(OH)2" → "Ca(OH)₂", the way it is written in a book. A number in front of a formula stays large. */
export const pretty = (text: string) => text.replace(/([A-Za-z)])(\d+)/g, (_, a, d) => a + [...d].map((c) => LOW[Number(c)]).join(''));
/** All atoms on one side: count(["H2","O2"], [2,1]) → { H: 4, O: 2 }. */
export function count(side: string[], times: number[]): Atoms { const all: Atoms = {}; side.forEach((f, i) => { const a = parseFormula(f) ?? {}; for (const e in a) all[e] = (all[e] ?? 0) + a[e] * times[i]; }); return all; }
export const isBalanced = (left: string[], right: string[], times: number[]) => { const a = count(left, times), b = count(right, times.slice(left.length)); return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((e) => a[e] === b[e]); };

type Fr = [bigint, bigint];
const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a || 1n; };
const fr = (a: bigint, b = 1n): Fr => { const g = gcd(a, b) * (b < 0n ? -1n : 1n); return [a / g, b / g]; };
/** The smallest whole numbers that balance a reaction, left side first. Nothing when it cannot be done, or when it can be done in different ways. */
export function balance(left: string[], right: string[]): number[] | null {
  const all = [...left, ...right].map(parseFormula); if (!left.length || !right.length || all.some((a) => !a)) return null;
  // One row for each element: atoms on the left minus atoms on the right must be nothing.
  const names = [...new Set(all.flatMap((a) => Object.keys(a!)))], n = all.length, rows = names.map((e) => all.map((a, i): Fr => fr(BigInt((a![e] ?? 0) * (i < left.length ? 1 : -1)))));
  const lead: number[] = []; let r = 0;
  for (let c = 0; c < n && r < rows.length; c++) {
    const p = rows.findIndex((x, i) => i >= r && x[c][0] !== 0n); if (p < 0) continue; [rows[r], rows[p]] = [rows[p], rows[r]];
    const [a, b] = rows[r][c]; rows[r] = rows[r].map(([x, y]) => fr(x * b, y * a));
    rows.forEach((row, i) => { if (i === r || !row[c][0]) return; const [k, m] = row[c]; rows[i] = row.map(([x, y], j) => { const [u, v] = rows[r][j]; return fr(x * m * v - k * u * y, y * m * v); }); });
    lead.push(c); r++;
  }
  const free = Array.from({ length: n }, (_, i) => i).filter((c) => !lead.includes(c)); if (free.length !== 1) return null;
  const x: Fr[] = Array.from({ length: n }, () => [0n, 1n]); x[free[0]] = [1n, 1n]; lead.forEach((c, i) => { const [a, b] = rows[i][free[0]]; x[c] = [-a, b]; });
  if (x.some(([a]) => a <= 0n)) return null;
  const low = x.reduce((m, [, b]) => (m * b) / gcd(m, b), 1n), whole = x.map(([a, b]) => (a * low) / b), g = whole.reduce((a, b) => gcd(a, b), 0n);
  return whole.map((v) => Number(v / g));
}
/** "2 H₂ + O₂ → 2 H₂O". */
export const written = (left: string[], right: string[], times?: number[]) => { const side = (l: string[], from: number) => l.map((f, i) => `${times && times[from + i] !== 1 ? `${times[from + i]} ` : ''}${pretty(f)}`).join(' + '); return `${side(left, 0)} → ${side(right, left.length)}`; };
