// The painted scenes: layered pictures in a fixed order, moved only by transform as the page scrolls.

const LAG = 0.34;    // how far the farthest layer stays behind while a scene scrolls away
const EARLY = 90;    // the most a layer may be early, in picture units, while its scene arrives

const tall = matchMedia('(max-aspect-ratio: 1/1)');
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const scenes = new Set();

/**
 * Paints one scene into `host`.
 * `sets` is {wide, phone}; `compose(set, add)` adds the pictures from back to front;
 * `view(set, width, height)` says where to look: [x, y, zoom], x and y from 0 to 1.
 */
export function paintScene(host, sets, { compose, view }) {
  const scene = { host, parts: [], stage: null, set: null };

  function add(content, box, depth, name = '') {
    const node = typeof content === 'string' ? Object.assign(new Image(), { src: content, alt: '' }) : content;
    if (name) node.className = name;
    Object.assign(node.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    node.style.setProperty('--depth', depth);
    scene.parts.push({ node, depth });
    scene.stage.append(node);
    return node;
  }

  scene.build = () => {
    scene.set = tall.matches ? sets.phone : sets.wide;
    scene.parts = [];
    scene.stage = document.createElement('div');
    scene.stage.className = 'set';
    compose(scene.set, add);
    host.replaceChildren(scene.stage);
    // A scene appears whole, not layer by layer.
    const { stage } = scene;
    Promise.allSettled([...stage.querySelectorAll('img')].map(i => i.decode())).then(() => stage.classList.add('ready'));
    scene.fit();
  };

  scene.fit = () => {
    const { set, stage } = scene, w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    const [x, y, zoom] = view(set, w, h);
    const scale = Math.max(w / set.w, h / set.h) * zoom;
    const left = clamp(w / 2 - x * set.w * scale, w - set.w * scale, 0);
    const top = clamp(h / 2 - y * set.h * scale, h - set.h * scale, 0);
    Object.assign(stage.style, { width: `${set.w}px`, height: `${set.h}px`, transform: `translate(${left}px, ${top}px) scale(${scale})` });
    scene.scale = scale;
    stage.style.setProperty('--crop', `${-top / scale}px`); // how much of the picture is above the window
    // A foreground that runs on below its scene becomes the ceiling of the next one.
    const deep = set.frontDeep ? (set.frontDeep.y + set.frontDeep.h) * scale + top - h : Infinity;
    if (set.frontDeep) host.parentElement.style.setProperty('--deep', `${deep}px`);
    scene.most = deep / 1.4; // any later and the sky would come out below the foreground
    drift(scene);
  };

  scenes.add(scene);
  scene.build();
  return scene;
}

function drift(scene) {
  if (!scene.scale) return;
  const h = innerHeight, gone = -scene.host.getBoundingClientRect().top;
  if (gone < -h * 1.2 || gone > h * 2.2) return;
  for (const { node, depth } of scene.parts) {
    const px = gone > 0 ? Math.min(gone * LAG, scene.most) : clamp(gone / h, -1, 0) * EARLY * scene.scale;
    node.style.transform = `translate3d(0, ${(px * (1 - depth)) / scene.scale}px, 0)`;
  }
}

/** One loop for the whole page. `each(moved)` runs on every frame that scrolled. */
export function followScroll(calm, each) {
  let frame = 0, last = scrollY;
  const run = () => {
    frame = 0;
    const moved = scrollY - last;
    last = scrollY;
    if (!calm.matches) scenes.forEach(drift);
    each(moved);
  };
  const ask = () => { frame ||= requestAnimationFrame(run); };
  addEventListener('scroll', ask, { passive: true });

  const typing = () => document.activeElement?.matches('input, textarea');
  let width = innerWidth;
  addEventListener('resize', () => {
    if (typing() && innerWidth === width) return; // a phone keyboard opening must not move the picture
    width = innerWidth;
    scenes.forEach(s => s.fit());
    ask();
  });
  tall.addEventListener('change', () => scenes.forEach(s => s.build()));
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => {
    if (calm.matches || typing()) return;
    document.documentElement.style.setProperty('--px', (0.5 - e.clientX / innerWidth).toFixed(3));
    document.documentElement.style.setProperty('--py', (0.5 - e.clientY / innerHeight).toFixed(3));
  });
  ask();
}

/** The backlot, used twice: at dawn with everyone in the mist, and in the morning. */
export function backlot(host, art, { morning, screen }) {
  const src = name => `art/${name}`;
  return paintScene(host, art, {
    compose(set, add) {
      const [sky, far, stages, ground, frame, gear, front] = set.layers;
      const [mistFar, mistMid, mistNear] = set.mist;
      const layer = (l, name = 'layer') => add(src(l.src), l, l.depth, name);
      if (morning) {
        add(src(set.morning), sky, 0, 'layer');
        add(document.createElement('div'), sky, 0, 'first-light'); // the last colour of the dusk above it
      } else layer(sky);
      layer(far); layer(stages); layer(mistFar, 'mist'); layer(ground); layer(frame);
      add(screen(), set.screen, 1, 'on-screen');
      for (const [id, f] of Object.entries(set.figures)) {
        add(src(f.src), f, 1, 'figure').dataset.clip = id;
        if (f.clear) add(src(f.clear), f, 1, 'figure clear').dataset.clip = id;
      }
      layer(mistMid, 'mist'); layer(gear); layer(mistNear, 'mist'); layer(set.frontDeep ?? front);
    },
    // Title and ending need clear sky above the screen, whatever the shape of the window.
    view(set, w, h) {
      if (tall.matches) return h < 700 ? [0.5, 0.3, 1.35] : [0.5, 0.44, 1];
      if (!morning) return [0.5, 0.44, 1];
      return [0.3, 1, (w / set.w) * set.h > h * 1.1 ? 1 : 1.15];
    },
  });
}

/** Shows who stands in the mist (`missing`) and who has come clear. */
export function people(scene, missing, clear) {
  for (const node of scene.host.querySelectorAll('.figure')) {
    const id = node.dataset.clip, sharp = clear.includes(id) && Boolean(scene.set.figures[id].clear);
    node.classList.toggle('here', (missing.includes(id) || clear.includes(id)) && node.classList.contains('clear') === sharp);
  }
}
