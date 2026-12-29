// Physics runs in cage units: the cage has radius 1 and is centred on the origin.
const CAP = 75;
const GRAVITY = 45;
const STEP = 1 / 240;
const PASSES = 4;
const INNER = 0.93;
const PADDLES = 4;
const PADDLE_FROM = 0.68;
const PADDLE_WIDTH = 0.03;
const TURNS = 2;
const PARKED = -0.6;
const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(`--${name}`);

export function createTombola(canvas) {
  const ctx = canvas.getContext('2d');
  let balls = [];
  let r = 0.1;
  let scale = 1;
  let floor = 1.3;
  let angle = PARKED;
  let omega = 0;
  let spin = null;
  let frame = 0;
  let last = 0;
  let calm = 0;
  let awake = 0;

  function bounce(b, nx, ny, depth, wallX, wallY, grip) {
    b.x += nx * depth;
    b.y += ny * depth;
    const rx = b.vx - wallX;
    const ry = b.vy - wallY;
    const vn = rx * nx + ry * ny;
    if (vn >= 0) return;
    const slip = -rx * ny + ry * nx;
    b.vx -= 1.35 * vn * nx - grip * slip * ny;
    b.vy -= 1.35 * vn * ny + grip * slip * nx;
  }

  function separate() {
    for (let i = 0; i < balls.length; i++) {
      const p = balls[i];
      for (let j = i + 1; j < balls.length; j++) {
        const q = balls[j];
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const overlap = 2 * r - d;
        if (overlap <= 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        p.x -= nx * overlap / 2;
        p.y -= ny * overlap / 2;
        q.x += nx * overlap / 2;
        q.y += ny * overlap / 2;
        const vn = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (vn >= 0) continue;
        p.vx += 0.6 * vn * nx;
        p.vy += 0.6 * vn * ny;
        q.vx -= 0.6 * vn * nx;
        q.vy -= 0.6 * vn * ny;
      }
    }
  }

  function step() {
    angle += omega * STEP;
    for (const b of balls) {
      b.vy += GRAVITY * STEP;
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
      b.a += (b.vx / r) * STEP * 0.5;
    }
    for (let i = 0; i < PASSES; i++) separate();
    for (const b of balls) {
      for (let k = 0; k < PADDLES; k++) {
        const a = angle + (k * 2 * Math.PI) / PADDLES;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        const along = Math.min(1, Math.max(PADDLE_FROM, b.x * ux + b.y * uy));
        const px = along * ux;
        const py = along * uy;
        const d = Math.hypot(b.x - px, b.y - py) || 1e-6;
        const depth = r + PADDLE_WIDTH - d;
        if (depth > 0) bounce(b, (b.x - px) / d, (b.y - py) / d, depth, -omega * py, omega * px, 0.02);
      }
      const d = Math.hypot(b.x, b.y);
      const depth = d + r - INNER;
      if (depth > 0) bounce(b, -b.x / d, -b.y / d, depth, -omega * b.y, omega * b.x, 0.02);
    }
  }

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (spin) {
      spin.t = Math.min(spin.t + dt / spin.seconds, 1);
      // Integral of a trapezoid-like speed curve: quick start, long slow-down.
      const t = spin.t;
      omega = (TURNS * 2 * Math.PI / spin.seconds) * 6.75 * t * (1 - t) ** 2 * (16 / 9);
      if (t === 1) {
        omega = 0;
        angle = PARKED;
        spin.done();
        spin = null;
      }
    }
    const before = balls.map((b) => [b.x, b.y]);
    for (let i = Math.round(dt / STEP); i > 0; i--) step();
    draw();
    // A dense pile can jitter for ever, so it is also put to rest after 2.5 s.
    const moving = balls.some((b, i) => Math.hypot(b.x - before[i][0], b.y - before[i][1]) > 0.0015);
    calm = spin || moving ? 0 : calm + 1;
    awake = spin ? 0 : awake + dt;
    frame = calm > 10 || awake > 2.5 ? 0 : requestAnimationFrame(tick);
  }

  function wake() {
    calm = 0;
    awake = 0;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function circle(x, y, radius, fill) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function line(x1, y1, x2, y2, width, stroke) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  function draw() {
    const chocolate = color('chocolate');
    const burnt = color('burnt');
    const blush = color('blush');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height - floor * scale);
    ctx.lineCap = 'round';

    for (const side of [-1, 1]) {
      line(0, 0, side * 0.68, floor - 0.07, 0.14, chocolate);
      line(side * 0.54, floor - 0.07, side * 0.82, floor - 0.07, 0.14, chocolate);
    }
    circle(0, 0, 1.02, burnt);
    circle(0, 0, INNER, chocolate);

    ctx.save();
    ctx.rotate(angle);
    for (let k = 0; k < PADDLES; k++) {
      line(PADDLE_FROM, 0, INNER, 0, PADDLE_WIDTH * 2, burnt);
      ctx.rotate((2 * Math.PI) / PADDLES);
    }
    for (let k = 0; k < 24; k++) {
      circle(0.975, 0, 0.022, blush);
      ctx.rotate(Math.PI / 12);
    }
    line(0, 0, 1.2, 0, 0.07, color('avocado'));
    circle(0, 0, 0.09, color('avocado'));
    circle(1.2, 0, 0.09, color('avocado'));
    ctx.restore();

    ctx.textAlign = 'center';
    for (const b of balls) {
      circle(b.x, b.y, r, chocolate);
      circle(b.x, b.y, r * 0.95, blush);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      // Font sizes below 1px are unreliable, so draw text in a 100x space.
      ctx.scale(0.01, 0.01);
      const size = r * 100 * (String(b.n).length > 2 ? 0.8 : 1.15);
      ctx.font = `${size}px Caprasimo`;
      ctx.fillStyle = chocolate;
      ctx.fillText(b.n, 0, size * 0.35);
      ctx.restore();
    }
  }

  return {
    get ballRadius() { return r; },

    resize(radius, gap) {
      const ratio = devicePixelRatio;
      scale = radius * ratio;
      floor = gap / radius;
      canvas.width = 2.7 * scale;
      canvas.height = (1.32 + floor) * scale;
      canvas.style.width = `${2.7 * radius}px`;
      canvas.style.height = `${(1.32 + floor) * radius}px`;
      draw();
    },

    sync(undrawn, total, animate) {
      r = Math.min(0.145, Math.sqrt(0.37 / Math.min(total, CAP)));
      const wanted = new Set(undrawn);
      balls = balls.filter((b) => wanted.delete(b.n));
      const spare = [...wanted];
      while (spare.length && balls.length < CAP) {
        const [n] = spare.splice(Math.floor(Math.random() * spare.length), 1);
        const a = Math.random() * 2 * Math.PI;
        const d = Math.sqrt(Math.random()) * 0.75;
        balls.push({ n, x: d * Math.cos(a), y: d * Math.sin(a), vx: 0, vy: 0, a: Math.random() - 0.5 });
      }
      if (animate) return wake();
      for (let i = 0; i < 3 / STEP; i++) step();
      draw();
    },

    spin(seconds) {
      return new Promise((done) => {
        spin = { t: 0, seconds, done };
        wake();
      });
    },

    // In a capped sample the number may not be on show, so the lowest ball stands in for it.
    take(n) {
      const ball = balls.find((b) => b.n === n) ?? balls.reduce((low, b) => (b.y > low.y ? b : low));
      balls = balls.filter((b) => b !== ball);
      wake();
      return ball;
    },

    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      spin = null;
      omega = 0;
      angle = PARKED;
    },
  };
}
