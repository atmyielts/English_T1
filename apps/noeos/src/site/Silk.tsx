// One satin band in the accent colour. The colour is never changed: only where the band turns away does a soft shadow fall on
// it. It unrolls once, then breathes so slowly that it is felt more than seen. Everything is measured from the middle of `on`.
import { useEffect, useRef } from 'react';

type P = [x: number, y: number];
const band: { on: string; unit: number; wide: number; slant: number; turns: number; through: P[] } = { on: '.show', unit: 462, wide: 96, slant: -.45, turns: 2.05, through: [[1150, -430], [560, -352], [222, -326], [-78, -232], [-292, -50], [-322, 180], [-160, 322], [92, 296], [276, 120], [560, -40], [1150, -120]] };

const EACH = 40;
const spline = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function middle(p: P[]): P[] {
  const at = (j: number) => p[Math.min(p.length - 1, Math.max(0, j))]; let m: P[] = [];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < EACH; k++) m.push([0, 1].map((q) => spline(at(i - 1)[q], at(i)[q], at(i + 1)[q], at(i + 2)[q], k / EACH)) as P);
  for (let k = 0; k < 160; k++) m = m.map((v, i) => (i && i < m.length - 1 ? [0, 1].map((q) => (m[i - 1][q] + 2 * v[q] + m[i + 1][q]) / 4) as P : v));
  return m;
}

export function Silk() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current, x = el?.getContext('2d'), home = el?.parentElement; if (!el || !x || !home) return;
    const { on, unit, wide, slant, turns, through } = band, mid = middle(through), end = mid.length - 1, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const side = mid.map((_, i) => { const a = mid[Math.max(0, i - 3)], b = mid[Math.min(end, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const aqua = getComputedStyle(el).color; let w = 0, h = 0, cx = 0, cy = 0, size = 1, frame = 0, begun = 0, before = 0, out = still ? 1 : 0;
    const measure = () => { const c = el.getBoundingClientRect(), t = (home.matches(on) ? home : home.querySelector(on))!.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1); w = c.width; h = c.height; el.width = Math.round(w * r); el.height = Math.round(h * r); x.setTransform(r, 0, 0, r, 0, 0); cx = t.left - c.left + t.width / 2; cy = t.top - c.top + t.height / 2; size = t.width / unit; };
    const draw = (time: number) => {
      x.clearRect(0, 0, w, h); const upto = Math.floor(end * out), rows: [number, number, number, number, number][] = [];
      for (let i = 0; i <= Math.min(end, upto + 2); i++) { const s = i / end, open = Math.cos(s * Math.PI * turns + slant + .1 * Math.sin(s * 8 + time * .35)), o = open * wide / 2, d = 5 * Math.sin(s * 6 + time * .4); rows.push([cx + size * (mid[i][0] + side[i][0] * (d + o)), cy + size * (mid[i][1] + side[i][1] * (d + o)), cx + size * (mid[i][0] + side[i][0] * (d - o)), cy + size * (mid[i][1] + side[i][1] * (d - o)), open]); }
      const strip = (a: number[], b: number[], fill: string) => { x.fillStyle = fill; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(b[2], b[3]); x.lineTo(a[2], a[3]); x.fill(); };
      for (let i = 0; i < rows.length - 1; i++) { strip(rows[i], rows[Math.min(rows.length - 1, i + 2)], aqua); const dark = .24 * (1 - Math.abs(rows[i][4])) ** 2; if (dark > .004) strip(rows[i], rows[i + 1], `rgb(29 18 24 / ${dark.toFixed(3)})`); }
    };
    measure(); if (still) draw(0);
    const run = (now: number) => { frame = requestAnimationFrame(run); begun ||= now; const s = (now - begun) / 1000; if (out >= 1 && now - before < 40) return; before = now; if (out < 1) out = 1 - (1 - Math.min(1, s / 1.9)) ** 3; draw(s); };
    const sized = new ResizeObserver(() => { measure(); if (still) draw(0); }), seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); if (e.isIntersecting && !still) frame = requestAnimationFrame(run); });
    sized.observe(home); seen.observe(el);
    return () => { sized.disconnect(); seen.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return <canvas ref={ref} className="silk" aria-hidden="true" />;
}
