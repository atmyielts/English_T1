#!/usr/bin/env node
// Draws the maps and plans for the IELTS Listening "Label the map" questions.
//
// Thirteen live mocks asked learners to label a map that was never drawn. Each
// plan below follows the directions the speaker gives in that recording; the
// letters that are not answers mark places the script mentions as traps, or
// plausible rooms beside the right one.
//
//   node scripts/content/ielts-listening-maps.mjs          # writes the SVG files
//   node scripts/content/ielts-listening-maps.mjs --check  # fails if a file is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(import.meta.dirname, '..', '..');
export const OUT_DIR = path.join(root, 'apps', 'ielts-simulator', 'public', 'media', 'ielts-maps');
const W = 900;
const H = 640;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const lines = (x, y, label, size, weight = 400) => {
  const rows = label.split('\n');
  const top = y - ((rows.length - 1) * (size + 3)) / 2;
  return rows
    .map((r, i) => `<text x="${x}" y="${top + i * (size + 3)}" font-size="${size}" font-weight="${weight}" text-anchor="middle" dominant-baseline="central">${esc(r)}</text>`)
    .join('');
};
const isLetter = (label) => /^[A-H]$/.test(label);
const caption = (x, y, label, size = 16) => (isLetter(label) ? lines(x, y, label, 26, 700) : lines(x, y, label, size));

/** A room or building: [x, y, width, height, label, style]. */
const room = (x, y, w, h, label, style = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${isLetter(label) ? '#fff' : '#ececec'}" stroke="#111" stroke-width="2"${style === 'dashed' ? ' stroke-dasharray="7 5"' : ''}/>${caption(x + w / 2, y + h / 2, label)}`;
const round = (cx, cy, r, label) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${isLetter(label) ? '#fff' : '#ececec'}" stroke="#111" stroke-width="2"/>${caption(cx, cy, label, 15)}`;
const water = (cx, cy, rx, ry, label) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#d9e6ee" stroke="#111" stroke-width="1.5"/>${lines(cx, cy, label, 16)}`;
const walk = (...points) =>
  `<polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#c9c9c9" stroke-width="22" stroke-linejoin="round" stroke-linecap="round"/>`;
const curve = (d) => `<path d="${d}" fill="none" stroke="#c9c9c9" stroke-width="22" stroke-linecap="round"/>`;
const wall = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fafafa" stroke="#111" stroke-width="4"/>`;
const text = (x, y, label, size = 16) => lines(x, y, label, size);
/** An opening in the outer wall. */
const gap = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`;
const entrance = (x, y, label = 'Main entrance') =>
  `<path d="M${x} ${y} v-26 m-8 9 l8 -9 l8 9" fill="none" stroke="#111" stroke-width="3"/>${lines(x, y + 13, label, 16, 700)}`;
const north = (x, y) =>
  `${text(x, y, 'N', 18)}<path d="M${x + 20} ${y + 12} v-28 m-7 9 l7 -9 l7 9" fill="none" stroke="#111" stroke-width="2.5"/>`;
const tree = (x, y) => `<circle cx="${x}" cy="${y}" r="11" fill="#dfe7da" stroke="#555" stroke-width="1.2"/>`;

export const MAPS = {
  '01': {
    title: 'Riverside Heritage Museum',
    alt: 'Plan of a museum exhibition hall with the main entrance at the bottom, a central display, a corridor to the left, a path to the right past the Souvenir Shop, and eight places marked A to H.',
    answers: { 11: 'C', 12: 'A', 13: 'B', 14: 'E', 15: 'D' },
    draw: [
      wall(250, 60, 380, 520), gap(400, 574, 100, 12),
      wall(40, 190, 212, 50), gap(246, 194, 10, 42),
      wall(628, 310, 100, 50), gap(624, 314, 10, 42), gap(722, 314, 10, 42),
      room(150, 110, 96, 80, 'A'), room(44, 110, 96, 80, 'G'),
      round(440, 335, 62, 'Central\ndisplay'),
      room(545, 440, 76, 54, 'C'), room(260, 440, 76, 54, 'F'),
      room(548, 66, 78, 60, 'B'), room(254, 66, 78, 60, 'D'), room(400, 66, 90, 60, 'H'),
      room(254, 132, 104, 50, 'Photography\ngallery'),
      room(634, 364, 92, 56, 'Souvenir\nShop'), room(728, 270, 140, 130, 'E'),
      entrance(450, 612),
    ],
  },
  '04': {
    title: 'Greenwood Community Recycling Centre',
    alt: 'Map of a recycling centre with the main entrance at the bottom, the Main Building in the centre, a car park on the left and eight places marked A to H.',
    answers: { 11: 'C', 12: 'F', 13: 'A', 14: 'G', 15: 'E' },
    draw: [
      wall(40, 40, 820, 550), gap(400, 584, 100, 12),
      walk([450, 580], [450, 380]),
      room(360, 270, 180, 100, 'Main Building'), room(540, 285, 90, 70, 'G'),
      round(450, 185, 48, 'C'), room(150, 440, 230, 120, 'A', 'dashed'),
      room(170, 290, 110, 80, 'E'), room(56, 270, 104, 120, 'Car park', 'dashed'),
      room(690, 60, 150, 110, 'F', 'dashed'), room(540, 500, 70, 54, 'B'),
      room(70, 70, 120, 80, 'D'), room(720, 380, 110, 80, 'H'),
      entrance(450, 614),
    ],
  },
  '07': {
    title: 'Bramley Hall: ground floor',
    alt: 'Ground floor plan of a student hall with the main entrance at the bottom, a foyer with reception and the main staircase, corridors to the left and right, and eight places marked A to H.',
    answers: { 11: 'C', 12: 'F', 13: 'A', 14: 'H', 15: 'E' },
    draw: [
      wall(40, 110, 830, 480), gap(400, 584, 100, 12),
      walk([400, 463], [115, 463]), walk([500, 463], [775, 463]),
      `<path d="M350 112 v200 M550 112 v200" stroke="#111" stroke-width="4"/>`,
      room(358, 170, 84, 76, 'Main\nstaircase'), room(470, 114, 78, 66, 'F'), room(395, 265, 110, 46, 'Reception'),
      round(450, 415, 40, 'A'),
      room(232, 330, 112, 112, 'Gym'), room(110, 330, 112, 112, 'C'), room(110, 488, 170, 96, 'B'),
      room(556, 330, 150, 112, 'E'), room(556, 488, 180, 96, 'Dining hall'), room(712, 380, 58, 62, 'Lifts'),
      room(788, 398, 78, 130, 'H'),
      room(590, 160, 130, 100, 'G'), room(730, 160, 120, 100, 'Café'), room(110, 160, 130, 100, 'D'),
      text(200, 463, 'West corridor', 14), text(640, 463, 'East corridor', 14),
      entrance(450, 614),
    ],
  },
  10: {
    title: 'Ashwood Manor Estate',
    alt: 'Map of a country estate with the Main Gate at the bottom, the Manor House in the centre, a lake to the north, a stone bridge to the west and eight places marked A to H.',
    answers: { 11: 'C', 12: 'F', 13: 'H', 14: 'B', 15: 'E' },
    draw: [
      wall(30, 20, 840, 570), gap(400, 584, 100, 12),
      `<path d="M170 22 C 150 120, 185 210, 161 330 S 150 480, 168 588" fill="none" stroke="#d9e6ee" stroke-width="30"/>`,
      walk([450, 580], [450, 400]), walk([530, 340], [730, 340]), walk([370, 340], [60, 340]), walk([535, 170], [535, 140]),
      room(370, 300, 160, 80, 'Manor House'), room(360, 425, 62, 46, 'C'),
      text(450, 262, 'Courtyard', 15), room(330, 185, 84, 54, 'A'), room(490, 185, 84, 54, 'F'),
      round(775, 340, 52, 'H'),
      room(205, 285, 100, 110, 'B', 'dashed'),
      `<path d="M140 324 h44 M140 356 h44" stroke="#111" stroke-width="4"/>`, text(161, 268, 'Stone bridge', 14),
      room(42, 285, 84, 110, 'G', 'dashed'),
      water(450, 85, 120, 42, 'Lake'), room(588, 62, 64, 46, 'E'), room(248, 62, 64, 46, 'D'),
      north(820, 60), entrance(450, 614, 'Main Gate'),
    ],
  },
  19: {
    title: 'University library: ground floor',
    alt: 'Ground floor plan of a library with the main entrance at the bottom, the circulation desk on the left, a café on the right, central stairs and eight places marked A to H.',
    answers: { 11: 'G', 12: 'A', 13: 'D', 14: 'B', 15: 'F' },
    draw: [
      wall(170, 40, 560, 550), gap(400, 584, 100, 12),
      room(180, 490, 150, 64, 'Circulation\ndesk'), room(180, 395, 150, 64, 'G'), room(180, 250, 150, 64, 'C'), room(174, 44, 156, 110, 'A'),
      room(390, 300, 120, 84, 'Central\nstairs'), room(390, 210, 120, 64, 'D'), room(400, 56, 100, 56, 'H'),
      room(570, 490, 150, 64, 'F'), room(570, 395, 150, 64, 'Café'), room(570, 250, 150, 64, 'E'), room(570, 44, 156, 110, 'B'),
      entrance(450, 614),
    ],
  },
  20: {
    title: 'Community Garden',
    alt: 'Plan of a community garden with the main entrance at the south, a central fountain, paths to the west and east, berry bushes and eight places marked A to H.',
    answers: { 11: 'B', 12: 'C', 13: 'D', 14: 'F' },
    draw: [
      wall(40, 40, 820, 550), gap(400, 584, 100, 12),
      walk([450, 580], [450, 130]), walk([440, 550], [120, 550]), walk([460, 330], [800, 330], [800, 150]),
      round(450, 330, 38, 'Fountain'), room(500, 455, 170, 90, 'A'),
      room(355, 195, 66, 48, 'B'), room(480, 195, 66, 48, 'G'),
      room(772, 60, 72, 66, 'C'), room(740, 185, 116, 50, 'Berry\nbushes', 'dashed'),
      room(250, 455, 100, 72, 'E'), room(44, 455, 100, 72, 'D'), room(60, 60, 72, 66, 'H'),
      round(450, 90, 42, 'F'),
      north(815, 560), entrance(450, 614),
    ],
  },
  25: {
    title: 'Wellington Workspaces: ground floor',
    alt: 'Ground floor plan of an office building with the main entrance at the bottom, a reception desk with two doors behind it, corridors to the left and right, a back exit to a courtyard and eight places marked A to H.',
    answers: { 16: 'F', 17: 'D', 18: 'B', 19: 'C', 20: 'H' },
    draw: [
      wall(40, 200, 820, 390), gap(400, 584, 100, 12), gap(425, 194, 50, 12),
      walk([380, 452], [150, 452]), walk([520, 452], [845, 452]),
      room(390, 432, 120, 40, 'Reception'),
      room(374, 330, 72, 62, 'F'), room(454, 330, 72, 62, 'E'),
      room(575, 476, 115, 90, 'C'), room(700, 476, 115, 90, 'D'), room(660, 330, 130, 100, 'G'),
      room(200, 350, 90, 80, 'A'), room(44, 385, 90, 134, 'B'),
      text(250, 452, 'Corridor', 14), text(690, 452, 'Corridor', 14),
      text(450, 218, 'Back exit', 14), text(450, 150, 'Courtyard', 15), room(395, 50, 110, 66, 'H'),
      entrance(450, 614),
    ],
  },
  26: {
    title: 'Apex Laundry Facility',
    alt: "Floor plan of a laundry with the main entrance at the bottom, the manager's office on the left, standard washers in the centre, a staff break room on the right and eight places marked A to H.",
    answers: { 11: 'C', 12: 'D', 13: 'E', 14: 'A', 15: 'F' },
    draw: [
      wall(60, 40, 780, 550), gap(400, 584, 100, 12),
      room(64, 480, 150, 90, "Manager's\noffice"), room(222, 480, 100, 90, 'B'),
      room(360, 290, 180, 100, 'Standard\nwashers'), room(360, 170, 180, 100, 'E'), room(390, 50, 120, 60, 'G'),
      room(64, 270, 90, 140, 'D'), room(64, 60, 150, 120, 'A'),
      room(676, 430, 160, 90, 'Staff break\nroom'), room(676, 250, 160, 140, 'F'), room(676, 44, 160, 150, 'C'),
      room(560, 520, 80, 56, 'H'),
      entrance(450, 614),
    ],
  },
  29: {
    title: 'Silver Peak Park',
    alt: 'Map of an amusement park with the Main Gate at the bottom, a central fountain, rollercoasters to the west, a lake to the east, a carousel to the north and eight places marked A to H.',
    answers: { 11: 'C', 12: 'F', 13: 'A', 14: 'H', 15: 'E' },
    draw: [
      wall(30, 30, 840, 560), gap(400, 584, 100, 12),
      walk([450, 580], [450, 215]), walk([440, 340], [140, 340]), walk([460, 340], [690, 340]),
      round(450, 340, 40, 'Central\nfountain'),
      room(325, 515, 90, 56, 'C'), room(485, 515, 90, 56, 'G'), room(480, 415, 74, 50, 'F'),
      room(300, 255, 84, 56, 'A'), room(180, 255, 84, 56, 'B'), room(290, 370, 104, 56, 'Food court'),
      room(44, 280, 104, 120, 'Roller-\ncoasters', 'dashed'),
      water(810, 350, 52, 110, 'Lake'), room(690, 312, 66, 56, 'H'), room(700, 480, 74, 54, 'D'),
      round(450, 170, 44, 'Carousel'), room(405, 60, 90, 56, 'E'),
      entrance(450, 614, 'Main Gate'),
    ],
  },
  30: {
    title: 'Pine Valley Riding Centre',
    alt: 'Map of a riding centre with the main entrance at the bottom, the Main Arena, stables on the left, a paddock at the top and eight places marked A to H.',
    answers: { 11: 'F', 12: 'C', 13: 'A', 14: 'D', 15: 'G' },
    draw: [
      wall(40, 30, 820, 560), gap(650, 584, 100, 12),
      walk([700, 580], [700, 480], [100, 480]), walk([475, 480], [475, 190]),
      room(520, 270, 230, 160, 'Main Arena'), room(750, 380, 50, 50, 'G'),
      room(80, 240, 150, 180, 'Stables'), room(60, 110, 150, 90, 'A'), room(330, 90, 66, 50, 'B'),
      room(80, 508, 560, 62, 'C'), round(345, 335, 46, 'D'),
      room(520, 180, 72, 52, 'F'), room(510, 44, 330, 110, 'Paddock', 'dashed'),
      room(785, 215, 66, 66, 'H'), room(770, 500, 72, 66, 'E'),
      entrance(700, 614),
    ],
  },
  32: {
    title: 'Pine Ridge Centre',
    alt: 'Map of a countryside centre with the main entrance at the bottom, the reception building, a marsh on the left, a large lake in the middle, woodland gates at the top and eight places marked A to H.',
    answers: { 11: 'C', 12: 'A', 13: 'F', 14: 'D', 15: 'H' },
    draw: [
      wall(40, 40, 820, 550), gap(400, 584, 100, 12), gap(630, 34, 80, 12),
      walk([450, 580], [450, 520], [670, 520], [670, 60]), walk([670, 385], [760, 385]), walk([670, 240], [770, 240]),
      curve('M440 520 C 300 540, 230 470, 250 420 S 200 350, 170 330'),
      room(380, 420, 150, 70, 'Reception'), room(540, 425, 100, 62, 'C'),
      tree(305, 440), tree(285, 400), tree(312, 412),
      room(110, 290, 80, 60, 'A'), text(110, 220, 'Marsh\n~  ~  ~\n~  ~  ~', 16),
      round(795, 385, 44, 'F'), room(415, 335, 80, 54, 'D'), water(420, 235, 130, 62, 'Large lake'),
      room(215, 130, 74, 54, 'E'), room(765, 212, 80, 56, 'G'), room(330, 545, 62, 38, 'B'),
      room(560, 65, 82, 54, 'H'), text(670, 22, 'Woodland gates', 15),
      entrance(450, 614),
    ],
  },
  34: {
    title: 'Conference venue',
    alt: 'Plan of a conference venue with the main entrance at the south, a central foyer, corridors to the west, north and east, and eight places marked A to H.',
    answers: { 11: 'H', 12: 'C', 13: 'A', 14: 'F', 15: 'D' },
    draw: [
      wall(370, 270, 160, 320), wall(60, 320, 312, 60), wall(528, 320, 172, 60), wall(415, 50, 70, 222),
      gap(364, 324, 12, 52), gap(524, 324, 12, 52), gap(419, 264, 62, 12), gap(405, 584, 90, 12), gap(694, 324, 12, 52),
      text(450, 350, 'Central\nfoyer', 16),
      text(180, 350, 'West corridor', 14), text(612, 350, 'East corridor', 14), text(450, 160, 'North\ncorridor', 14),
      room(265, 382, 100, 72, 'B'), room(130, 382, 125, 72, 'C'), room(265, 246, 100, 72, 'D'),
      room(262, 490, 106, 90, 'A'),
      room(487, 70, 170, 120, 'F'), room(243, 70, 170, 120, 'E'), room(560, 246, 120, 72, 'G'),
      room(700, 265, 160, 170, 'H'),
      entrance(450, 614),
    ],
  },
  35: {
    title: 'Warehouse layout',
    alt: "Plan of a warehouse with the main entrance at the bottom, a central aisle, the manager's office, a fenced area for high-value goods, rear exit doors in the middle of the back wall and eight places marked A to H.",
    answers: { 16: 'A', 17: 'C', 18: 'E', 19: 'F', 20: 'H' },
    draw: [
      wall(100, 50, 700, 540), gap(400, 584, 100, 12), gap(410, 44, 80, 12),
      text(450, 330, 'Central\naisle', 14),
      room(210, 480, 190, 80, "Manager's office"), room(210, 370, 190, 90, 'A'), room(210, 240, 190, 90, 'B'),
      room(500, 495, 190, 65, 'D'), room(500, 370, 190, 100, 'High-value\ngoods', 'dashed'), room(500, 255, 190, 90, 'C'),
      room(104, 54, 100, 90, 'E'), room(250, 54, 130, 66, 'F'), room(520, 54, 130, 66, 'G'), room(696, 54, 100, 90, 'H'),
      text(450, 30, 'Rear exit doors', 15),
      entrance(450, 614),
    ],
  },
};

export const svg = (id) => {
  const m = MAPS[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(m.title)}" font-family="Arial, Helvetica, sans-serif" fill="#111"><rect width="${W}" height="${H}" fill="#fff"/>${m.draw.join('')}</svg>\n`;
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let stale = 0;
  for (const id of Object.keys(MAPS)) {
    const letters = [...svg(id).matchAll(/font-weight="700"[^>]*>([A-H])</g)].map((x) => x[1]).sort().join('');
    if (letters !== 'ABCDEFGH') throw new Error(`Map ${id} must show A to H once each, has ${letters}`);
    const file = path.join(OUT_DIR, `mock-${id}.svg`);
    if (check) {
      if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== svg(id)) { console.error(`out of date: ${file}`); stale++; }
    } else fs.writeFileSync(file, svg(id));
  }
  if (stale) process.exit(1);
  console.log(`${Object.keys(MAPS).length} maps ${check ? 'up to date' : 'written'}`);
}
