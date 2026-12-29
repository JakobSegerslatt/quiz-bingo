const COLORS = ['gold', 'pink', 'champagne', 'tangerine'];
const BURSTS = [-140, -65, -105, -165, -40, -125, -85]; // degrees around the big ball
const RAYS = 16;
const LIFE = 1100;
const css = getComputedStyle(document.documentElement);
const color = (i) => css.getPropertyValue(`--${COLORS[i % COLORS.length]}`);
const random = (from, to) => from + Math.random() * (to - from);

function burst(degrees, i, { w, h, cx, cy, bowl }) {
  const angle = ((degrees + random(-8, 8)) * Math.PI) / 180;
  const size = bowl * random(0.6, 1);
  const away = bowl * random(1.3, 1.8);
  const keep = (v, max) => Math.min(max - size * 0.6, Math.max(size * 0.6, v));
  const x = keep(cx + Math.cos(angle) * away, w);
  const y = keep(cy + Math.sin(angle) * away, h);
  const turn = Math.random();
  const stroke = color(i);
  return {
    delay: i * 190,
    draw(ctx, t) {
      const head = 1 - (1 - t) ** 3;
      const tail = t ** 1.6;
      const fall = size * 0.18 * t * t;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = size * 0.07 * (1 - t) ** 0.6;
      ctx.beginPath();
      for (let k = 0; k < RAYS; k++) {
        const a = turn + (k * 2 * Math.PI) / RAYS;
        const reach = size * (k % 2 ? 0.62 : 1);
        ctx.moveTo(x + Math.cos(a) * reach * tail, y + Math.sin(a) * reach * tail + fall);
        ctx.lineTo(x + Math.cos(a) * reach * head, y + Math.sin(a) * reach * head + fall);
      }
      ctx.stroke();
    },
  };
}

export function createFireworks(canvas) {
  const ctx = canvas.getContext('2d');
  let frame = 0;

  function stop() {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function launch(stage) {
    stop();
    canvas.width = stage.w * devicePixelRatio;
    canvas.height = stage.h * devicePixelRatio;
    ctx.scale(devicePixelRatio, devicePixelRatio);
    ctx.lineCap = 'round';

    let bursts = BURSTS.map((degrees, i) => burst(degrees, i, stage));
    const start = performance.now();
    frame = requestAnimationFrame(function tick(now) {
      ctx.clearRect(0, 0, stage.w, stage.h);
      const age = (b) => (now - start - b.delay) / LIFE;
      bursts = bursts.filter((b) => age(b) < 1);
      for (const b of bursts) if (age(b) > 0) b.draw(ctx, age(b));
      if (bursts.length) frame = requestAnimationFrame(tick);
    });
  }

  return { launch, stop };
}
