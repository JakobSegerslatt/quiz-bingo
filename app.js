import { cardsPdf } from './cards.js';
import { createFireworks } from './fireworks.js';
import { createTombola } from './tombola.js';

const KEY = 'quiz-bingo';
const STRIPES = ['gold', 'tangerine', 'pink', 'violet'];
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const tombola = createTombola($('tombola'));
const fireworks = createFireworks($('fireworks'));

let phase = 'setup'; // setup | ready | rolling | finished
let game = load();
let stage;
let roll;

const total = () => game.max - game.min + 1;

function undrawn() {
  const drawn = new Set(game.drawn);
  return Array.from({ length: total() }, (_, i) => game.min + i).filter((n) => !drawn.has(n));
}

function isGame(g) {
  return Number.isInteger(g?.min) && Number.isInteger(g.max) && g.min < g.max && g.max - g.min < 10000
    && Array.isArray(g.drawn) && new Set(g.drawn).size === g.drawn.length
    && g.drawn.every((n) => Number.isInteger(n) && n >= g.min && n <= g.max);
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return isGame(saved) ? saved : null;
  } catch { return null; }
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(game)); } catch { /* play on without a save */ }
}

/* Stage geometry. The stripes run in from the left as a shelf, drop over a crest and cradle the big ball. */

function measure() {
  // Not innerWidth: after a rotation, mobile browsers stretch it to fit the old layout.
  const { clientWidth: w, clientHeight: h } = document.body;
  const setup = phase === 'setup';
  if (w >= h) {
    const u = Math.min(w / 1366, h / 768);
    const rack = 150 * u;
    const stripe = (setup ? 32 : 28) * u;
    const band = stripe * STRIPES.length;
    const bowl = (setup ? 232 : 196) * u;
    const cx = setup ? w * 0.7 : w * 0.675;
    const cy = (setup ? h : h - rack) - band - bowl;
    const shelf = setup ? h - 296 * u : h - rack - 246 * u;
    return { w, h, u, rack, stripe, band, bowl, cx, cy, shelf, crest: band + 20 * u, cage: 152 * u, cageX: w * 0.26, cageY: shelf - 190 * u, ball: 29 * u, slot: 28 };
  }
  const u = Math.min(w / 390, h / 844);
  const rack = 176 * u;
  const stripe = 11 * u;
  const band = stripe * STRIPES.length;
  const crest = band + 4 * u;
  const bowl = (setup ? 148 : 98) * u;
  const cx = setup ? w / 2 : w - bowl - 20 * u;
  const cy = h - (setup ? 164 * u : rack + 96 * u) - band - bowl;
  const shelf = setup ? 262 * u : h - rack - 430 * u;
  return { w, h, u, rack, stripe, band, bowl, cx, cy, shelf, crest, cage: 74 * u, cageX: 80 * u, cageY: shelf - 94 * u, ball: 23 * u, slot: 23 };
}

/** The track at `depth` px below its running surface. Negative depth is where a ball's centre travels. */
function track(depth, fromX) {
  const { cx, cy, bowl, shelf, crest } = stage;
  const reach = crest + bowl;
  const drop = Math.max(0, shelf + crest - cy);
  const dx = Math.sqrt(reach ** 2 - drop ** 2);
  const x0 = cx - dx;
  const y0 = shelf + crest;
  const outer = crest - depth;
  const inner = bowl + depth;
  return `M${fromX} ${shelf + depth}H${x0}`
    + `A${outer} ${outer} 0 0 1 ${x0 + (dx / reach) * outer} ${y0 - (drop / reach) * outer}`
    + `L${cx - (dx / reach) * inner} ${cy + (drop / reach) * inner}`
    + `A${inner} ${inner} 0 0 0 ${cx} ${cy + inner}`
    + `A${inner} ${inner} 0 0 0 ${cx + inner} ${cy}V-60`;
}

function layout() {
  stage = measure();
  for (const [name, value] of Object.entries(stage)) document.body.style.setProperty(`--${name}`, `${value}px`);
  STRIPES.forEach((_, i) => $('stripes').children[i].setAttribute('d', track((i + 0.5) * stage.stripe, -60)));
  tombola.resize(stage.cage, stage.shelf - stage.cageY);
  if (phase !== 'setup') fitRack();
}

function drawStripes() {
  $('stripes').innerHTML = STRIPES.map((name, i) =>
    `<path pathLength="1" style="stroke:var(--${name});animation-delay:${i * 70}ms"/>`).join('');
}

/* Largest ball size that shows every drawn number at once. */
function fitRack() {
  const list = $('history');
  const { clientWidth: w, clientHeight: h } = list;
  const fits = (size) => Math.floor(w / size) * Math.floor(h / size) >= game.drawn.length;
  let size = Math.min(h, Math.floor(84 * stage.u));
  while (size > stage.slot && !fits(size)) size--;
  list.style.setProperty('--size', `${size}px`);
  list.classList.toggle('scrolls', !fits(size));
  list.scrollTop = list.scrollHeight;
}

/* Rendering */

function go(next) {
  const changedScreen = (next === 'setup') !== (phase === 'setup') || !stage;
  phase = next;
  document.body.dataset.phase = phase;
  $('setup').hidden = phase !== 'setup';
  $('game').hidden = phase === 'setup';
  if (changedScreen) {
    drawStripes();
    layout();
  }
  if (phase === 'setup') renderSetup();
  else renderGame();
  keepAwake();
}

function renderSetup() {
  $('resume').hidden = !game;
  $('saved-text').hidden = !game;
  if (game) $('saved-text').textContent = `Numbers ${game.min} to ${game.max}, ${game.drawn.length} drawn. Start replaces this game.`;
}

function renderGame() {
  const { min, max, drawn } = game;
  $('roll').textContent = phase === 'finished' ? `All ${total()} numbers are drawn` : 'Roll the tombola';
  $('roll').setAttribute('aria-disabled', phase !== 'ready');
  $('range').textContent = `${min} to ${max}`;
  $('range').hidden = drawn.length > 0 || phase === 'rolling';
  $('count').textContent = `${drawn.length} of ${total()} drawn`;
  $('history').innerHTML = drawn.map((n) => `<li style="--digits:${String(n).length}">${n}</li>`).join('');
  fitRack();
  if (phase !== 'rolling') showBall(drawn.at(-1));
}

function showBall(n) {
  const ball = $('ball');
  ball.hidden = n === undefined;
  ball.textContent = n ?? '';
  ball.style.setProperty('--digits', String(n).length);
  ball.style.transform = '';
}

/* The roll */

/** Calls draw(0..1) every frame. Never settles once the roll is aborted, so nothing after it runs. */
function tween(ms, signal, draw) {
  return new Promise((done) => {
    draw(0); // Before the next paint, or the ball flashes at its resting place.
    const start = performance.now();
    requestAnimationFrame(function frame(now) {
      if (signal.aborted) return;
      const t = Math.min(Math.max(0, now - start) / ms, 1);
      draw(t);
      if (t < 1) requestAnimationFrame(frame);
      else done();
    });
  });
}

/** Rolls a ball under gravity along the path and returns its position each 1/120 s, as fractions of the path. */
function simulateRoll(path) {
  const length = path.getTotalLength();
  const bottom = stage.cy + stage.bowl;
  const g = 2300 * stage.u;
  const at = (s) => path.getPointAtLength(s);
  const frames = [];
  let s = 0;
  let v = 720 * stage.u;
  while (frames.length < 150) {
    const slope = (at(s + 1).y - at(s - 1).y) / 2;
    v += (g * slope - 0.8 * v) / 120;
    s += v / 120;
    frames.push(s / length);
    if (v < 0 && at(s).y > bottom - stage.bowl * 0.25) break;
  }
  return frames;
}

async function animateRoll(number, signal) {
  const ball = $('ball');
  const place = (x, y, r, turn = 0) => {
    ball.style.transform = `translate(${x - stage.cx}px, ${y - stage.cy}px) rotate(${turn}rad) scale(${r / stage.bowl})`;
  };
  if (!ball.hidden) {
    tween(260, signal, (t) => { ball.style.transform = `scale(${1 - t * t})`; }).then(() => { ball.hidden = true; });
  }
  await tombola.spin(1.65);
  if (signal.aborted) return new Promise(() => {});

  const from = tombola.take(number);
  const small = () => stage.ball;
  showBall(number);
  await tween(230, signal, (t) => {
    const { cage, cageX, cageY, shelf } = stage;
    const r0 = tombola.ballRadius * cage;
    place(cageX + from.x * cage * (1 - t), cageY + from.y * cage + (shelf - small() - cageY - from.y * cage) * t * t, r0 + (small() - r0) * t);
  });

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', track(-small(), stage.cageX));
  const frames = simulateRoll(path);
  const point = (f) => path.getPointAtLength(f * path.getTotalLength());
  let end;
  await tween((frames.length / 120) * 1000, signal, (t) => {
    const f = frames[Math.round(t * (frames.length - 1))];
    end = point(f);
    place(end.x, end.y, small(), (f * path.getTotalLength()) / small());
  });

  const turn = (frames.at(-1) * path.getTotalLength() / small()) % (2 * Math.PI);
  await tween(380, signal, (t) => {
    const k = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
    place(end.x + (stage.cx - end.x) * k, end.y + (stage.cy - end.y) * k, small() + (stage.bowl - small()) * k, turn * (1 - t));
  });
}

async function rollTombola() {
  if (phase !== 'ready') return;
  roll = new AbortController();
  const { signal } = roll;
  const pool = undrawn();
  const number = pool[Math.floor(Math.random() * pool.length)];
  go('rolling');
  // The pause without motion keeps a double click from drawing twice.
  await (calm.matches ? tween(450, signal, () => {}) : animateRoll(number, signal));

  game.drawn.push(number);
  save();
  tombola.sync(undrawn(), total(), !calm.matches);
  go(game.drawn.length === total() ? 'finished' : 'ready');
  $('announce').textContent = phase === 'finished' ? `${number}. All ${total()} numbers are drawn.` : `${number}`;
  if (calm.matches) return;
  fireworks.launch(stage);
  dropIntoRack();
}

function dropIntoRack() {
  const slot = $('history').lastElementChild;
  const box = slot.getBoundingClientRect();
  const dx = stage.cx - box.x - box.width / 2;
  const dy = stage.cy + stage.bowl * 0.8 - box.y - box.height / 2;
  slot.animate([
    { transform: `translate(${dx}px, ${dy}px)`, easing: 'cubic-bezier(.5, 0, .7, 1)' },
    { transform: 'none' },
  ], 420);
}

/* Moving between screens */

function play() {
  $('announce').textContent = '';
  go(game.drawn.length === total() ? 'finished' : 'ready');
  tombola.sync(undrawn(), total(), !calm.matches);
  $('roll').focus({ preventScroll: true });
}

const valid = (n) => Number.isInteger(n) && n >= 1 && n <= 999;

function problem(min, max) {
  if (!valid(min) || !valid(max)) return 'Use whole numbers from 1 to 999.';
  if (max <= min) return 'To must be greater than From.';
  return '';
}

$('setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const fields = e.target.elements;
  const min = fields.min.valueAsNumber;
  const max = fields.max.valueAsNumber;
  const message = problem(min, max);
  $('error').textContent = message;
  if (message) return (valid(min) ? fields.max : fields.min).focus();
  game = { min, max, drawn: [] };
  save();
  play();
});
$('setup-form').addEventListener('input', () => { $('error').textContent = ''; });
$('resume').addEventListener('click', play);
$('roll').addEventListener('click', rollTombola);
$('new').addEventListener('click', () => {
  roll?.abort();
  tombola.stop();
  fireworks.stop();
  go('setup');
});

/* Casting from a phone: fill the screen, turn it sideways and keep it awake */

let wakeLock;

async function keepAwake() {
  const wanted = () => phase !== 'setup' && document.visibilityState === 'visible';
  if (!wanted()) {
    wakeLock?.release();
    wakeLock = null;
  } else if (!wakeLock) {
    // Set before the await so that overlapping calls ask only once.
    wakeLock = { release() {} };
    wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
    if (!wanted()) keepAwake();
  }
}

async function toggleFullscreen() {
  $('roll').focus({ preventScroll: true });
  if (document.fullscreenElement) return document.exitFullscreen();
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch { /* laptops cannot lock the orientation */ }
}

$('fullscreen').hidden = !document.fullscreenEnabled;
$('fullscreen').addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
document.addEventListener('visibilitychange', keepAwake);

/* Bingo cards */

const MAX_PLAYERS = 200;
const cardsHint = 'Numbers 1 to 25, one card per A4 page.';

$('open-cards').addEventListener('click', () => {
  $('cards-status').textContent = cardsHint;
  $('cards').showModal();
  $('cards-form').elements.players.select();
});
$('close-cards').addEventListener('click', () => $('cards').close());
$('cards').addEventListener('click', (e) => { if (e.target === $('cards')) $('cards').close(); });
$('cards-form').addEventListener('input', () => { $('cards-status').textContent = cardsHint; });
$('cards-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const field = e.target.elements.players;
  const players = field.valueAsNumber;
  if (!Number.isInteger(players) || players < 1 || players > MAX_PLAYERS) {
    $('cards-status').textContent = `Use a whole number from 1 to ${MAX_PLAYERS}.`;
    return field.focus();
  }
  try {
    const url = URL.createObjectURL(await cardsPdf(players));
    Object.assign(document.createElement('a'), { href: url, download: 'bingo-cards.pdf' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('cards-status').textContent = `Downloaded ${players} ${players === 1 ? 'card' : 'cards'}.`;
  } catch {
    $('cards-status').textContent = 'The PDF could not be made. Check the connection and try again.';
  }
});

document.addEventListener('keydown', (e) => {
  if (phase === 'setup' || (e.key !== ' ' && e.key !== 'Enter')) return;
  if (e.repeat) e.preventDefault();
  else if (e.target === document.body) {
    e.preventDefault();
    rollTombola();
  }
});
addEventListener('resize', layout);

go('setup');
document.fonts.load('20px Caprasimo').then(layout);
