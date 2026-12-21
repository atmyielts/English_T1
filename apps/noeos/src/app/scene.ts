// Draws the map and moves through it. React says what is known; everything that changes on every frame happens here,
// on one canvas, so that a hundred ideas move as easily as three. Nothing runs while nothing moves.
import { INSET, LINE, TYPE, grain, type Region, type State, type Terrain } from '../engine/terrain';

export type Look = { id: string; name: string; full: number; peak: number; state: State; /** What stands under the name. */ says: string; /** Everything it stands on is steady. */ begin: boolean; steady: boolean; /** Not what somebody asked to see. */ off: boolean; step?: number; goal?: boolean };
export type Depth = 'far' | 'middle' | 'near';
export type Hooks = { enter: (id: string) => void; leave: () => void; depth: (d: Depth, region: string) => void; link: (from: string, to: string) => void; pull: (from?: string, to?: string) => void; /** True when the press meant something else than going in. */ press: (id: string) => boolean; words: (s: State) => string; goal: () => string };
type Point = { x: number; y: number };
type Eye = Point & { k: number };
type Box = Point & { w: number; h: number };
type Cell = Look & Box & { tx: number; ty: number; vx: number; vy: number; /** How full it is drawn, on its way to `full`. */ now: number; v: number; tilt: number; tv: number; alpha: number; lift: number; seed: number; lines: string[]; region: string };
type Ground = Region & { path: Path2D; says: string; lines: string[]; under: string[]; underOf: string; px: number; /** The size of screen the lines were broken for. */ made: number };
type Hand = { id: number; from: Point; at: Point; cell?: Cell; kind: 'wait' | 'pan' | 'pull' | 'pinch'; mouse: boolean; trail: (Point & { t: number })[] };
type Tone = Record<'sheet' | 'hush' | 'line' | 'ink' | 'soft' | 'aqua' | 'warm' | 'on' | 'daySoft' | 'face', string>;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), soft = (v: number) => { const x = clamp(v, 0, 1); return x * x * (3 - 2 * x); };
export const CARD = 720;
const RADIUS = 30, DEEP = 4.8, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The calm way from one place to another: up a little, across, and down again (van Wijk and Nuij, 2003). */
function flight(a: Eye, b: Eye, wide: number): { length: number; at: (t: number) => Eye } {
  const w0 = wide / a.k, w1 = wide / b.k, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), r = 1.25, r2 = r * r;
  if (d < 1) { const s = Math.log(w1 / w0) / r; return { length: Math.abs(s), at: (t) => ({ x: a.x + dx * t, y: a.y + dy * t, k: wide / (w0 * Math.exp(r * t * s)) }) }; }
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d), r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), s = (r1 - r0) / r;
  return { length: Math.abs(s), at: (t) => { const q = r * t * s + r0, u = (w0 / (r2 * d)) * (Math.cosh(r0) * Math.tanh(q) - Math.sinh(r0)); return { x: a.x + u * dx, y: a.y + u * dy, k: wide / ((w0 * Math.cosh(r0)) / Math.cosh(q)) }; } };
}
/** The ground of a chapter: its corners pushed outward and rounded, then worn smooth all the way round, like a pebble. */
function ground(r: Region): Path2D {
  const p = new Path2D(), h = r.hull, n = h.length, out: Point[] = []; if (n === 1) { p.arc(h[0][0], h[0][1], r.round, 0, 7); return p; }
  const side = (i: number) => { const a = h[i], b = h[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2; }, walk: Point[] = [];
  for (let i = 0; i < n; i++) { const from = side((i + n - 1) % n), turn = (side(i) - from + Math.PI * 4) % (Math.PI * 2), k = Math.max(1, Math.ceil(turn / .12)); for (let q = 0; q <= k; q++) walk.push({ x: h[i][0] + Math.cos(from + turn * q / k) * r.round, y: h[i][1] + Math.sin(from + turn * q / k) * r.round }); }
  const legs = walk.map((a, i) => { const b = walk[(i + 1) % walk.length]; return Math.hypot(b.x - a.x, b.y - a.y); }), all = legs.reduce((x, y) => x + y, 0), N = 120; let at = 0, gone = 0;
  for (let i = 0; i < N; i++) { const want = all * i / N; while (gone + legs[at] < want) gone += legs[at++]; const a = walk[at], b = walk[(at + 1) % walk.length], q = legs[at] ? (want - gone) / legs[at] : 0; out.push({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q }); }
  const reach = 9, worn = out.map((_, i) => { let x = 0, y = 0, w = 0; for (let d = -reach; d <= reach; d++) { const o = out[(i + d + N) % N], m = Math.exp(-(d * d) / 34); x += o.x * m; y += o.y * m; w += m; } return { x: x / w, y: y / w }; });
  // Wearing it smooth takes a little away, so the same is given back outward.
  const smooth = worn.map((a, i) => { const b = worn[(i + 1) % N], c = worn[(i + N - 1) % N], l = Math.hypot(b.x - c.x, b.y - c.y) || 1; return { x: a.x + (b.y - c.y) / l * 10, y: a.y - (b.x - c.x) / l * 10 }; });
  smooth.forEach((a, i) => { const b = smooth[(i + 1) % N], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (!i) { const z = smooth[N - 1]; p.moveTo((z.x + a.x) / 2, (z.y + a.y) / 2); } p.quadraticCurveTo(a.x, a.y, x, y); }); p.closePath(); return p;
}

export class Scene {
  cells = new Map<string, Cell>(); grounds: Ground[] = []; /** The open sheet of an idea, and the one before it, while it shrinks back. */ cards = new Map<string, HTMLElement>();
  open?: string; focus?: string; /** The idea somebody stands on with the keyboard. */ ring?: string;
  private links: { a: Cell; b: Cell; far: boolean }[] = []; private size = { w: 0, h: 0 }; private g: CanvasRenderingContext2D; private tone!: Tone; private dpr = 1; private W = 0; private H = 0;
  private c: Eye = { x: 0, y: 0, k: 1 }; private mid: Point = { x: 0, y: 0 }; private pad = { t: 80, r: 24, b: 120, l: 24 };
  private raf = 0; private last = 0; private gone = false; private placed = false; private travel = false; private speed: Eye = { x: 0, y: 0, k: 0 };
  private fly?: { from: number; ms: number; at: (t: number) => Eye; end: Eye }; private wheel?: { k: number; at: Point; world: Point }; private run: Point = { x: 0, y: 0 };
  private hands = new Map<number, Point>(); private hand?: Hand; private pinched = false; private pinch = { d: 1, k: 1, world: { x: 0, y: 0 } }; private tap = { t: 0, x: 0, y: 0 };
  private over?: string; private seenAt?: Point; private onto?: Cell; private some = false; private most = 1; private pulled = ''; private said = ''; private way: string[] = []; private wayAt = 1; private off: (() => void)[];

  constructor(private stage: HTMLElement, private canvas: HTMLCanvasElement, private layer: HTMLElement, public hooks: Hooks) { this.g = canvas.getContext('2d')!; this.dress(); this.off = [this.hear(), this.watch()]; }
  end() { this.gone = true; cancelAnimationFrame(this.raf); this.off.forEach((f) => f()); }

  /* ---- What there is ---- */
  private watch() {
    const size = new ResizeObserver(([e]) => { const { width: w, height: h } = e.contentRect; if (!w || !h) return; const first = !this.W, whole = !this.open && this.c.k <= this.fit() * 1.02; this.W = w; this.H = h; this.dpr = Math.min(2.5, devicePixelRatio || 1, Math.max(1, Math.sqrt(7e6 / (w * h)))); this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr); this.mid = this.middle(); if (first) this.arrive(); else if (this.open) this.go(this.open, true); else if (whole) this.whole(true); this.draw(); }); size.observe(this.stage);
    const look = new MutationObserver(() => { this.dress(); this.wake(); }); look.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // Names are broken into lines with the real letters, so once more when they have come.
    void document.fonts.load(`570 ${TYPE}px "Onest Variable"`).then(() => { if (this.gone) return; for (const c of this.cells.values()) c.lines = this.break(c.name, c.w - INSET * 2, 570, TYPE, 3); for (const r of this.grounds) r.made = 0; this.names.clear(); this.wake(); });
    return () => { size.disconnect(); look.disconnect(); };
  }
  private dress() { const s = getComputedStyle(this.stage), v = (n: string) => s.getPropertyValue(`--${n}`).trim(); this.tone = { sheet: v('sheet'), hush: v('hush'), line: v('line'), ink: v('ink'), soft: v('soft'), aqua: v('aqua'), warm: v('warm'), on: v('on'), daySoft: v('day-soft'), face: v('text') }; }
  private font(weight: number, px: number) { this.g.font = `${weight} ${px}px ${this.tone.face}`; if ('letterSpacing' in this.g) this.g.letterSpacing = `${(-.02 * px).toFixed(2)}px`; }
  private break(text: string, wide: number, weight: number, px: number, most: number): string[] {
    this.font(weight, px); const out: string[] = [], fits = (s: string) => this.g.measureText(s).width <= wide; let line = '';
    for (let w of text.split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (fits(next)) { line = next; continue; } if (line) out.push(line); while (!fits(w) && w.length > 1) { let n = w.length - 1; while (n > 1 && !fits(`${w.slice(0, n)}-`)) n--; out.push(`${w.slice(0, n)}-`); w = w.slice(n); } line = w; }
    if (line) out.push(line); if (out.length <= most) return out;
    let l = out[most - 1]; while (l && !fits(`${l}…`)) l = l.slice(0, -1); return [...out.slice(0, most - 1), `${l.trimEnd()}…`];
  }
  /** Takes in the ground and what is known. Ideas that were there already travel to their new place. */
  set(t: Terrain, looks: Look[], says: (r: Region) => string) {
    const was = this.cells, by = new Map(looks.map((l) => [l.id, l])), first = !was.size, quick = still();
    // What somebody is looking at stays under their eyes when the ground around it changes.
    const hold = this.open ?? this.focus ?? [...was.values()].sort((a, b) => Math.hypot(a.x - this.c.x, a.y - this.c.y) - Math.hypot(b.x - this.c.x, b.y - this.c.y))[0]?.id, now = t.spots.find((s) => s.id === hold), before = hold ? was.get(hold) : undefined, dx = now && before ? now.x - before.tx : 0, dy = now && before ? now.y - before.ty : 0;
    if (dx || dy) { this.c.x += dx; this.c.y += dy; for (const c of was.values()) { c.x += dx; c.y += dy; } if (this.fly) { const { at, end } = this.fly; this.fly.at = (q) => { const p = at(q); return { x: p.x + dx, y: p.y + dy, k: p.k }; }; this.fly.end = { x: end.x + dx, y: end.y + dy, k: end.k }; } }
    this.cells = new Map(t.spots.map((s) => { const l = by.get(s.id)!, o = was.get(s.id); return [s.id, { ...l, w: s.w, h: s.h, tx: s.x, ty: s.y, region: s.region, seed: grain(`${s.id}!`), x: o && !quick ? o.x : s.x, y: o && !quick ? o.y : s.y, vx: 0, vy: 0, now: o?.now ?? (quick || !first ? l.full : 0), v: 0, tilt: o?.tilt ?? 0, tv: o?.tv ?? 0, alpha: o?.alpha ?? (first ? 1 : 0), lift: o?.lift ?? 0, lines: o && o.name === l.name && o.w === s.w ? o.lines : this.break(l.name, s.w - INSET * 2, 570, TYPE, 3) }]; }));
    this.grounds = t.regions.map((r) => ({ ...r, path: ground(r), says: says(r), lines: [], under: [], underOf: '', px: 0, made: 0 }));
    this.links = t.links.map((l) => { const a = this.cells.get(l.from)!, b = this.cells.get(l.to)!; return { a, b, far: a.region !== b.region }; }); this.size = { w: t.w, h: t.h }; this.some = looks.some((l) => l.off); this.most = this.some ? this.spare() : 1;
    const way = [...this.cells.values()].filter((c) => c.step).sort((a, b) => a.step! - b.step!).map((c) => c.id); if (way.join() !== this.way.join()) { if (way.length > this.way.length && !quick) this.wayAt = 0; this.way = way; }
    if (!t.spots.length) this.placed = false; this.arrive(); this.tellDepth(); this.wake();
  }
  /** The first look: from a little further off, coming closer while everything fills. */
  private arrive() { if (this.placed || !this.W || !this.cells.size) return; this.placed = true; this.whole(true); if (still()) return; const end = { ...this.c }; this.c.k *= .9; this.leap(end, 900); }
  /** Another day on the same ground: only how full things are changes. */
  time(order: string[], full: (i: number) => number, state: (i: number) => State, quick: boolean) {
    order.forEach((id, i) => { const c = this.cells.get(id); if (!c) return; c.full = c.peak = full(i); const s = state(i); c.begin = false; if (s !== c.state || !c.says) { c.state = s; c.says = this.hooks.words(s); } if (quick) { c.now = c.full; c.v = 0; } });
    this.travel = true; this.wake();
  }
  count(says: (r: Region) => string) { for (const r of this.grounds) r.says = says(r); }

  /* ---- Where one is ---- */
  private middle(): Point { const p = this.pad; return { x: (p.l + this.W - p.r) / 2, y: (p.t + this.H - p.b) / 2 }; }
  private room() { const p = this.pad; return { w: Math.max(120, this.W - p.l - p.r), h: Math.max(120, this.H - p.t - p.b) }; }
  fit() { const r = this.room(); return this.size.w ? Math.min(1.2, r.w / (this.size.w + 20), r.h / (this.size.h + 20)) : 1; }
  /** Between these two the chapters open into their ideas. With one chapter there is nothing to open, and when somebody asks for
   *  some ideas only, they are there from any distance: those few are drawn larger then, so that they can be read. */
  private gate() { const f = this.fit(); if (this.grounds.length < 2) return { lo: f * .3, hi: f * .55 }; if (this.some) return { lo: f * .7, hi: f * .95 }; const hi = f > .74 ? f * .96 : Math.max(.68, f * 1.1 + .22); return { lo: hi - .24, hi }; }
  private near(c: { w: number }) { return Math.min(DEEP, Math.min(CARD, this.W - 24) / c.w); }
  get far() { const g = this.gate(); return 1 - soft((this.c.k - g.lo) / (g.hi - g.lo)); }
  /** How much of the edges the controls take. */
  insets(p: Partial<Scene['pad']>, quick = false) { const n = { ...this.pad, ...p }; if ((Object.keys(n) as (keyof typeof n)[]).every((k) => n[k] === this.pad[k])) return; const whole = this.placed && !this.open && !this.fly && this.c.k <= this.fit() * 1.02; this.pad = n; if (quick || still() || !this.placed) this.mid = this.middle(); if (whole) this.whole(quick); this.wake(); }
  private world(p: Point): Point { return { x: (p.x - this.mid.x) / this.c.k + this.c.x, y: (p.y - this.mid.y) / this.c.k + this.c.y }; }
  private gaze() { const c = this.open ? this.cells.get(this.open) : undefined, f = this.far; return `${this.open ? 'near' : f > .5 ? 'far' : 'middle'}|${c?.region ?? (f > .5 ? '' : this.under(this.c)?.id ?? '')}`; }
  private tellDepth() { const g = this.gaze(); if (g === this.said) return; this.said = g; const [d, ...r] = g.split('|'); this.hooks.depth(d as Depth, r.join('|')); }
  private under(p: Point): Ground | undefined { return this.grounds.find((r) => { if (p.x < r.x || p.x > r.x + r.w || p.y < r.y || p.y > r.y + r.h) return false; this.g.save(); this.g.setTransform(1, 0, 0, 1, 0, 0); const on = this.g.isPointInPath(r.path, p.x, p.y); this.g.restore(); return on; }); }
  private grow(c: { off: boolean }) { return this.some && !c.off && !this.open ? clamp(.68 / this.c.k, 1, this.most) : 1; }
  /** How far the few that were asked for can grow before two of them touch. */
  private spare() { const l = [...this.cells.values()].filter((c) => !c.off); let q = 1.6; l.forEach((a, i) => { for (let j = i + 1; j < l.length; j++) { const b = l[j]; q = Math.min(q, Math.max((Math.abs(a.tx - b.tx) - 14) / ((a.w + b.w) / 2), (Math.abs(a.ty - b.ty) - 14) / ((a.h + b.h) / 2))); } }); return Math.max(1, q); }
  private cellAt(p: Point, more = 0): Cell | undefined { let best: Cell | undefined, d = Infinity; for (const c of this.cells.values()) { const q = this.grow(c), m = Math.max(Math.abs(p.x - c.x) - c.w * q / 2, Math.abs(p.y - c.y) - c.h * q / 2) - (c.off ? 0 : (q - 1) * 40); if (m <= more && m < d) { best = c; d = m; } } return best; }

  /* ---- Going somewhere ---- */
  private leap(to: Eye, ms?: number, quick = false) {
    this.wheel = undefined; this.run = { x: 0, y: 0 }; if (quick || still()) { this.mid = this.middle(); this.c = { ...to }; this.fly = undefined; this.wake(); return; }
    const f = flight(this.c, to, this.room().w); this.fly = { from: performance.now(), ms: ms ?? clamp(380 + f.length * 230, 440, 1100), at: f.at, end: to }; this.wake();
  }
  whole(quick = false) { this.leap({ x: this.size.w / 2, y: this.size.h / 2, k: this.fit() }, undefined, quick); }
  region(id: string, quick = false) { const r = this.grounds.find((x) => x.id === id), m = this.room(); if (r) this.leap({ x: r.x + r.w / 2, y: r.y + r.h / 2, k: clamp(Math.min(m.w / r.w, m.h / r.h), this.gate().hi * 1.03, 1.25) }, undefined, quick); }
  /** Into an idea, so close that it opens. */
  go(id: string, quick = false) { const c = this.cells.get(id); if (c) this.leap({ x: c.tx, y: c.ty, k: this.near(c) }, undefined, quick); }
  /** Beside an idea: near enough to read it and what is around it. */
  beside(id: string, quick = false) { const c = this.cells.get(id), lo = this.gate().hi * 1.03; if (c) this.leap({ x: c.tx, y: c.ty, k: clamp(this.fly?.end.k ?? this.c.k, lo, Math.max(lo, Math.min(1.1, this.near(c) * .62))) }, undefined, quick); }
  /** All of these at once, with the names of the chapters they are in. */
  frame(ids: string[], quick = false) {
    const l = ids.map((i) => this.cells.get(i)).filter((c): c is Cell => !!c), m = this.room(), q = this.most; if (!l.length) return; const tops = l.map((c) => (this.grounds.length > 1 ? this.grounds.find((r) => r.id === c.region)!.top - 30 - (q - 1) * 90 : c.ty));
    const x0 = Math.min(...l.map((c) => c.tx - c.w * q / 2)) - 26, x1 = Math.max(...l.map((c) => c.tx + c.w * q / 2)) + 26, y0 = Math.min(...tops, ...l.map((c) => c.ty - c.h * q / 2)) - 14, y1 = Math.max(...l.map((c) => c.ty + c.h * q / 2)) + 26;
    this.leap({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: clamp(Math.min(m.w / (x1 - x0), m.h / (y1 - y0)), Math.min(this.fit(), 1.15), 1.15) }, undefined, quick);
  }
  zoom(by: number, quick = false) { const f = this.fit(), k = clamp((this.fly?.end.k ?? this.c.k) * by, f, DEEP); if (k <= f * 1.001) this.whole(quick); else this.leap({ x: this.c.x, y: this.c.y, k }, 380, quick); if (this.open && by < 1) this.hooks.leave(); }
  /** The idea in that direction: first along the links, then simply the nearest. */
  toward(id: string | undefined, dx: number, dy: number): string | undefined {
    const from = id ? this.cells.get(id) : undefined; if (!from) return this.cellAt(this.c, Infinity)?.id;
    const tied = new Set(this.links.flatMap((l) => (l.a === from ? [l.b] : l.b === from ? [l.a] : []))); let best: Cell | undefined, least = Infinity;
    for (const c of this.cells.values()) { const x = c.tx - from.tx, y = c.ty - from.ty, on = x * dx + y * dy, aside = Math.abs(x * dy - y * dx); if (c === from || on < 24 || aside > on * 2.2) continue; const d = on + aside * 1.6 + (tied.has(c) ? 0 : 420); if (d < least) { least = d; best = c; } }
    return best?.id;
  }

  /* ---- Hands on it ---- */
  private hear() {
    const s = this.stage, at = (e: { clientX: number; clientY: number }): Point => { const r = s.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, free = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('[data-free]');
    const down = (e: PointerEvent) => { if (free(e) || e.button) return; const p = at(e), mouse = e.pointerType === 'mouse'; this.fly = this.wheel = undefined; this.run = { x: 0, y: 0 }; this.hands.set(e.pointerId, p); s.setPointerCapture(e.pointerId);
      if (this.hands.size === 2) { this.letGo(); this.pinched = true; this.hand = { id: e.pointerId, from: p, at: p, mouse, trail: [], kind: 'pinch' }; const [a, b] = [...this.hands.values()]; this.pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), k: this.c.k, world: this.world({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) }; }
      else if (this.hands.size === 1) this.hand = { id: e.pointerId, from: p, at: p, cell: this.far < .5 && !this.open ? this.cellAt(this.world(p)) : undefined, kind: 'wait', mouse, trail: [{ ...p, t: e.timeStamp }] }; };
    const move = (e: PointerEvent) => { const p = at(e), h = this.hand; if (!h || !this.hands.has(e.pointerId)) { this.hover(e.pointerType === 'mouse' && !free(e) ? p : undefined); return; } this.hands.set(e.pointerId, p);
      if (h.kind === 'pinch') { const [a, b] = [...this.hands.values()]; if (b) this.hold({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, this.pinch.world, this.bend(this.pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d)); this.wake(); return; }
      if (e.pointerId !== h.id) return;
      if (h.kind === 'wait') { if (Math.hypot(p.x - h.from.x, p.y - h.from.y) < (h.mouse ? 4 : 9)) return; h.kind = h.mouse && h.cell ? 'pull' : 'pan'; h.at = p; s.dataset.hand = h.kind; this.hover(); }
      if (h.kind === 'pan') { const b = this.bounds(), one = (v: number, d: number, lo: number, hi: number) => v + ((v + d < lo && d < 0) || (v + d > hi && d > 0) ? d * .3 : d); this.c.x = one(this.c.x, (h.at.x - p.x) / this.c.k, b.x0, b.x1); this.c.y = one(this.c.y, (h.at.y - p.y) / this.c.k, b.y0, b.y1); h.trail.push({ ...p, t: e.timeStamp }); if (h.trail.length > 12) h.trail.shift(); }
      else { const to = this.cellAt(this.world(p), 14); this.onto = to !== h.cell ? to : undefined; const key = `${h.cell!.id}>${this.onto?.id ?? ''}`; if (key !== this.pulled) { this.pulled = key; this.hooks.pull(h.cell!.id, this.onto?.id); } }
      h.at = p; this.wake(); };
    const up = (e: PointerEvent) => { const h = this.hand, p = at(e), real = e.type === 'pointerup'; if (!this.hands.delete(e.pointerId) || !h) return; delete s.dataset.hand;
      if (h.kind === 'pinch') { const rest = [...this.hands][0]; this.hand = rest && { id: rest[0], from: rest[1], at: rest[1], kind: 'pan', mouse: false, trail: [] }; if (!rest) { this.pinched = false; this.settle(); } this.wake(); return; }
      if (e.pointerId !== h.id) return; this.hand = undefined;
      if (h.kind === 'pan') { const l = h.trail.filter((q) => e.timeStamp - q.t < 90), a = l[0], b = l.at(-1); if (real && a && b && b.t > a.t && !still()) { const v = { x: (b.x - a.x) / (b.t - a.t) * 1000, y: (b.y - a.y) / (b.t - a.t) * 1000 }; if (Math.hypot(v.x, v.y) > 60) this.run = { x: clamp(v.x, -4200, 4200), y: clamp(v.y, -4200, 4200) }; } }
      else if (h.kind === 'pull') { const to = this.onto; this.letGo(); if (to && real) this.hooks.link(h.cell!.id, to.id); }
      else if (real) this.pressed(p, e.timeStamp, h.mouse);
      if (this.pinched) { this.pinched = false; this.settle(); } this.wake(); };
    const wheel = (e: WheelEvent) => { const own = free(e), card = own?.classList.contains('map-card'), roll = (e.target as HTMLElement).closest<HTMLElement>('[data-roll]');
      // A list that can be scrolled is scrolled. Everywhere else, also over an open idea, the wheel goes in and out.
      if (own && !e.ctrlKey && (!card || (roll && roll.scrollHeight > roll.clientHeight + 1))) return; e.preventDefault(); const line = e.deltaMode === 1 ? 18 : 1; this.fly = undefined; this.run = { x: 0, y: 0 };
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const b = this.bounds(); this.wheel = undefined; this.c.x = clamp(this.c.x + e.deltaX * line / this.c.k, b.x0, b.x1); this.wake(); return; }
      const p = own ? { ...this.mid } : at(e), same = this.wheel && Math.hypot(this.wheel.at.x - p.x, this.wheel.at.y - p.y) < 3; this.wheel = { k: clamp((this.wheel?.k ?? this.c.k) * Math.exp(-clamp(e.deltaY * line, -240, 240) * (e.ctrlKey ? .011 : .0021)), this.fit() * .86, DEEP), at: p, world: same ? this.wheel!.world : this.world(p) }; this.wake(); };
    const all: [string, (e: any) => void, AddEventListenerOptions?][] = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['pointerleave', () => this.hover()], ['wheel', wheel, { passive: false }]];
    all.forEach(([n, f, o]) => s.addEventListener(n, f, o)); return () => all.forEach(([n, f, o]) => s.removeEventListener(n, f, o));
  }
  private letGo() { this.onto = undefined; if (this.pulled) { this.pulled = ''; this.hooks.pull(); } }
  private hold(p: Point, w: Point, k: number) { this.c = { k, x: w.x - (p.x - this.mid.x) / k, y: w.y - (p.y - this.mid.y) / k }; }
  private bend(k: number) { const a = this.fit(); return k < a ? a * (k / a) ** .35 : k > DEEP ? DEEP * (k / DEEP) ** .35 : k; }
  private bounds() { const m = this.room(), { w, h } = this.size, x = Math.max(0, w / 2 - m.w / this.c.k * .1), y = Math.max(0, h / 2 - m.h / this.c.k * .1); return { x0: w / 2 - x, x1: w / 2 + x, y0: h / 2 - y, y1: h / 2 + y }; }
  private hover(p?: Point) { this.seenAt = p; const w = p && !this.open ? this.world(p) : undefined, f = this.far, c = w && f < .5 ? this.cellAt(w) : undefined, r = w && f >= .5 ? this.under(w) : undefined, id = c?.id ?? (r ? `#${r.id}` : undefined); if (id === this.over) return; this.over = id; this.stage.style.cursor = id ? 'pointer' : ''; if (c && !still()) c.tv += c.seed > .5 ? 1.5 : -1.5; this.wake(); }
  private pressed(p: Point, t: number, mouse: boolean) {
    const twice = t - this.tap.t < 330 && Math.hypot(p.x - this.tap.x, p.y - this.tap.y) < 26, w = this.world(p); this.tap = { t: twice ? 0 : t, ...p };
    if (this.open) { if (twice) return; const c = this.cellAt(w, mouse ? 0 : 8); if (c && c.id !== this.open) this.hooks.enter(c.id); else if (!c) { const o = this.open; this.hooks.leave(); this.beside(o); } return; }
    if (this.far >= .5) { const r = this.under(w); if (r && !twice) this.region(r.id); return; }
    const c = this.cellAt(w, mouse ? 4 : 12); if (c) { if (!this.hooks.press(c.id)) this.hooks.enter(c.id); return; }
    if (twice) { const k = Math.min(3, this.c.k * 1.9); this.leap({ k, x: w.x - (p.x - this.mid.x) / k, y: w.y - (p.y - this.mid.y) / k }, 420); }
  }
  /** After a pinch or a wheel: close to an idea means into it, further out than the whole means back to the whole. */
  private settle() { const f = this.fit(); if (this.c.k < f * .999) { this.whole(); return; } const c = this.open ? this.cells.get(this.open) : this.cellAt(this.c, 60); if (!c) return; if (!this.open && this.c.k > this.near(c) * .7) this.hooks.enter(c.id); else if (this.open && this.c.k > this.near(c) * .8) this.go(c.id); }

  /* ---- Every frame ---- */
  wake() { if (!this.raf && !this.gone) { this.last = 0; this.raf = requestAnimationFrame(this.tick); } }
  private tick = (t: number) => {
    this.raf = 0; if (this.gone) return; const dt = this.last ? clamp((t - this.last) / 1000, .001, .034) : .016, was = this.c, quick = still(); this.last = t; this.c = { ...was }; let busy = !!this.hand && this.hand.kind !== 'wait';
    if (this.fly) { const q = clamp((performance.now() - this.fly.from) / this.fly.ms, 0, 1), e = q < .5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2; this.c = q >= 1 ? { ...this.fly.end } : this.fly.at(e * .3 + (1 - (1 - q) ** 4) * .7); if (q >= 1) { this.fly = undefined; if (this.seenAt) this.hover(this.seenAt); } busy = true; }
    else if (this.wheel) { const w = this.wheel, k = quick ? w.k : this.c.k * (w.k / this.c.k) ** (1 - Math.exp(-dt * 15)), there = Math.abs(k / w.k - 1) < .002; this.hold(w.at, w.world, there ? w.k : k); busy = true; if (there) { this.wheel = undefined; this.settle(); } }
    else if (this.run.x || this.run.y) { const f = Math.exp(-dt * 3.4); this.c.x -= this.run.x * dt / this.c.k; this.c.y -= this.run.y * dt / this.c.k; this.run = Math.hypot(this.run.x, this.run.y) < 9 ? { x: 0, y: 0 } : { x: this.run.x * f, y: this.run.y * f }; busy = true; }
    if (!this.fly && !this.wheel && !this.hands.size && this.placed) { const b = this.bounds(), x = clamp(this.c.x, b.x0, b.x1), y = clamp(this.c.y, b.y0, b.y1); if (x !== this.c.x || y !== this.c.y) { const f = quick || Math.hypot(x - this.c.x, y - this.c.y) * this.c.k < .4 ? 1 : 1 - Math.exp(-dt * 9); if (x !== this.c.x) this.run.x *= .8; if (y !== this.c.y) this.run.y *= .8; this.c.x += (x - this.c.x) * f; this.c.y += (y - this.c.y) * f; busy = true; } }
    const m = this.middle(); if (Math.hypot(m.x - this.mid.x, m.y - this.mid.y) > .2 && !quick) { const g = 1 - Math.exp(-dt * 10); this.mid = { x: this.mid.x + (m.x - this.mid.x) * g, y: this.mid.y + (m.y - this.mid.y) * g }; busy = true; } else this.mid = m;
    if (this.open && !this.fly) { const c = this.cells.get(this.open); if (c && this.c.k < this.near(c) * .6) this.hooks.leave(); }
    // What is in the ideas has weight: it leans when the map starts and stops, and comes to rest.
    const v = { x: (this.c.x - was.x) * this.c.k / dt, y: (this.c.y - was.y) * this.c.k / dt, k: Math.log(this.c.k / was.k) / dt }, push = quick ? 0 : clamp((v.x - this.speed.x) * .0009, -1.4, 1.4), heave = quick ? 0 : clamp((v.k - this.speed.k) * .25 + (v.y - this.speed.y) * .0002, -.8, .8); this.speed = v;
    const light = this.lights(), s = quick ? 1 : 1 - Math.exp(-dt * 13), [pace, brake] = this.travel ? [260, 34] : [120, 19];
    for (const c of this.cells.values()) {
      const dx = c.tx - c.x, dy = c.ty - c.y; if (dx || dy || c.vx || c.vy) { c.vx += (dx * 170 - c.vx * 24) * dt; c.vy += (dy * 170 - c.vy * 24) * dt; c.x += c.vx * dt; c.y += c.vy * dt; if (Math.abs(dx) + Math.abs(dy) < .2 && Math.abs(c.vx) + Math.abs(c.vy) < 2) { c.x = c.tx; c.y = c.ty; c.vx = c.vy = 0; } busy = true; }
      const d = c.full - c.now; if (d || c.v) { c.v += (d * pace - c.v * (brake + c.seed * 4)) * dt; c.now += c.v * dt; if (quick || (Math.abs(d) < .0012 && Math.abs(c.v) < .006)) { c.now = c.full; c.v = 0; } else if (!this.travel) c.tv += c.v * (c.seed - .5) * dt * 26; busy = true; }
      c.tv += (push * (.7 + c.seed * .6) + heave * (c.seed - .5) * 2) * 6 + (-c.tilt * (90 + c.seed * 50) - c.tv * 5.2) * dt; c.tilt = clamp(c.tilt + c.tv * dt, -.36, .36); if (Math.abs(c.tilt) < .002 && Math.abs(c.tv) < .03) c.tilt = c.tv = 0; else busy = true;
      const a = this.open ? (c.id === this.open ? 1 : light?.has(c.id) ? .62 : .28) : c.off ? .3 : 1, l = c.id === this.over || c === this.onto || (this.hand?.kind === 'pull' && this.hand.cell?.id === c.id) ? 1 : 0; if (Math.abs(a - c.alpha) > .004) { c.alpha += (a - c.alpha) * s; busy = true; } else c.alpha = a; if (Math.abs(l - c.lift) > .004) { c.lift += (l - c.lift) * s; busy = true; } else c.lift = l;
    }
    if (this.wayAt < 1) { this.wayAt = quick ? 1 : Math.min(1, this.wayAt + dt / clamp(.4 + this.way.length * .16, .7, 2)); busy = true; }
    this.draw(); this.tellDepth(); if (busy) this.raf = requestAnimationFrame(this.tick); else { this.speed = { x: 0, y: 0, k: 0 }; this.travel = false; }
  };
  private get eye() { return this.open ?? (this.hand?.kind === 'pull' ? this.hand.cell?.id : this.over?.[0] === '#' ? undefined : this.over ?? this.focus); }
  private lights() { const f = this.eye; if (!f) return; const on = new Set([f]); for (const l of this.links) { if (l.a.id === f) on.add(l.b.id); if (l.b.id === f) on.add(l.a.id); } return on; }

  /* ---- Drawing ---- */
  private draw() {
    const { g, c, mid, tone: T, dpr } = this, k = c.k, far = this.far, near = 1 - far, x0 = c.x - mid.x / k - 60, y0 = c.y - mid.y / k - 60, x1 = x0 + this.W / k + 120, y1 = y0 + this.H / k + 120, sees = (r: Region) => r.x < x1 && r.y < y1 && r.x + r.w > x0 && r.y + r.h > y0, own = (r: Region) => r.ideas.reduce((n, i) => n + (this.cells.get(i)?.now ?? 0), 0) / r.ideas.length, eye = this.eye;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (mid.x - c.x * k), dpr * (mid.y - c.y * k)); g.lineCap = g.lineJoin = 'round';
    for (const r of this.grounds) if (sees(r)) { g.globalAlpha = 1; g.fillStyle = T.sheet; g.fill(r.path); const full = own(r) * far; if (full > .004) { g.save(); g.clip(r.path); this.surface(r, full, (this.cells.get(r.ideas[0])?.tilt ?? 0) * .35); g.fillStyle = T.aqua; g.fill(); g.restore(); } if (this.over === `#${r.id}`) { g.globalAlpha = far; g.strokeStyle = T.ink; g.lineWidth = 2.5 / k; g.stroke(r.path); } }
    // Links lie under the ideas. Between chapters they show only when somebody asks, or on the way to where they are going.
    const steps = new Map(this.way.map((i, n) => [i, n])), w = Math.min(Math.max(1, .9 / k), 1.5 / k);
    if (near > .02) for (const l of this.links) { const on = this.hand?.kind !== 'pull' && (l.a.id === eye || l.b.id === eye), way = !this.open && steps.has(l.a.id) && steps.has(l.b.id), done = way ? clamp(this.wayAt * (this.way.length + 1) - steps.get(l.b.id)!, 0, 1) : 1; if (l.far && !on && !way) continue;
      if (!l.far && !on && done < 1 || (!on && !way)) { const lit = Math.min(l.a.alpha, l.b.alpha), full = l.a.steady ? clamp((lit - .62) / .38, 0, 1) : 0; g.lineWidth = (l.a.steady ? 5 : 3.5) * w; this.bow(l.a, l.b); if (full < 1) { g.globalAlpha = near * lit * (this.open ? .6 : 1); g.strokeStyle = T.line; g.stroke(); } if (full) { g.globalAlpha = near * full; g.strokeStyle = T.aqua; g.stroke(); } }
      if (on || (way && done > 0)) { g.globalAlpha = near * (this.open ? .22 : 1); g.strokeStyle = T.ink; g.lineWidth = 2.5 * w; const e = this.bow(this.bigger(l.a), this.bigger(l.b), on ? 1 : done); g.stroke(); if (on || done === 1) this.tip(e, w); } }
    if (near > .02) for (const off of this.some ? [true, false] : [false]) for (const q of this.cells.values()) if ((!this.some || q.off === off) && q.x + q.w > x0 && q.x - q.w < x1 && q.y + q.h > y0 && q.y - q.h < y1) if (q.id !== this.open || !this.cards.has(q.id) || k < this.near(q) * .9) this.cell(q, near, Math.min(1, 1.6 / k), eye);
    // The names of the chapters: large in the middle of them from far away, above their ideas from near.
    const f = this.fit(), made = Math.round(f * 1000), high = soft(near * 2 - .9), wide = soft(far * 2 - .9); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const r of this.grounds) if (sees(r)) { const mx = r.x + r.w / 2;
      if (high > .01 && r.name) { const px = Math.round(250 * Math.min(1, 1.5 / k) * Math.max(1, .62 / k)) / 10; g.globalAlpha = high * (this.open ? .4 : 1); this.font(570, px); g.fillStyle = T.ink; g.fillText(this.short(r.name, r.w - 34), mx, r.top + px * .35 - (this.some && !this.open ? (clamp(.68 / k, 1, this.most) - 1) * 40 : 0)); }
      if (wide <= .01) continue;
      if (r.made !== made) { r.made = made; r.px = clamp(r.w * f * .12, 15, 38) / f; const lay = () => { r.lines = this.break(r.name || r.says, r.w * .76, 560, r.px, 4); }; lay(); while (r.px * f > 12 && (r.lines.length > 3 || r.lines.some((x) => x.endsWith('-')))) { r.px *= .92; lay(); } }
      const px = r.px, small = Math.max(13.5 / f, px * .44); if (r.underOf !== r.says + made) { r.underOf = r.says + made; r.under = this.break(r.says, r.w * .8, 450, small, 2); const even = r.under.length > 1 ? this.break(r.says, r.w * .62, 450, small, 2) : []; if (even.length === 2 && !even.some((x) => /[-…]$/.test(x))) r.under = even; } const top = r.y + r.h / 2 - (r.lines.length * px * 1.08 + small * (.25 + r.under.length * 1.25)) / 2 + px * .82, full = own(r) * far, write = (ink: string, quiet: string) => { this.font(560, px); g.fillStyle = ink; r.lines.forEach((x, i) => g.fillText(x, mx, top + i * px * 1.08)); if (r.name) { this.font(450, small); g.fillStyle = quiet; r.under.forEach((x, i) => g.fillText(x, mx, top + (r.lines.length - 1) * px * 1.08 + small * (1.75 + i * 1.25))); } };
      g.globalAlpha = wide; write(T.ink, T.soft); if (full > .004) { g.save(); g.clip(r.path); this.surface(r, full, (this.cells.get(r.ideas[0])?.tilt ?? 0) * .35); g.clip(); g.fillStyle = T.aqua; g.globalAlpha = 1; g.fillRect(r.x - 24, r.y - 24, r.w + 48, r.h + 48); g.globalAlpha = wide; write(T.on, T.on); g.restore(); } }
    const h = this.hand; if (h?.kind === 'pull' && h.cell) { const p = this.world(h.at), t = this.onto; g.globalAlpha = 1; g.strokeStyle = g.fillStyle = T.ink; g.lineWidth = 3; const e = this.bow(t ?? { ...p, w: 0, h: 0 }, h.cell); g.stroke(); this.tip(e, 1); if (!t) { g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fill(); } }
    g.globalAlpha = 1; this.layer.style.transform = `translate(${mid.x - c.x * k}px, ${mid.y - c.y * k}px) scale(${k})`;
    for (const [id, e] of this.cards) { const o = this.cells.get(id); if (!o) continue; const q = k / this.near(o), a = soft((q - .64) / .3); e.style.transform = `translate(-50%, -50%) translate(${(mid.x + (o.x - c.x) * k).toFixed(2)}px, ${(mid.y + (o.y - c.y) * k).toFixed(2)}px) scale(${Math.abs(q - 1) < .001 ? 1 : q.toFixed(4)})`; e.style.opacity = a.toFixed(3); e.style.visibility = a < .01 && id !== this.open ? 'hidden' : 'visible'; e.style.pointerEvents = id === this.open && q > .93 && !this.fly ? 'auto' : 'none'; }
  }
  private names = new Map<string, string>();
  private short(s: string, wide: number) { const key = `${s}|${Math.round(wide)}|${this.g.font}`; let v = this.names.get(key); if (v === undefined) { if (this.names.size > 400) this.names.clear(); v = s; if (this.g.measureText(v).width > wide) { while (v.length > 2 && this.g.measureText(`${v}…`).width > wide) v = v.slice(0, -1); v = `${v.trimEnd()}…`; } this.names.set(key, v); } return v; }
  private surface(b: Box, full: number, tilt: number) { const { g } = this, { x, y, w, h } = b, top = y + h * (1 - full), d = tilt * Math.min(w, 240) * .5, lift = Math.abs(tilt) * 10; g.beginPath(); g.moveTo(x - 2, top + d); g.bezierCurveTo(x + w * .33, top + d * .3 - lift, x + w * .66, top - d * .3 + lift, x + w + 2, top - d); g.lineTo(x + w + 24, top - d); g.lineTo(x + w + 24, y + h + 24); g.lineTo(x - 24, y + h + 24); g.lineTo(x - 24, top + d); g.closePath(); }
  private shapes = new Map<string, Path2D>();
  private shape(w: number, h: number) { const key = `${w}x${h}`; let p = this.shapes.get(key); if (!p) { p = new Path2D(); p.roundRect(-w / 2, -h / 2, w, h, RADIUS); this.shapes.set(key, p); } return p; }
  private cell(c: Cell, near: number, text: number, eye?: string) {
    const { g, tone: T } = this, p = this.shape(c.w, c.h), s = (1 + c.lift * .035) * this.grow(c), x = -c.w / 2, y = -c.h / 2, two = T.ink !== T.on, full = c.now * near; g.save(); g.translate(c.x, c.y); if (s !== 1) g.scale(s, s);
    // Ideas that stand back are laid on the ground's own colour, so links never show through them.
    g.globalAlpha = near; g.fillStyle = T.sheet; if (c.alpha < 1) g.fill(p); g.globalAlpha = near * c.alpha; g.fillStyle = T.hush; g.fill(p);
    const words = (ink: string, quiet: string) => { const left = x + INSET, l = c.lines, y0 = 15 - (l.length * LINE + 20) / 2, y1 = y0 + l.length * LINE + 2, slip = c.state === 'slip'; g.save(); if (text < 1) { g.translate(left, 0); g.scale(text, text); g.translate(-left, 0); } g.textAlign = 'left'; g.textBaseline = 'alphabetic'; this.font(570, TYPE); g.fillStyle = ink; l.forEach((q, i) => g.fillText(q, left, y0 + i * LINE)); if (slip) { g.fillStyle = T.warm; g.beginPath(); g.arc(left + 5, y1 - 5, 5, 0, 7); g.fill(); } this.font(450, 14.5); g.fillStyle = quiet; g.fillText(c.says, left + (slip ? 16 : 0), y1); g.restore(); };
    // Aqua is always the whole aqua, never a paler one: what stands back keeps its level in grey.
    const bright = clamp((c.alpha - .62) / .38, 0, 1); if (full >= .012 && bright < 1) { g.save(); g.clip(p); this.surface({ x, y, w: c.w, h: c.h }, full, c.tilt); g.fillStyle = T.line; g.fill(); g.restore(); }
    if (two || full < .012 || !bright) words(T.ink, T.soft);
    if (full >= .012 && bright) { g.save(); g.clip(p); this.surface({ x, y, w: c.w, h: c.h }, full, c.tilt); g.globalAlpha = near * bright; g.fillStyle = T.aqua; g.fill(); g.globalAlpha = near * c.alpha; if (two) { g.clip(); words(T.on, T.daySoft); } g.restore(); if (!two) words(T.ink, T.soft); }
    // A thin mark stays where it once stood: what is under it has faded.
    if (c.peak - c.now > .05 && c.state !== 'slip') { const h = y + c.h * (1 - c.peak); g.save(); g.clip(p); g.beginPath(); g.moveTo(-x - 22, h); g.lineTo(-x, h); g.setLineDash([.1, 6]); g.strokeStyle = T.ink; g.lineWidth = 2.5; g.stroke(); g.restore(); }
    if (c.begin || c.id === eye || c === this.onto) { g.strokeStyle = T.ink; g.lineWidth = c.id === eye || c === this.onto ? 3 * text : 2 * text; g.stroke(p); }
    if (c.id === this.ring) { g.beginPath(); g.roundRect(x - 7, y - 7, c.w + 14, c.h + 14, RADIUS + 7); g.strokeStyle = T.ink; g.lineWidth = 3; g.globalAlpha = near; g.stroke(); }
    if (c.step && this.wayAt * (this.way.length + 1) >= c.step) { g.globalAlpha = near * (this.open ? .4 : 1); g.textAlign = 'center'; g.textBaseline = 'middle'; this.font(570, 14.5);
      if (c.goal) { const said = this.hooks.goal(), w = g.measureText(said).width + 26; g.beginPath(); g.roundRect(-x - w - 10, y - 15, w, 30, 15); g.fillStyle = T.warm; g.fill(); g.fillStyle = T.on; g.fillText(said, -x - w / 2 - 10, y + .5); }
      else { g.beginPath(); g.arc(-x - 24, y, 15, 0, 7); g.fillStyle = T.ink; g.fill(); g.fillStyle = T.sheet; g.fillText(`${c.step}`, -x - 24, y + .5); } }
    g.restore();
  }
  private bigger(c: Cell): Box { const q = this.grow(c); return q === 1 ? c : { x: c.x, y: c.y, w: c.w * q, h: c.h * q }; }
  /** A link as one soft bend, drawn as far as `q`. Gives back its end and its direction. */
  private bow(a: Box, b: Box, q = 1) {
    const dx = b.x - a.x, dy = b.y - a.y, up = Math.abs(dy) - (a.h + b.h) / 2 > 6, s = Math.sign(up ? dy : dx) || 1, out = b.w ? 4 : 0; let p: number[];
    if (up) { const y0 = a.y + s * a.h / 2, y1 = b.y - s * (b.h / 2 + out), m = Math.max(24, Math.abs(y1 - y0) * .5) * s; p = [a.x, y0, a.x, y0 + m, b.x, y1 - m, b.x, y1]; } else { const x0 = a.x + s * a.w / 2, x1 = b.x - s * (b.w / 2 + out), m = Math.max(24, Math.abs(x1 - x0) * .5) * s; p = [x0, a.y, x0 + m, a.y, x1 - m, b.y, x1, b.y]; }
    if (q < 1) { const mix = (i: number, j: number) => i + (j - i) * q, one = [0, 1, 2, 3, 4, 5].map((i) => mix(p[i], p[i + 2])), two = [0, 1, 2, 3].map((i) => mix(one[i], one[i + 2])); p = [p[0], p[1], one[0], one[1], two[0], two[1], mix(two[0], two[2]), mix(two[1], two[3])]; }
    const g = this.g; g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]); return { x: p[6], y: p[7], a: Math.atan2(p[7] - p[5], p[6] - p[4]) };
  }
  private tip(e: { x: number; y: number; a: number }, w: number) { const g = this.g; g.beginPath(); for (const d of [2.5, -2.5]) { g.moveTo(e.x, e.y); g.lineTo(e.x + Math.cos(e.a + d) * 10 * w, e.y + Math.sin(e.a + d) * 10 * w); } g.stroke(); }
  /** Where the map stands, for whoever measures it. */
  get here() { return { ...this.c, far: this.far, fit: this.fit(), awake: !!this.raf }; }
  at(id: string) { const c = this.cells.get(id), k = this.c.k; return c && { x: this.mid.x + (c.x - this.c.x) * k, y: this.mid.y + (c.y - this.c.y) * k, w: c.w * k, h: c.h * k, now: c.now }; }
}
