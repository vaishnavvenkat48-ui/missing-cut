// Short bursts of particles over the page: stars, paper and light that fly out, fall and are gone.
//
//   const sparks = createSparks(canvas, calm);      // canvas covers the window; calm is the reduced-motion query
//   sparks.around(box);                             // a card turns over: stars fly off its edges, away from its words
//   sparks.cheer();                                 // somebody came back: paper from both lower corners
//
// A mouse leaves a few small stars behind it. Nothing runs while nothing is flying.

const TAU = Math.PI * 2;
const PAPER = ['#ee7f9b', '#ffb48c', '#a9ead0', '#fff2dc', '#f0654a'];
const LIGHT = ['#fff6dc', '#ffd68a', '#ffb47e', '#b7efd6'];
const MOST = 420;
const between = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];

/** A four-pointed glint of radius r around 0, 0. */
export function star(g, r) {
  g.beginPath();
  g.moveTo(0, -r);
  for (let i = 1; i <= 4; i++) {
    const a = i * TAU / 4 - TAU / 4;
    g.quadraticCurveTo(0, 0, Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
}

export function createSparks(canvas, calm) {
  const g = canvas.getContext('2d');
  let bits = [], frame = 0, last = 0, from = null;

  function add(x, y, angle, speed, more) {
    if (bits.length >= MOST) return;
    bits.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, turn: between(0, TAU), spin: between(-3, 3), ...more });
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  const glint = (life, size) => ({ life: between(life * 0.6, life), size: between(size * 0.4, size), color: pick(LIGHT), fall: 60, drag: 2.2 });

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05), ratio = Math.min(devicePixelRatio || 1, 1.5);
    last = now;
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    bits = bits.filter(b => (b.age += dt) < b.life && b.y * ratio < h + 40);
    for (const b of bits) {
      const slow = Math.exp(-b.drag * dt);
      b.vx *= slow;
      b.vy = b.vy * slow + b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.turn += b.spin * dt;
      const left = 1 - b.age / b.life;
      g.setTransform(ratio, 0, 0, ratio, b.x * ratio, b.y * ratio);
      g.rotate(b.turn);
      g.fillStyle = b.color;
      g.globalAlpha = Math.min(1, left * 2.5);
      if (b.paper) {
        g.scale(1, Math.max(0.15, Math.abs(Math.cos(b.age * b.paper))));
        g.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
      } else star(g, b.size * (0.35 + 0.65 * left));
    }
    frame = bits.length ? requestAnimationFrame(tick) : 0;
  }

  addEventListener('pointermove', e => {
    if (calm.matches || e.pointerType !== 'mouse') return;
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 26) return;
    from = { x: e.clientX, y: e.clientY };
    add(from.x + between(-8, 8), from.y + between(-8, 8), between(0, TAU), between(8, 34), glint(0.9, 7));
  }, { passive: true });

  return {
    around({ left, top, width, height }) {
      if (calm.matches) return;
      for (let i = 0; i < 84; i++) {
        const along = Math.random() * (width + height) * 2, side = along < width * 2 ? 'flat' : 'tall', far = Math.random() < 0.5;
        const x = side === 'flat' ? left + along / 2 : left + (far ? width : 0);
        const y = side === 'flat' ? top + (far ? height : 0) : top + (along - width * 2) / 2;
        const out = Math.atan2(y - top - height / 2, x - left - width / 2);
        add(x, y, out + between(-0.4, 0.4), between(90, 460), glint(1.5, 15));
      }
    },
    cheer() {
      if (calm.matches) return;
      const w = canvas.clientWidth, h = canvas.clientHeight, lift = Math.sqrt(h) * 46;
      for (let i = 0; i < 180; i++) {
        const right = i % 2, angle = -TAU / 4 + (right ? -1 : 1) * between(0.08, 0.75);
        add(right ? w : 0, h, angle, lift * between(0.55, 1.15), i % 5
          ? { life: between(2.4, 4), size: between(8, 17), color: pick(PAPER), fall: 420, drag: 1.1, paper: between(3, 9) }
          : { ...glint(2.6, 16), fall: 300, drag: 1.1 });
      }
    },
  };
}
