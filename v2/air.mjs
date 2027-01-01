// What drifts in the air: confetti over the backlot, dust in the projector beam, lamp flecks indoors.
// Among it, in every scene, small stars glint and go out.
//
//   const air = createAir(canvas, { kind: "confetti" | "dust" | "embers", density, reduced, beam, quiet });
//   air.start(); air.stop(); air.destroy();
//   air.push(dy);  // scroll delta in px, from the page's own scroll loop; only confetti answers
// quiet: { x0, x1 }, fractions of the width where text sits: everything there is drawn at half strength at most.
//
// Size the canvas with CSS (for example position:absolute; inset:0; width:100%; height:100%).
// beam (dust only): x, y are the lamp as a fraction of the canvas; length is a fraction of its width;
// angle and spread are radians, angle 0 pointing right and growing clockwise.

import { star } from './sparks.mjs';

const TAU = Math.PI * 2;
const CONFETTI = ["#ee7f9b", "#ffb48c", "#a9ead0", "#fff2dc"];
const DEPTHS = [
  // size in CSS px, blur, opacity, fall px/s, how much wind it feels
  { size: 9, blur: 1.2, alpha: 0.75, fall: 14, wind: 0.5 },
  { size: 19, blur: 0, alpha: 0.95, fall: 24, wind: 1 },
  { size: 56, blur: 7, alpha: 0.9, fall: 44, wind: 1.9 },
];

const between = (a, b) => a + Math.random() * (b - a);

export function createAir(canvas, { kind, density = 1, reduced = false, beam, quiet } = {}) {
  if (!["confetti", "dust", "embers"].includes(kind)) throw new Error(`createAir: unknown kind "${kind}"`);
  const ctx = canvas.getContext("2d");
  const cone = { x: 0.82, y: 0.22, angle: 2.6, spread: 0.6, length: 0.65, ...beam };
  let W = 0, H = 0, dpr = 0, parts = null, sprites = null, glints = null, shine = null;
  let frame = 0, last = 0, time = 0, wanted = false, seen = true, dead = false;
  let pushX = 0, pushY = 0, scrolled = 0, pointer = null;

  canvas.setAttribute("aria-hidden", "true");
  canvas.style.pointerEvents = "none";

  // Sprites are drawn once. Blur comes from a shadow cast by an off-canvas shape, which every browser supports.
  function sprite(w, h, blur, color, paint) {
    const pad = blur * 2 + 2;
    const c = document.createElement("canvas");
    c.width = Math.ceil((w + pad * 2) * dpr);
    c.height = Math.ceil((h + pad * 2) * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    g.fillStyle = color;
    if (blur) {
      g.shadowColor = color;
      g.shadowBlur = blur * dpr;
      g.shadowOffsetX = c.width * 2;
      g.translate(-(c.width * 2) / dpr, 0);
    }
    g.translate(pad, pad);
    paint(g, w, h);
    return { image: c, w: w + pad * 2, h: h + pad * 2 };
  }

  const paper = (g, w, h) => {
    g.beginPath();
    g.moveTo(0, h * 0.1);
    g.quadraticCurveTo(w * 0.5, -h * 0.12, w, 0);
    g.lineTo(w * 0.94, h * 0.9);
    g.quadraticCurveTo(w * 0.45, h * 1.14, w * 0.04, h);
    g.fill();
  };

  function glow(size, stops) {
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * dpr);
    const g = c.getContext("2d");
    const r = c.width / 2;
    const fill = g.createRadialGradient(r, r, 0, r, r, r);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    g.fillStyle = fill;
    g.fillRect(0, 0, c.width, c.width);
    return c;
  }

  function makeSprites() {
    shine = sprite(36, 36, 5, kind === "confetti" ? "#fffdf4" : "#ffe6b0", (g) => { g.translate(18, 18); star(g, 18); });
    if (kind === "confetti") {
      sprites = DEPTHS.map((d) => CONFETTI.map((color) => {
        const front = sprite(d.size, d.size * 0.66, d.blur, color, paper);
        // The back of the paper, a shade darker, shows as it turns over.
        const back = sprite(d.size, d.size * 0.66, d.blur, color, (g, w, h) => {
          paper(g, w, h);
          g.fillStyle = "rgba(74,30,84,0.28)";
          paper(g, w, h);
        });
        return [front, back];
      }));
    } else if (kind === "dust") {
      sprites = glow(16, [[0, "rgba(255,244,214,1)"], [0.35, "rgba(255,220,160,0.75)"], [1, "rgba(255,200,130,0)"]]);
    } else {
      sprites = glow(64, [[0, "rgba(255,248,220,1)"], [0.09, "rgba(255,214,130,0.95)"], [0.28, "rgba(255,150,70,0.28)"], [1, "rgba(255,120,60,0)"]]);
    }
  }

  // Somewhere inside the cone, as fractions of the canvas.
  function inBeam(p) {
    const t = Math.sqrt(Math.random());
    const a = cone.angle + between(-0.5, 0.5) * cone.spread;
    p.x = cone.x + Math.cos(a) * t * cone.length;
    p.y = cone.y + (Math.sin(a) * t * cone.length * W) / H;
    return p;
  }

  function makeParts() {
    const room = Math.min(1.3, Math.max(0.5, Math.sqrt((W * H) / (1366 * 768))));
    const count = (n) => Math.max(0, Math.round(n * density * room));
    const any = () => ({ x: Math.random(), y: Math.random(), phase: between(0, TAU), speed: between(0.7, 1.3) });
    glints = Array.from({ length: count(34) }, () => ({ ...any(), size: between(0.25, 1) }));
    if (kind === "confetti") {
      // Back to front, so the near pieces cross in front.
      const near = density > 0 ? (room < 0.8 ? 2 : 3) : 0;
      parts = [count(30), count(22), near].flatMap((n, depth) => Array.from({ length: n }, (_, i) => ({
        ...any(), depth, color: (i + depth) % CONFETTI.length, turn: between(0, TAU),
        spin: between(-0.7, 0.7), flip: between(0.8, 2.2), scale: between(0.75, 1.2),
        // The few near ones are spread out so they never arrive in a clump.
        ...(depth === 2 ? { x: (i + between(0.25, 0.75)) / n, y: between(0.12, 0.9) } : {}),
      })));
    } else if (kind === "dust") {
      parts = Array.from({ length: count(260) }, () => inBeam({ ...any(), size: Math.random() < 0.08 ? between(9, 13) : between(3, 8) }));
    } else {
      parts = Array.from({ length: count(46) }, () => ({ ...any(), size: Math.random() < 0.12 ? between(52, 84) : between(16, 42) }));
    }
  }

  const dim = (p) => (quiet && p.x > quiet.x0 && p.x < quiet.x1 ? 0.5 : 1);

  const wrap = (v, margin) => (v < -margin ? v + 1 + margin * 2 : v > 1 + margin ? v - 1 - margin * 2 : v);

  function draw(dt) {
    if (!parts) return;
    time += dt;
    pushX *= Math.exp(-dt * 1.4);
    pushY *= Math.exp(-dt * 1.4);
    scrolled *= Math.exp(-dt * 3);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    if (kind !== "confetti") ctx.globalCompositeOperation = "lighter";

    if (kind === "confetti") {
      const breeze = 16 + Math.sin(time * 0.23) * 10;
      for (const p of parts) {
        const d = DEPTHS[p.depth];
        const sway = Math.sin(time * 0.9 * p.speed + p.phase);
        p.x = wrap(p.x + (((breeze + pushX) * d.wind + sway * 14) * dt) / W, 60 / W);
        p.y = wrap(p.y + ((d.fall * p.speed + (pushY * 0.5 + scrolled) * d.wind) * dt) / H, 60 / H);
        p.turn += p.spin * dt;
        const face = Math.cos(time * p.flip + p.phase);
        const s = sprites[p.depth][p.color][face < 0 ? 1 : 0];
        const cos = Math.cos(p.turn) * p.scale * dpr, sin = Math.sin(p.turn) * p.scale * dpr;
        // Near pieces never turn fully edge-on, or they read as streaks.
        const flat = Math.max(p.depth === 2 ? 0.45 : 0.15, Math.abs(face));
        ctx.setTransform(cos, sin, -sin * flat, cos * flat, p.x * W * dpr, p.y * H * dpr);
        ctx.globalAlpha = d.alpha * dim(p);
        ctx.drawImage(s.image, -s.w / 2, -s.h / 2, s.w, s.h);
      }
    } else if (kind === "dust") {
      const ax = cone.x * W, ay = cone.y * H, reach = cone.length * W, half = cone.spread / 2;
      for (const p of parts) {
        p.x += ((Math.sin(time * 0.31 * p.speed + p.phase) * 7 + pushX * 0.35) * dt) / W;
        p.y += ((Math.cos(time * 0.24 * p.speed + p.phase * 2) * 5 - 2 + pushY * 0.35) * dt) / H;
        const dx = p.x * W - ax, dy = p.y * H - ay;
        const far = Math.hypot(dx, dy) / reach;
        let off = Math.atan2(dy, dx) - cone.angle;
        off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) / half;
        if (off >= 1 || far >= 1) {
          // It left the light unseen, so it can come back anywhere in it.
          if (off > 1.25 || far > 1.1) inBeam(p);
          continue;
        }
        ctx.globalAlpha = dim(p) * Math.min(1, 1.35 * (1 - off * off)) * (1 - far * far) * Math.min(1, far * 7) * (0.65 + 0.35 * Math.sin(time * 1.7 * p.speed + p.phase));
        ctx.drawImage(sprites, p.x * W - p.size / 2, p.y * H - p.size / 2, p.size, p.size);
      }
    } else {
      for (const p of parts) {
        const near = p.size / 40;
        p.x = wrap(p.x + ((Math.sin(time * 0.6 * p.speed + p.phase) * 11 + pushX * near) * dt) / W, 40 / W);
        p.y = wrap(p.y + ((-(6 + near * 9) * p.speed + pushY * near * 0.5) * dt) / H, 40 / H);
        const pulse = 0.5 + 0.5 * Math.sin(time * 1.5 * p.speed + p.phase * 3);
        // Large ones stay faint: they read as soft light near the lens.
        ctx.globalAlpha = dim(p) * (0.2 + 0.8 * pulse * pulse) * (p.size > 40 ? 0.45 : 1);
        ctx.drawImage(sprites, p.x * W - p.size / 2, p.y * H - p.size / 2, p.size, p.size);
      }
    }
    drawGlints(dt);
  }

  function drawGlints(dt) {
    ctx.globalCompositeOperation = "source-over";
    for (const p of glints) {
      p.phase += dt * 1.1 * p.speed;
      // It moves somewhere else while it is dark.
      if (p.phase > TAU) Object.assign(p, { x: Math.random(), y: Math.random(), phase: p.phase - TAU });
      const light = Math.max(0, Math.sin(p.phase)) ** 3, r = p.size * (0.4 + 0.6 * light) * dpr;
      if (light < 0.02) continue;
      ctx.setTransform(r, 0, 0, r, p.x * W * dpr, p.y * H * dpr);
      ctx.globalAlpha = light * dim(p);
      ctx.drawImage(shine.image, -shine.w / 2, -shine.h / 2, shine.w, shine.h);
    }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    // A long gap (a stalled tab) must not fling everything across the screen.
    draw(Math.min((now - (last || now)) / 1000, 0.05));
    last = now;
  }

  function sync() {
    const run = wanted && seen && !document.hidden && !reduced && !dead;
    if (run && !frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!w || !h || (w === W && h === H && ratio === dpr)) return;
    const sharper = ratio !== dpr;
    W = w;
    H = h;
    dpr = ratio;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    if (sharper) makeSprites();
    if (!parts) makeParts();
    // Resizing clears the canvas, so paint again before the browser shows it. Positions are fractions: no jump.
    if (wanted) draw(0);
  }

  function onPointer(e) {
    if (pointer) {
      pushX = Math.max(-70, Math.min(70, pushX + (e.clientX - pointer.x) * 0.35));
      pushY = Math.max(-50, Math.min(50, pushY + (e.clientY - pointer.y) * 0.25));
    }
    pointer = { x: e.clientX, y: e.clientY };
  }

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const views = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    sync();
  });
  views.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  if (!reduced) window.addEventListener("pointermove", onPointer, { passive: true });
  resize();

  return {
    push(dy) {
      // The page moves up as it scrolls down, and the paper is carried with it.
      if (!reduced && Number.isFinite(dy)) scrolled = Math.max(-140, Math.min(140, scrolled - dy * 0.8));
    },
    start() {
      if (dead) return;
      wanted = true;
      resize();
      draw(0);
      sync();
    },
    stop() {
      wanted = false;
      sync();
    },
    destroy() {
      dead = true;
      sync();
      sizes.disconnect();
      views.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onPointer);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
