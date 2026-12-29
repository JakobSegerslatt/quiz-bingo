const KEY = 'quiz-bingo';
const $ = (id) => document.getElementById(id);

let state = load();

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

function remaining() {
  const out = [];
  for (let n = state.min; n <= state.max; n++) if (!state.drawn.includes(n)) out.push(n);
  return out;
}

function show(view) {
  $('setup').hidden = view !== 'setup';
  $('game').hidden = view !== 'game';
  $('history-bar').hidden = view !== 'game';
  $('resume').hidden = !state;
  if (view === 'game') render();
}

function render() {
  const left = remaining();
  const last = state.drawn.at(-1);
  $('range').textContent = `${state.min}–${state.max}`;
  $('current').textContent = last ?? '';
  $('roll').disabled = !left.length;
  $('roll').textContent = left.length ? 'Roll the tombola' : 'All numbers drawn';
  $('count').textContent = `${state.drawn.length} / ${state.max - state.min + 1}`;
  $('history').innerHTML = state.drawn.map((n) => `<li>${n}</li>`).join('');
  $('history').scrollLeft = $('history').scrollWidth;
}

$('setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const min = +e.target.min.value;
  const max = +e.target.max.value;
  if (max <= min) return alert('"To" must be greater than "From"');
  state = { min, max, drawn: [] };
  save();
  show('game');
});

$('resume').addEventListener('click', () => show('game'));

$('new').addEventListener('click', () => show('setup'));

$('roll').addEventListener('click', () => {
  const left = remaining();
  $('roll').disabled = true;
  $('current').classList.remove('pop');
  $('current').textContent = '';
  $('drum').classList.add('spinning');
  setTimeout(() => {
    $('drum').classList.remove('spinning');
    state.drawn.push(left[Math.floor(Math.random() * left.length)]);
    save();
    render();
    $('current').classList.add('pop');
  }, 1800);
});

show(state ? 'game' : 'setup');
