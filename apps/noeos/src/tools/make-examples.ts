// Two plug-ins that are ready to use and easy to take apart. They use only what every plug-in can use.
export type Example = { id: string; name: string; what: string; code: string };

const circle = String.raw`<style>
  .row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
  svg { display: block; width: 100%; max-width: 400px; margin: 4px auto 12px; touch-action: none; cursor: grab; }
  svg:active { cursor: grabbing; }
  .big { font-size: 20px; font-weight: 570; letter-spacing: -.03em; min-height: 60px; margin: 0; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px; margin: 0 0 12px; }
  dt { color: var(--soft); font-size: 14px; } dd { margin: 0; font-size: 19px; font-weight: 570; }
  #told { min-height: 48px; margin: 0; flex: 1 1 200px; }
</style>
<p class="big" id="ask"></p>
<svg viewBox="-128 -128 256 256">
  <circle r="110" fill="var(--sheet)" stroke="var(--line)" stroke-width="2" />
  <path d="M-126 0H126M0 -126V126" stroke="var(--soft)" fill="none" />
  <g id="ticks"></g>
  <path id="cos" stroke="var(--warm)" stroke-width="6" stroke-linecap="round" />
  <path id="sin" stroke="var(--aqua)" stroke-width="6" stroke-linecap="round" />
  <path id="arm" stroke="var(--ink)" stroke-width="2.5" />
  <circle id="dot" r="12" fill="var(--ink)" tabindex="0" role="slider" aria-label="Angle in degrees" aria-valuemin="0" aria-valuemax="345" />
</svg>
<dl id="facts">
  <div><dt>Angle</dt><dd id="deg"></dd></div>
  <div><dt>In radians</dt><dd id="rad"></dd></div>
  <div><dt>cos, across</dt><dd id="c"></dd></div>
  <div><dt>sin, up</dt><dd id="s"></dd></div>
</dl>
<div class="row"><p id="told" aria-live="polite"></p><button class="pale" id="mode"></button><button id="go"></button></div>

<script>
  const $ = (id) => document.getElementById(id), R = 110;
  // What was missed comes back more often, and is remembered between visits.
  const saved = noeos.data && noeos.data.missed ? noeos.data : { missed: {}, right: 0, tried: 0 };
  const ANGLES = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  let angle = 30, asked = null, done = false, last = null;

  const name = (v) => { const a = Math.abs(v), w = a < .01 ? '0' : Math.abs(a - .5) < .01 ? '1/2' : Math.abs(a - .7071) < .01 ? '√2/2' : Math.abs(a - .866) < .01 ? '√3/2' : a > .99 ? '1' : a.toFixed(3); return (v < -.001 ? '−' : '') + w; };
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const radians = (d) => { if (!d) return '0'; const g = gcd(d, 180), top = d / g, low = 180 / g; return (top === 1 ? '' : top) + 'π' + (low === 1 ? '' : '/' + low); };
  const sin = (d) => Math.sin(d * Math.PI / 180), cos = (d) => Math.cos(d * Math.PI / 180);

  $('ticks').innerHTML = ANGLES.map((d) => '<circle r="3" fill="var(--soft)" cx="' + R * cos(d) + '" cy="' + -R * sin(d) + '"/>').join('');

  function draw() {
    const x = R * cos(angle), y = -R * sin(angle);
    $('arm').setAttribute('d', 'M0 0L' + x + ' ' + y);
    $('cos').setAttribute('d', 'M0 0H' + x);
    $('sin').setAttribute('d', 'M' + x + ' 0V' + y);
    $('dot').setAttribute('cx', x); $('dot').setAttribute('cy', y);
    // The numbers stay hidden while a question is open: reading them off would answer it.
    const show = asked === null || done;
    $('dot').setAttribute('aria-valuenow', angle);
    $('deg').textContent = show ? angle + '°' : '?';
    $('rad').textContent = show ? radians(angle) : '?';
    $('c').textContent = show ? name(cos(angle)) : '?';
    $('s').textContent = show ? name(sin(angle)) : '?';
  }
  function ask() {
    const bag = ANGLES.filter((d) => d !== last).flatMap((d) => Array(1 + 3 * (saved.missed[d] || 0)).fill(d));
    const d = last = bag[Math.floor(Math.random() * bag.length)];
    asked = d; done = false; angle = (d + 180) % 360;
    $('ask').textContent = Math.random() < .35 ? 'Turn the arm to ' + radians(d) + ' radians'
      : 'Turn the arm to where cos is ' + name(cos(d)) + ' and sin is ' + name(sin(d));
    $('told').textContent = ''; $('go').textContent = 'Check'; $('mode').hidden = false; draw();
  }
  function look() {
    asked = null; done = false; $('ask').textContent = 'Turn the arm and watch the two lengths';
    $('told').textContent = ''; $('go').textContent = 'Ask me'; $('mode').textContent = 'Only look'; $('mode').hidden = true; draw();
  }
  function check() {
    const right = angle === asked, near = (a, b) => Math.abs(a - b) < .01;
    done = true; saved.tried++;
    if (right) { saved.right++; if (saved.missed[asked]) saved.missed[asked]--; }
    else saved.missed[asked] = Math.min(4, (saved.missed[asked] || 0) + 1);
    noeos.save(saved);
    noeos.proof({ right, kind: 'use', said: $('ask').textContent + ': ' + angle + '°' });
    const why = near(cos(angle), sin(asked)) && near(sin(angle), cos(asked)) ? 'You swapped them: cos goes across, sin goes up.'
      : near(cos(angle), cos(asked)) ? 'The cos is right. The sin has the wrong sign.'
      : near(sin(angle), sin(asked)) ? 'The sin is right. The cos has the wrong sign.' : 'Not there.';
    $('told').textContent = right ? 'Right. ' + saved.right + ' of ' + saved.tried + ' so far.' : why + ' You were at ' + angle + '°, and it is ' + asked + '°.';
    if (!right) angle = asked;
    $('go').textContent = 'Another'; draw();
  }
  $('go').onclick = () => { if (asked === null || done) ask(); else check(); };
  $('mode').onclick = look;

  const svg = document.querySelector('svg');
  const turn = (e) => {
    if (done) return;
    const b = svg.getBoundingClientRect();
    const d = Math.atan2(b.top + b.height / 2 - e.clientY, e.clientX - b.left - b.width / 2) * 180 / Math.PI;
    angle = (Math.round(d / 15) * 15 + 360) % 360; draw();
  };
  svg.onpointerdown = (e) => { svg.setPointerCapture(e.pointerId); turn(e); };
  svg.onpointermove = (e) => { if (e.buttons) turn(e); };
  $('dot').onkeydown = (e) => {
    const by = { ArrowUp: 15, ArrowRight: 15, ArrowDown: -15, ArrowLeft: -15 }[e.key];
    if (by && !done) { e.preventDefault(); angle = (angle + by + 360) % 360; draw(); }
    else if (e.key === 'Enter') $('go').click();
  };
  look();
</script>`;

const truth = String.raw`<style>
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  label { display: block; color: var(--soft); font-size: 15px; margin-bottom: 6px; }
  #text { width: 100%; font-size: 19px; }
  .signs { margin: 8px 0 14px; } .signs button { min-width: 44px; padding: 0 12px; border-radius: 11px; }
  .wide { overflow-x: auto; padding: 0 3px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 4px 6px; text-align: center; border-bottom: 1px solid var(--line); height: 52px; }
  th { font-weight: 570; } th:last-child, td:last-child { text-align: left; width: 50%; }
  td button { min-width: 68px; padding: 0 12px; } td span { margin-left: 8px; }
  #told { min-height: 48px; margin: 12px 0; }
</style>
<label for="text">A statement with p, q and r</label>
<input id="text" autocomplete="off" autocapitalize="off" spellcheck="false">
<div class="row signs" id="signs" role="group" aria-label="Signs"></div>
<div class="wide"><table><thead id="head"></thead><tbody id="body"></tbody></table></div>
<p id="told" aria-live="polite"></p>
<div class="row"><button id="check">Check</button><button class="pale" id="new">Give me one</button></div>

<script>
  const $ = (id) => document.getElementById(id);
  const SIGNS = [['¬', 'not'], ['∧', 'and'], ['∨', 'or'], ['→', 'if, then'], ['↔', 'the same as'], ['( )', 'brackets']];
  let rows = [], letters = [], said = [], judged = false, counted = '';

  // Reads the statement and gives back a function, or null. The strongest sign is ¬, then ∧, ∨, → and ↔.
  function read(text) {
    const s = text.toLowerCase().replace(/<->|<=>/g, '↔').replace(/->|=>/g, '→').replace(/\bnot\b|!|~/g, '¬')
      .replace(/\band\b|&&?/g, '∧').replace(/\bor\b|\|\|?/g, '∨');
    const t = s.match(/[pqr]|[¬∧∨→↔()]/g) || []; let i = 0;
    if (!t.length || t.join('') !== s.replace(/\s+/g, '')) return null;
    const one = () => {
      const x = t[i++];
      if (x === '¬') { const a = one(); return (v) => !a(v); }
      if (x === '(') { const a = same(); if (t[i++] !== ')') throw 0; return a; }
      if (!/^[pqr]$/.test(x || '')) throw 0;
      return (v) => v[x];
    };
    const chain = (sign, under, join) => () => { let a = under(); while (t[i] === sign) { i++; const l = a, r = under(); a = (v) => join(l(v), r(v)); } return a; };
    const and = chain('∧', one, (a, b) => a && b), or = chain('∨', and, (a, b) => a || b);
    // An arrow takes everything to its right: p → q → r means p → (q → r).
    const then = () => { const a = or(); if (t[i] !== '→') return a; i++; const b = then(); return (v) => !a(v) || b(v); };
    const same = chain('↔', then, (a, b) => a === b);
    try { const f = same(); return i === t.length ? { f, letters: [...new Set(t.filter((x) => /[pqr]/.test(x)))].sort() } : null; } catch { return null; }
  }
  function build() {
    const got = read($('text').value); judged = false; $('check').disabled = !got;
    $('told').textContent = got ? 'When is it true? Press to choose, and again to change.' : 'I can’t read this yet. Try p → q, or p and not q.';
    if (!got) { $('head').innerHTML = $('body').innerHTML = ''; return; }
    letters = got.letters; const n = 2 ** letters.length;
    rows = Array.from({ length: n }, (_, i) => { const v = {}; letters.forEach((l, k) => { v[l] = !(i >> (letters.length - 1 - k) & 1); }); return { v, right: got.f(v) }; });
    said = rows.map(() => null);
    $('head').innerHTML = '<tr>' + letters.map((l) => '<th scope="col">' + l + '</th>').join('') + '<th scope="col">Whole statement</th></tr>';
    draw();
  }
  function draw() {
    $('body').innerHTML = rows.map((r, i) => {
      const word = said[i] === null ? 'Choose' : said[i] ? 'true' : 'false', cells = letters.map((l) => '<td>' + (r.v[l] ? 'true' : 'false') + '</td>').join('');
      const mark = judged ? '<span>' + (said[i] === r.right ? 'right' : 'wrong') + '</span>' : '';
      return '<tr>' + cells + '<td><button class="' + (said[i] === null ? 'pale' : '') + '" data-i="' + i + '" aria-label="Row ' + (i + 1) + ', ' + word + '">' + word + '</button>' + mark + '</td></tr>';
    }).join('');
  }
  $('body').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const i = +b.dataset.i; said[i] = said[i] === null ? true : !said[i];
    if (judged) { judged = false; $('told').textContent = ''; }
    draw(); $('body').querySelectorAll('button')[i].focus();
  };
  $('check').onclick = () => {
    if (said.includes(null)) { $('told').textContent = 'Fill every row first.'; return; }
    judged = true; draw();
    const wrong = rows.filter((r, i) => said[i] !== r.right).length, text = $('text').value.trim();
    const arrow = /→|->|=>/.test(text) ? ' Remember: “if p, then q” is false only when p is true and q is false.' : '';
    $('told').textContent = wrong ? wrong + (wrong === 1 ? ' row isn’t' : ' rows aren’t') + ' right yet.' + arrow
      : rows.every((r) => r.right) ? 'All right. It is true whatever the letters are: a tautology.'
      : rows.every((r) => !r.right) ? 'All right. It can never be true: a contradiction.' : 'All right. It depends on the letters.';
    const key = text + said.join();
    if (key !== counted) { counted = key; noeos.proof({ right: !wrong, kind: 'use', said: text }); }
  };
  $('signs').innerHTML = SIGNS.map(([c, w]) => '<button class="pale" data-c="' + c + '" aria-label="' + w + '" title="' + w + '">' + c + '</button>').join('');
  $('signs').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const t = $('text'), a = t.selectionStart, z = t.selectionEnd, c = b.dataset.c, mid = t.value.slice(a, z);
    const put = c === '¬' ? '¬' + mid : c === '( )' ? '(' + mid + ')' : ' ' + c + ' ';
    t.value = t.value.slice(0, a) + put + t.value.slice(z); t.focus();
    const at = a + put.length - (c === '( )' && !mid ? 1 : 0); t.setSelectionRange(at, at); t.dispatchEvent(new Event('input'));
  };
  $('text').oninput = () => { build(); noeos.save({ text: $('text').value }); };
  $('new').onclick = () => {
    const pick = (l) => l[Math.floor(Math.random() * l.length)], atom = () => (Math.random() < .35 ? '¬' : '') + pick(['p', 'q', 'r']);
    const pair = () => atom() + ' ' + pick(['∧', '∨', '→']) + ' ' + atom();
    let s;
    do s = pick([pair, () => '(' + pair() + ') ' + pick(['→', '∧', '∨', '↔']) + ' ' + atom(), () => '¬(' + pair() + ') ↔ (' + pair() + ')'])();
    while (new Set(s.match(/[pqr]/g)).size < 2);
    $('text').value = s; build(); noeos.save({ text: s });
  };
  $('text').value = noeos.data && typeof noeos.data.text === 'string' ? noeos.data.text : 'p → (q ∨ ¬p)';
  build();
</script>`;

export const examples = (): Example[] => [
  { id: 'circle', name: 'Unit circle', what: 'Turn the arm, see sin and cos as lengths, then find angles by yourself', code: circle },
  { id: 'truth', name: 'Truth table', what: 'Type a statement with p, q and r, and fill in when it is true', code: truth },
];
