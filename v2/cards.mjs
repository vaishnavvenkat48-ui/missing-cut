// The dropped shots as cards. Until one is turned, nothing about it reaches the DOM or the network.

const FLIP_MS = 700;
// A small pull back, a heavy swing that is edge-on while highest, a little too far, then it settles.
const SWING = [
  { offset: 0, transform: 'translateZ(0) rotateY(0deg)', easing: 'cubic-bezier(.4,0,.6,1)' },
  { offset: .14, transform: 'translateZ(16px) rotateY(-9deg)', easing: 'cubic-bezier(.55,0,.75,.5)' },
  { offset: .5, transform: 'translateZ(60px) rotateY(88deg)', easing: 'cubic-bezier(.2,.4,.4,1)' },
  { offset: .8, transform: 'translateZ(26px) rotateY(189deg)', easing: 'cubic-bezier(.45,0,.55,1)' },
  { offset: .92, transform: 'translateZ(0) rotateY(177deg)', easing: 'ease-out' },
  { offset: 1, transform: 'translateZ(0) rotateY(180deg)' },
];

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.includes('-') || key === 'role') node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...kids);
  return node;
}
const button = (className, text, onclick, props = {}) => el('button', { type: 'button', className, textContent: text, onclick, ...props });
const picture = (node, file) => { node.style.backgroundImage = `url("art/${file}")`; node.classList.add('deck-art'); };
// A rectangle on Easel's 600x900 card, as fractions or as pixels of that size.
function place(node, { x, y, w, h }) {
  const pct = (v, size) => `${(v > 1 ? v / size : v) * 100}%`;
  Object.assign(node.style, { position: 'absolute', left: pct(x, 600), top: pct(y, 900), width: pct(w, 600), height: pct(h, 900) });
}

export function createDeck(root, { cards, onTurn, onAll, reduced = false, turned = [], art }) {
  const total = cards.length;
  let current = 0;
  let playing = null;
  let swipeFrom = null;
  let swiped = false;

  const live = el('p', { className: 'deck-said', 'aria-live': 'polite' });
  const slots = cards.map((card, i) => {
    const turn = button('deck-face deck-back', '', () => (i === current ? turnOver(i) : go(i)),
      { 'aria-label': `Dropped shot ${i + 1} of ${total}, face down. Turn over` });
    const edges = ['left', 'right', 'top', 'bottom'].map(side => el('span', { className: `deck-edge deck-${side}`, 'aria-hidden': 'true' }));
    if (art?.back) picture(turn, art.back);
    const flip = el('div', { className: 'deck-flip' }, turn, ...edges);
    const tilt = el('div', { className: 'deck-tilt' }, flip);
    const slot = el('div', { className: 'deck-slot' }, tilt);
    return { card, slot, tilt, flip, turn, front: null, again: null, window: null };
  });
  const marks = slots.map((_, i) => button('deck-mark', '', () => go(i)));
  const stage = el('div', { className: 'deck-stage' }, ...slots.map(s => s.slot));
  const deck = el('div', { className: 'deck' },
    stage,
    el('div', { className: 'deck-nav' },
      button('deck-btn', 'Previous', () => go(current - 1)),
      el('div', { className: 'deck-marks' }, ...marks),
      button('deck-btn', 'Next', () => go(current + 1)),
      button('deck-all', 'Turn them all over', turnAll)),
    live);
  if (reduced) deck.dataset.reduced = '';

  /** Places every card around the middle one. The ring has no ends, so Previous and Next never disable. */
  function lay() {
    slots.forEach((s, i) => {
      let off = (i - current + total) % total;
      if (off > total / 2) off -= total;
      s.slot.style.setProperty('--off', off);
      s.slot.dataset.place = ['middle', 'side', 'far'][Math.abs(off)] ?? 'away';
      if (off) s.slot.setAttribute('aria-hidden', 'true');
      else s.slot.removeAttribute('aria-hidden');
      for (const b of s.slot.querySelectorAll('button, p[tabindex]')) b.tabIndex = off === 0 ? 0 : -1;
      marks[i].setAttribute('aria-label', `Shot ${i + 1} of ${total}, ${s.front ? 'turned over' : 'face down'}`);
      marks[i].toggleAttribute('data-turned', !!s.front);
      if (off === 0) marks[i].setAttribute('aria-current', 'true');
      else marks[i].removeAttribute('aria-current');
    });
  }

  function stopVideo() {
    if (!playing) return;
    playing.pause();
    playing.removeAttribute('src');
    playing.load(); // drops the download as well
    playing.remove();
    playing = null;
  }

  // Only the middle card ever holds a video. When it ends, the poster underneath is what is left.
  function play(s) {
    stopVideo();
    const video = el('video', { muted: true, playsInline: true, src: s.card.video, poster: s.card.poster, 'aria-hidden': 'true' });
    const rest = () => { if (playing === video) stopVideo(); };
    video.onended = rest;
    video.onerror = rest;
    s.window.append(video);
    playing = video;
    video.play().catch(rest);
  }

  function build(i) {
    const s = slots[i];
    const { card } = s;
    s.window = el('div', { className: 'deck-window' }, el('img', { src: card.poster, alt: '' }));
    s.again = button('deck-btn deck-again', 'Play again', () => play(s));
    // The page's reason may quote someone: those marks go single inside ours.
    const reason = el('p', { textContent: `“${card.reason.replaceAll('“', '‘').replaceAll('”', '’')}”` });
    const panel = el('div', { className: 'deck-panel' }, el('h3', { textContent: card.title }), reason);
    s.front = el('div', { className: 'deck-face deck-front' }, s.window, panel);
    // A long reason needs the whole panel, so Play again moves onto the picture.
    const long = card.reason.length > 110;
    (long ? s.front : panel).append(s.again);
    // shortcut: a long reason scrolls inside its panel, so it takes a tab stop; drop both if reasons get a length limit near 110.
    if (long) reason.tabIndex = i === current ? 0 : -1;
    if (art?.front) picture(s.front, art.front);
    if (art?.window) place(s.window, art.window);
    if (art?.panel) place(panel, art.panel);
    s.flip.append(s.front);
    s.flip.classList.add('deck-turned');
    // Hidden, not removed: a cross-fade and the swing both need the back to still be there.
    s.turn.setAttribute('aria-hidden', 'true');
    s.turn.inert = true;
  }

  function swing(s) {
    if (reduced || !s.flip.animate) return;
    // The edges only show while it moves: left on a resting front, Chrome draws hairlines through the face.
    s.flip.classList.add('deck-swinging');
    s.flip.animate(SWING, { duration: FLIP_MS }).finished.finally(() => s.flip.classList.remove('deck-swinging'));
    s.slot.animate([{ '--lift': 0 }, { '--lift': 1, offset: .45 }, { '--lift': 0 }], { duration: FLIP_MS, easing: 'ease-in-out' });
  }

  function turnOver(i) {
    const s = slots[i];
    if (s.front) return;
    const hadFocus = s.slot.contains(document.activeElement);
    build(i);
    lay();
    straighten(s);
    swing(s);
    play(s);
    if (hadFocus) s.again.focus({ preventScroll: true });
    live.textContent = `Turned over shot ${i + 1} of ${total}: ${s.card.title}. The AI says: “${s.card.reason}”`;
    onTurn?.(s.card.id);
  }

  function turnAll() {
    const hidden = slots.filter(s => !s.front);
    slots.forEach((s, i) => { if (!s.front) { build(i); swing(s); } });
    lay();
    live.textContent = hidden.length ? `All ${total} dropped shots are turned over.` : '';
    onAll?.();
  }

  function go(to) {
    const next = (to + total) % total;
    if (next === current) return;
    const focusInCard = stage.contains(document.activeElement);
    stopVideo();
    straighten(slots[current]);
    current = next;
    lay();
    const s = slots[current];
    if (focusInCard) (s.again ?? s.turn).focus({ preventScroll: true });
    live.textContent = s.front ? `Shot ${current + 1} of ${total}: ${s.card.title}.` : `Shot ${current + 1} of ${total}, face down.`;
  }

  function straighten(s) {
    s.tilt.style.removeProperty('--rx');
    s.tilt.style.removeProperty('--ry');
  }

  // A face-down card leans towards the pointer, as if it wants to be picked up.
  stage.addEventListener('pointermove', e => {
    const s = slots[current];
    if (reduced || s.front || e.pointerType === 'touch') return;
    const box = s.slot.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - .5;
    const y = (e.clientY - box.top) / box.height - .5;
    if (Math.abs(x) > .5 || Math.abs(y) > .5) return straighten(s);
    s.tilt.style.setProperty('--ry', `${(x * 16).toFixed(2)}deg`);
    s.tilt.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`);
  });
  stage.addEventListener('pointerleave', () => straighten(slots[current]));

  stage.addEventListener('pointerdown', e => { swipeFrom = [e.clientX, e.clientY]; swiped = false; });
  stage.addEventListener('pointercancel', () => { swipeFrom = null; });
  stage.addEventListener('pointerup', e => {
    if (!swipeFrom) return;
    const dx = e.clientX - swipeFrom[0];
    const dy = e.clientY - swipeFrom[1];
    swipeFrom = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    swiped = true;
    go(current + (dx < 0 ? 1 : -1));
  });
  // The click that ends a swipe must not also turn a card. A keyboard click has detail 0 and always counts.
  stage.addEventListener('click', e => { if (swiped && e.detail) e.stopPropagation(); swiped = false; }, true);

  deck.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    go(current + step);
  });

  cards.forEach((card, i) => { if (turned.includes(card.id)) build(i); });
  lay();
  root.replaceChildren(deck);
  return {
    show(id) {
      const i = cards.findIndex(c => c.id === id);
      if (i >= 0) go(i);
    },
    destroy() {
      stopVideo();
      deck.remove();
    },
  };
}
